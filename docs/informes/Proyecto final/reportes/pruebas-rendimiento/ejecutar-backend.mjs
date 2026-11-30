// Prueba de rendimiento (carga) del backend de Sazloop contra la API REST en ejecución.
// Uso:  node ejecutar-backend.mjs            (BASE por defecto: http://localhost:8081)
// Requiere la aplicación arrancada con los datos de demostración (perfiles dev,demo,mysql).
// Modelo de carga cerrado: N usuarios virtuales envían una petición, esperan la respuesta y envían la siguiente,
// sin pausa, durante el tiempo indicado. Se mide el tiempo de respuesta de cada petición en el cliente.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || 'http://localhost:8081';
const CLAVE_DEMO = 'SazloopDemo2026!';
const PDF = readFileSync(join(AQUI, '../../../../../backend/src/main/resources/demo/PRUEBA.pdf'));
const esperar = ms => new Promise(r => setTimeout(r, ms));

// ---------- Cliente HTTP con su propia cookie de sesión ----------
class Cliente {
  cookie = '';
  async pedir(metodo, ruta, cuerpo, form) {
    const headers = {};
    if (this.cookie) headers.Cookie = this.cookie;
    let body;
    if (form) body = form;
    else if (cuerpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }
    const inicio = performance.now();
    const r = await fetch(BASE + ruta, { method: metodo, headers, body, redirect: 'manual' });
    const texto = await r.text();
    const ms = performance.now() - inicio;
    const nueva = r.headers.getSetCookie?.().find(c => c.startsWith('JSESSIONID='));
    if (nueva) this.cookie = nueva.split(';')[0];
    let json = texto; try { json = JSON.parse(texto); } catch { /* HTML u otro */ }
    return { status: r.status, body: json, ms, bytes: texto.length };
  }
}
const exigir = (r, que) => { if (r.status >= 300) throw new Error(`${que}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`); return r; };

function horaLima(desfaseMinutos) {
  const d = new Date(Date.now() + desfaseMinutos * 60000);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
const fechaISO = dias => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);

// ---------- Preparación: un local aprobado con una oferta de stock alto ----------
// La compra descuenta stock; la demo solo tiene 6 a 10 unidades por oferta. Para medir compras concurrentes
// se registra por la API (el mismo flujo de la aplicación) un local con una oferta de 1 000 000 de unidades.
async function preparar() {
  const sello = Date.now().toString(36);
  const ruc = `20${String(Date.now()).slice(-9)}`;
  const duena = new Cliente();
  const cuenta = { nombres: 'Rendimiento', apellidos: 'Prueba', email: `rendimiento.${sello}@sazloop.test`, contrasena: 'Rendimiento2026!', telefono: '987654321' };
  exigir(await duena.pedir('POST', '/api/usuarios', cuenta), 'registro');
  exigir(await duena.pedir('POST', '/api/sesion', { email: cuenta.email, contrasena: cuenta.contrasena }), 'ingreso');
  exigir(await duena.pedir('POST', '/api/empresas', { razonSocial: 'Rendimiento Prueba S.A.C.', nombreComercial: 'Rendimiento', ruc }), 'empresa');
  const local = exigir(await duena.pedir('POST', '/api/empresas/actual/establecimientos', { nombre: 'Local de Rendimiento', descripcion: 'Local para la prueba de carga',
    telefono: '014567890', direccion: { departamento: 'Lima', provincia: 'Lima', distrito: 'Lince', direccionLinea: 'Av. Arequipa',
      numero: '2000', referencia: '', codigoPostal: '15046' } }), 'local').body;
  for (const [tipo, numero] of [['LICENCIA_FUNCIONAMIENTO', 'LIC-R1'], ['CERTIFICADO_SANITARIO', 'CS-R1']]) {
    const f = new FormData();
    for (const [k, v] of Object.entries({ tipo, numero, emision: fechaISO(-30), vencimiento: fechaISO(365) })) f.append(k, v);
    f.append('archivo', new Blob([PDF], { type: 'application/pdf' }), 'documento.pdf');
    exigir(await duena.pedir('POST', `/api/establecimientos/${local.id}/documentos`, undefined, f), 'documento');
  }
  exigir(await duena.pedir('POST', `/api/establecimientos/${local.id}/solicitud/enviar`), 'envío');
  const admin = new Cliente();
  exigir(await admin.pedir('POST', '/api/administradores/sesion', { email: 'demo.admin@sazloop.test', contrasena: CLAVE_DEMO }), 'admin');
  const lista = exigir(await admin.pedir('GET', '/api/administradores/solicitudes'), 'solicitudes').body;
  const solicitud = (Array.isArray(lista) ? lista : lista.content || []).find(s => JSON.stringify(s).includes('Local de Rendimiento'));
  const detalle = exigir(await admin.pedir('GET', `/api/administradores/solicitudes/${solicitud.id}`), 'detalle').body;
  exigir(await admin.pedir('POST', `/api/administradores/solicitudes/${solicitud.id}/resolucion`, {
    documentos: detalle.documentos.map(d => ({ id: d.id, resultado: 'APROBADO', observaciones: 'Conforme' })), comentario: 'Conforme' }), 'aprobación');
  const credLocal = { nombreUsuario: `rendimiento.${sello}`, contrasena: 'RendimientoLocal2026!' };
  exigir(await duena.pedir('POST', `/api/establecimientos/${local.id}/cuenta`, credLocal), 'cuenta local');
  const trabajador = new Cliente();
  exigir(await trabajador.pedir('POST', '/api/local/sesion', credLocal), 'ingreso local');
  const oferta = exigir(await trabajador.pedir('POST', '/api/local/publicaciones', {
    pack: { nombre: 'Pack de Rendimiento', descripcion: 'Pack para la prueba de carga', posiblesProductos: 'Panes y postres', alergenos: ['Gluten'], restricciones: [] },
    inicioRecojo: horaLima(-1), finRecojo: horaLima(8 * 60),
    variantes: [{ tamanio: 'PEQUENO', precioReferencial: 20, precioDescuento: 9, stock: 1000000 },
      { tamanio: 'GRANDE', precioReferencial: 35, precioDescuento: 15, stock: 1000000 }] }), 'publicación').body;
  return { ofertaId: oferta.id, varianteId: oferta.variantes.find(v => v.tamanio === 'PEQUENO').id };
}

