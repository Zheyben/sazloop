// Prueba de rendimiento del frontend de Sazloop: tiempos de carga de cada pantalla en un navegador real.
// Uso:  node ejecutar-frontend.mjs           (BASE por defecto: http://localhost:8081)
// Abre Microsoft Edge sin ventana y lo controla con el protocolo DevTools (el mismo que usa Lighthouse).
// Mide las Core Web Vitals y los tiempos de navegación con la caché desactivada (primera visita), en dos perfiles:
//   - Escritorio: 1366 × 768, sin limitación de red ni de CPU.
//   - Móvil: 390 × 844, red 4G simulada (150 ms de latencia, 1,6 Mbps de bajada) y CPU 4 veces más lenta,
//     los mismos valores que usa Lighthouse para su perfil móvil.
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || 'http://localhost:8081';
const CLAVE_DEMO = 'SazloopDemo2026!';
const REPETICIONES = 3;
const PUERTO = 9345;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const EDGE = [join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
  join(process.env.ProgramFiles || '', 'Microsoft/Edge/Application/msedge.exe')].find(existsSync);

const perfil = join(tmpdir(), `sazloop-rendimiento-${Date.now()}`);
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });

let ws; let siguiente = 0; const pendientes = new Map(); const eventos = [];
for (let i = 0; i < 50 && !ws; i++) {
  try {
    const lista = await (await fetch(`http://127.0.0.1:${PUERTO}/json/list`)).json();
    const pagina = lista.find(t => t.type === 'page');
    if (pagina) ws = new WebSocket(pagina.webSocketDebuggerUrl);
  } catch { /* arrancando */ }
  if (!ws) await esperar(200);
}
await new Promise(r => ws.addEventListener('open', r, { once: true }));
ws.addEventListener('message', m => {
  const d = JSON.parse(m.data);
  if (d.id && pendientes.has(d.id)) { pendientes.get(d.id)(d); pendientes.delete(d.id); } else if (d.method) eventos.push(d.method);
});
const enviar = (method, params = {}) => new Promise((res, rej) => {
  const id = ++siguiente;
  pendientes.set(id, d => d.error ? rej(new Error(`${method}: ${d.error.message}`)) : res(d.result));
  ws.send(JSON.stringify({ id, method, params }));
});
const js = async expr => (await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

await enviar('Page.enable');
await enviar('Network.enable');
// Mide LCP, CLS y tareas largas desde el inicio de cada carga (como Lighthouse).
await enviar('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__m = { lcp: 0, cls: 0, tbt: 0, largas: 0 };
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) { window.__m.largas++; window.__m.tbt += Math.max(0, e.duration - 50); } }).observe({ type: 'longtask', buffered: true });` });

const PERFILES = {
  escritorio: { ancho: 1366, alto: 768, movil: false, red: null, cpu: 1 },
  movil: { ancho: 390, alto: 844, movil: true, red: { latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }, cpu: 4 }
};
async function usarPerfil(p) {
  await enviar('Emulation.setDeviceMetricsOverride', { width: p.ancho, height: p.alto, deviceScaleFactor: p.movil ? 3 : 1, mobile: p.movil });
  await enviar('Network.emulateNetworkConditions', p.red ? { offline: false, ...p.red } : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await enviar('Emulation.setCPUThrottlingRate', { rate: p.cpu });
}

async function medir(ruta) {
  await enviar('Network.setCacheDisabled', { cacheDisabled: true });
  eventos.length = 0;
  await enviar('Page.navigate', { url: BASE + ruta });
  for (let i = 0; i < 300 && !eventos.includes('Page.loadEventFired'); i++) await esperar(50);
  await esperar(2500); // deja terminar las llamadas a la API y el pintado del contenido principal
  return js(`(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    const rec = performance.getEntriesByType('resource');
    const peso = rec.reduce((s, r) => s + (r.transferSize || 0), n.transferSize || 0);
    return { ttfb: n.responseStart, fcp: fcp ? fcp.startTime : null, lcp: window.__m.lcp || (fcp ? fcp.startTime : null),
      dcl: n.domContentLoadedEventEnd, carga: n.loadEventEnd, cls: window.__m.cls, tbt: window.__m.tbt,
      peticiones: rec.length + 1, pesoKB: peso / 1024, api: rec.filter(r => r.name.includes('/api/')).length,
      titulo: document.title };
  })()`);
}

const api = (metodo, ruta, cuerpo) => js(`fetch('${ruta}', { method: '${metodo}', credentials: 'include',
  headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(cuerpo))} }).then(r => r.status)`);

const PANTALLAS = [
  { id: 'F1', nombre: 'Inicio público', ruta: '/', rol: null },
  { id: 'F2', nombre: 'Acceso de consumidores', ruta: '/app/acceso-consumidor.html', rol: null },
  { id: 'F3', nombre: 'Inicio del consumidor (novedades)', ruta: '/app/consumidor.html', rol: 'consumidor' },
  { id: 'F4', nombre: 'Catálogo de productos (búsqueda)', ruta: '/app/catalogo.html', rol: 'consumidor' },
  { id: 'F5', nombre: 'Mis compras (carrito e historial)', ruta: '/app/compras.html', rol: 'consumidor' },
  { id: 'F6', nombre: 'Portal del trabajador', ruta: '/app/trabajador.html', rol: 'trabajador' },
  { id: 'F7', nombre: 'Portal de empresa (resumen)', ruta: '/app/empresa.html', rol: 'empresa' },
  { id: 'F8', nombre: 'Portal de administración', ruta: '/app/administrador.html', rol: 'admin' }
];
const INGRESOS = {
  consumidor: ['/api/sesion', { email: 'demo.consumidor1@sazloop.test', contrasena: CLAVE_DEMO }],
  empresa: ['/api/sesion', { email: 'duena.aurora@sazloop.test', contrasena: CLAVE_DEMO }],
  trabajador: ['/api/local/sesion', { nombreUsuario: 'demo.miraflores', contrasena: CLAVE_DEMO }],
  admin: ['/api/administradores/sesion', { email: 'demo.admin@sazloop.test', contrasena: CLAVE_DEMO }]
};

const mediana = xs => { const o = xs.filter(x => x != null).sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : null; };
const r0 = x => x == null ? null : Math.round(x);
const resultados = [];
await enviar('Page.navigate', { url: BASE + '/' });
await esperar(1500);
for (const [nombrePerfil, p] of Object.entries(PERFILES)) {
  await usarPerfil(PERFILES.escritorio); // los ingresos se hacen sin limitación
  for (const pantalla of PANTALLAS) {
    if (pantalla.rol) {
      await usarPerfil(PERFILES.escritorio);
      const [ruta, cuerpo] = INGRESOS[pantalla.rol];
      const estado = await api('POST', ruta, cuerpo);
      if (estado !== 200) throw new Error(`Ingreso ${pantalla.rol}: HTTP ${estado}`);
    }
    await usarPerfil(p);
    await medir(pantalla.ruta); // calentamiento (no se cuenta)
    const tomas = [];
    for (let i = 0; i < REPETICIONES; i++) tomas.push(await medir(pantalla.ruta));
    const m = k => mediana(tomas.map(t => t[k]));
    const fila = { perfil: nombrePerfil, id: pantalla.id, nombre: pantalla.nombre, ruta: pantalla.ruta,
      ttfb: r0(m('ttfb')), fcp: r0(m('fcp')), lcp: r0(m('lcp')), dcl: r0(m('dcl')), carga: r0(m('carga')),
      cls: Math.round(m('cls') * 1000) / 1000, tbt: r0(m('tbt')), peticiones: m('peticiones'), api: m('api'),
      pesoKB: Math.round(m('pesoKB')), titulo: tomas[0].titulo };
    resultados.push(fila);
    console.log(`${nombrePerfil.padEnd(10)} ${fila.id} ${fila.nombre.padEnd(36)} FCP ${fila.fcp} ms · LCP ${fila.lcp} ms · CLS ${fila.cls} · TBT ${fila.tbt} ms · carga ${fila.carga} ms · ${fila.pesoKB} KB / ${fila.peticiones} pet.`);
  }
}

const version = (await (await fetch(`http://127.0.0.1:${PUERTO}/json/version`)).json()).Browser;
writeFileSync(join(AQUI, 'resultados-frontend.json'), JSON.stringify({ fecha: new Date().toISOString(), base: BASE, navegador: version,
  repeticiones: REPETICIONES, perfiles: PERFILES, resultados }, null, 2));
ws.close();
edge.kill();
await esperar(500);
try { rmSync(perfil, { recursive: true, force: true }); } catch { /* Edge aún libera archivos */ }
console.log('Listo: resultados-frontend.json');
process.exit(0);
