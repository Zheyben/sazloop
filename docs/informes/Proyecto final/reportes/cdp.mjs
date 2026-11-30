// Navegador controlado por el protocolo DevTools de Microsoft Edge (sin ventana), compartido por los scripts de prueba.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = 'http://localhost:8080';
const PUERTO = 9334;
export const esperar = ms => new Promise(r => setTimeout(r, ms));
const EDGE = [
  join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
  join(process.env.ProgramFiles || '', 'Microsoft/Edge/Application/msedge.exe')
].find(existsSync);


// ---------- Navegador (protocolo DevTools) ----------
export let carpetaCapturas = '.';
export function usarCapturas(c) { carpetaCapturas = c; }
const perfil = join(tmpdir(), `sazloop-e2e-${Date.now()}`);
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });

async function objetivoPagina() {
  for (let i = 0; i < 50; i++) {
    try {
      const lista = await (await fetch(`http://127.0.0.1:${PUERTO}/json/list`)).json();
      const pagina = lista.find(t => t.type === 'page');
      if (pagina) return pagina.webSocketDebuggerUrl;
    } catch { /* todavía arrancando */ }
    await esperar(200);
  }
  throw new Error('Edge no abrió el puerto de depuración');
}

const ws = new WebSocket(await objetivoPagina());
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let secuencia = 0;
const pendientes = new Map();
const oyentes = new Map();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pendientes.has(m.id)) {
    const { ok, mal } = pendientes.get(m.id);
    pendientes.delete(m.id);
    if (m.error) mal(new Error(m.error.message)); else ok(m.result);
  } else if (m.method && oyentes.has(m.method)) {
    for (const f of oyentes.get(m.method)) f(m.params);
  }
};
export function enviar(method, params = {}) {
  const id = ++secuencia;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((ok, mal) => pendientes.set(id, { ok, mal }));
}
function escuchar(evento, f) { oyentes.set(evento, [...(oyentes.get(evento) || []), f]); }
function unaVez(evento, ms = 15000) {
  return new Promise(ok => {
    const t = setTimeout(ok, ms);
    escuchar(evento, () => { clearTimeout(t); ok(); });
  });
}

await enviar('Page.enable');
await enviar('Runtime.enable');
// Las alertas nativas del navegador se aceptan solas (las de SweetAlert2 quedan en la pantalla).
escuchar('Page.javascriptDialogOpening', () => { void enviar('Page.handleJavaScriptDialog', { accept: true }); });

export async function pantalla(tipo) {
  const movil = tipo === 'movil';
  await enviar('Emulation.setDeviceMetricsOverride', movil
    ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
    : { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
}

export async function ir(ruta, espera = 1500) {
  const cargada = unaVez('Page.loadEventFired');
  await enviar('Page.navigate', { url: BASE + ruta });
  await cargada;
  await esperar(espera);
}

export async function js(expresion) {
  const r = await enviar('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

export async function api(metodo, ruta, cuerpo) {
  return js(`(async () => {
    const r = await fetch(${JSON.stringify('/api' + ruta)}, { method: '${metodo}', credentials: 'include',
      headers: ${cuerpo === undefined ? '{}' : "{ 'Content-Type': 'application/json' }"},
      body: ${cuerpo === undefined ? 'undefined' : JSON.stringify(JSON.stringify(cuerpo))} });
    const texto = await r.text();
    let body = texto; try { body = JSON.parse(texto); } catch {}
    return { status: r.status, body };
  })()`);
}

export async function subirArchivo(ruta, campos, { nombre = 'documento.pdf', tipo = 'application/pdf', base64 } = {}) {
  return js(`(async () => {
    const bytes = Uint8Array.from(atob('${base64}'), c => c.charCodeAt(0));
    const datos = new FormData();
    for (const [k, v] of Object.entries(${JSON.stringify(campos)})) datos.append(k, v);
    datos.append('archivo', new Blob([bytes], { type: ${JSON.stringify(tipo)} }), ${JSON.stringify(nombre)});
    const r = await fetch('/api' + ${JSON.stringify(ruta)}, { method: 'POST', body: datos, credentials: 'include' });
    const texto = await r.text();
    let body = texto; try { body = JSON.parse(texto); } catch {}
    return { status: r.status, body };
  })()`);
}

export async function clicEn(selector, espera = 1200) {
  await js(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  await esperar(espera);
}

export async function foto(nombre, ruta, { tipo = 'escritorio', antes } = {}) {
  await pantalla(tipo);
  if (ruta) await ir(ruta);
  if (antes) await antes();
  const { data } = await enviar('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(carpetaCapturas, `${nombre}.png`), Buffer.from(data, 'base64'));
  return `${nombre}.png`;
}


export async function cerrar() {
  ws.close();
  edge.kill();
  await esperar(500);
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* Edge aún liberando archivos */ }
}