// Consumidores para las compras concurrentes: cada usuario virtual compra con su propia sesión.
async function consumidores(n) {
  const sello = Date.now().toString(36);
  const lista = [];
  for (let i = 0; i < n; i++) {
    const c = new Cliente();
    const datos = { nombres: `Carga${i}`, apellidos: 'Prueba', email: `carga${i}.${sello}@sazloop.test`, contrasena: 'CargaPrueba2026!', telefono: '987654321' };
    exigir(await c.pedir('POST', '/api/usuarios', datos), 'registro consumidor');
    exigir(await c.pedir('POST', '/api/sesion', { email: datos.email, contrasena: datos.contrasena }), 'ingreso consumidor');
    lista.push({ cliente: c, datos });
  }
  return lista;
}

// ---------- Motor de carga ----------
function percentil(ordenados, p) {
  if (!ordenados.length) return null;
  const i = Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1);
  return ordenados[Math.max(0, i)];
}
async function carga({ usuarios, segundos, peticion, clientes }) {
  const tiempos = []; const estados = {}; let errores = 0;
  const fin = performance.now() + segundos * 1000;
  const inicio = performance.now();
  await Promise.all(Array.from({ length: usuarios }, async (_, i) => {
    const cliente = clientes ? clientes[i % clientes.length] : new Cliente();
    while (performance.now() < fin) {
      try {
        const r = await peticion(cliente, i);
        tiempos.push(r.ms);
        estados[r.status] = (estados[r.status] || 0) + 1;
        if (r.status >= 400) errores++;
      } catch { errores++; estados.red = (estados.red || 0) + 1; }
    }
  }));
  const duracion = (performance.now() - inicio) / 1000;
  const o = tiempos.sort((a, b) => a - b);
  const r1 = x => x == null ? null : Math.round(x * 10) / 10;
  return { usuarios, segundos, peticiones: o.length + (estados.red || 0), rps: r1(o.length / duracion),
    media: r1(o.reduce((s, x) => s + x, 0) / o.length), mediana: r1(percentil(o, 50)), p90: r1(percentil(o, 90)),
    p95: r1(percentil(o, 95)), p99: r1(percentil(o, 99)), max: r1(o[o.length - 1]), min: r1(o[0]),
    errores, porcentajeError: r1((errores / Math.max(1, o.length)) * 100), estados };
}

// ---------- Ejecución ----------
console.log(`Prueba de carga contra ${BASE}`);
const t0 = Date.now();
const prep = await preparar();
console.log('Oferta de rendimiento:', prep);
const demo = new Cliente();
const ofertas = exigir(await demo.pedir('GET', '/api/ofertas'), 'ofertas').body;
const consumidoresCompra = await consumidores(50);
const consumidoresLogin = consumidoresCompra.map(c => c.datos);

const escenarios = [
  { id: 'E1', nombre: 'Página de inicio (archivo estático)', metodo: 'GET', ruta: '/', niveles: [10, 50, 100], segundos: 20,
    peticion: c => c.pedir('GET', '/') },
  { id: 'E2', nombre: 'Búsqueda de ofertas con filtro de distrito (RF-14)', metodo: 'GET', ruta: '/api/ofertas?distrito=Ate', niveles: [10, 25, 50, 100], segundos: 30,
    peticion: c => c.pedir('GET', '/api/ofertas?distrito=Ate') },
  { id: 'E3', nombre: 'Búsqueda «Cerca de mí» ordenada por distancia (RF-14)', metodo: 'GET', ruta: '/api/ofertas?lat=-12.09&lng=-77.03', niveles: [10, 50, 100], segundos: 20,
    peticion: c => c.pedir('GET', '/api/ofertas?lat=-12.09&lng=-77.03') },
  { id: 'E4', nombre: 'Ficha de una oferta (RF-15)', metodo: 'GET', ruta: '/api/ofertas/{id}', niveles: [10, 50, 100], segundos: 20,
    peticion: (c, i) => c.pedir('GET', `/api/ofertas/${ofertas[i % ofertas.length].id}`) },
  { id: 'E5', nombre: 'Inicio de sesión del consumidor (RF-02, PBKDF2)', metodo: 'POST', ruta: '/api/sesion', niveles: [5, 10, 25], segundos: 20,
    peticion: (c, i) => { const d = consumidoresLogin[i % consumidoresLogin.length]; return new Cliente().pedir('POST', '/api/sesion', { email: d.email, contrasena: d.contrasena }); } },
  { id: 'E6', nombre: 'Compra simulada con Yape y recojo (RF-16, RF-20)', metodo: 'POST', ruta: '/api/compras/lote', niveles: [10, 25, 50], segundos: 30,
    clientes: consumidoresCompra.map(c => c.cliente),
    peticion: c => c.pedir('POST', '/api/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO',
      pedidos: [{ ofertaId: prep.ofertaId, lineas: [{ varianteId: prep.varianteId, cantidad: 1 }] }] }) }
];

// Calentamiento: la primera ejecución carga clases y compila el código caliente (JIT); no se cuenta.
for (const e of escenarios) await carga({ usuarios: 5, segundos: 5, peticion: e.peticion, clientes: e.clientes });

// Línea base: 100 peticiones secuenciales (un solo usuario) por escenario.
const resultados = [];
for (const e of escenarios) {
  const sec = await carga({ usuarios: 1, segundos: 8, peticion: e.peticion, clientes: e.clientes });
  const fila = { escenario: e.id, nombre: e.nombre, metodo: e.metodo, ruta: e.ruta, niveles: [{ ...sec, secuencial: true }] };
  for (const n of e.niveles) {
    const r = await carga({ usuarios: n, segundos: e.segundos, peticion: e.peticion, clientes: e.clientes });
    fila.niveles.push(r);
    console.log(`${e.id} ${n} usuarios: ${r.peticiones} pet., ${r.rps} pet/s, mediana ${r.mediana} ms, p95 ${r.p95} ms, máx ${r.max} ms, errores ${r.errores}`);
    await esperar(2000);
  }
  resultados.push(fila);
}

const equipo = { cpu: os.cpus()[0].model.trim(), nucleos: os.cpus().length, ramGB: Math.round(os.totalmem() / 2 ** 30),
  so: `${os.type()} ${os.release()}`, node: process.version };
mkdirSync(AQUI, { recursive: true });
writeFileSync(join(AQUI, 'resultados-backend.json'), JSON.stringify({ fecha: new Date().toISOString(), base: BASE, equipo,
  oferta: prep, ofertasDemo: ofertas.length, duracionMin: Math.round((Date.now() - t0) / 600) / 100, resultados }, null, 2));
console.log('Listo: resultados-backend.json');
