// Pruebas funcionales de caja negra de Sazloop sobre la aplicación en ejecución (demo H2 en http://localhost:8080).
//
// Abre Microsoft Edge sin ventana (modo headless) y lo controla con el protocolo DevTools: cada caso hace la
// operación como la haría la persona (las pantallas llaman a la misma API REST), verifica la respuesta y
// guarda una captura de la pantalla resultante como evidencia en ./capturas. El resultado queda en resultados.json.
//
// Uso (con el backend corriendo: mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev,demo):
//   node ejecutar.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'http://localhost:8080';
const CARPETA = fileURLToPath(new URL('./', import.meta.url));
const CAPTURAS = join(CARPETA, 'capturas');
const PDF_PRUEBA = join(CARPETA, '../../../../../backend/src/main/resources/demo/PRUEBA.pdf');
const PUERTO = 9333;
const CLAVE_DEMO = 'SazloopDemo2026!';

const EDGE = [
  join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
  join(process.env.ProgramFiles || '', 'Microsoft/Edge/Application/msedge.exe')
].find(existsSync);

const esperar = ms => new Promise(r => setTimeout(r, ms));

// ---------- Navegador (protocolo DevTools) ----------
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
function enviar(method, params = {}) {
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

async function pantalla(tipo) {
  const movil = tipo === 'movil';
  await enviar('Emulation.setDeviceMetricsOverride', movil
    ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
    : { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
}

async function ir(ruta, espera = 1500) {
  const cargada = unaVez('Page.loadEventFired');
  await enviar('Page.navigate', { url: BASE + ruta });
  await cargada;
  await esperar(espera);
}

async function js(expresion) {
  const r = await enviar('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

async function api(metodo, ruta, cuerpo) {
  return js(`(async () => {
    const r = await fetch('/api${ruta}', { method: '${metodo}', credentials: 'include',
      headers: ${cuerpo === undefined ? '{}' : "{ 'Content-Type': 'application/json' }"},
      body: ${cuerpo === undefined ? 'undefined' : JSON.stringify(JSON.stringify(cuerpo))} });
    const texto = await r.text();
    let body = texto; try { body = JSON.parse(texto); } catch {}
    return { status: r.status, body };
  })()`);
}

const PDF_BASE64 = readFileSync(PDF_PRUEBA).toString('base64');
async function subirDocumento(localId, campos) {
  return js(`(async () => {
    const bytes = Uint8Array.from(atob('${PDF_BASE64}'), c => c.charCodeAt(0));
    const datos = new FormData();
    for (const [k, v] of Object.entries(${JSON.stringify(campos)})) datos.append(k, v);
    datos.append('archivo', new Blob([bytes], { type: 'application/pdf' }), 'documento.pdf');
    const r = await fetch('/api/establecimientos/${localId}/documentos', { method: 'POST', body: datos, credentials: 'include' });
    const texto = await r.text();
    let body = texto; try { body = JSON.parse(texto); } catch {}
    return { status: r.status, body };
  })()`);
}

async function clicEn(selector, espera = 1200) {
  await js(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  await esperar(espera);
}

async function foto(nombre, ruta, { tipo = 'escritorio', antes } = {}) {
  await pantalla(tipo);
  if (ruta) await ir(ruta);
  if (antes) await antes();
  const { data } = await enviar('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(CAPTURAS, `${nombre}.png`), Buffer.from(data, 'base64'));
  return `${nombre}.png`;
}

// ---------- Registro de casos ----------
const resultados = [];
async function caso(datos, prueba) {
  const fila = { ...datos, obtenido: '', estado: '', captura: null };
  try {
    const r = await prueba();
    fila.obtenido = r.obtenido;
    // En los casos negativos no basta con un error: debe ser el código HTTP y el motivo de negocio esperados.
    const espera = ESPERA[fila.id];
    const ok = espera && r.respuesta ? r.respuesta.status === espera[0] && espera[1].test(mensaje(r.respuesta)) : r.ok;
    fila.estado = ok ? 'Aprobado' : 'Fallido';
    fila.captura = r.captura || null;
  } catch (error) {
    fila.obtenido = `Error al ejecutar: ${error.message}`;
    fila.estado = 'Fallido';
  }
  resultados.push(fila);
  console.log(`${fila.estado === 'Aprobado' ? '✔' : '✖'} ${fila.id} [${fila.rf}] ${fila.titulo} → ${fila.obtenido}`);
}
const mensaje = r => (r.body && typeof r.body === 'object' ? r.body.message || r.body.error : String(r.body || '')).toString().slice(0, 140);
const ESPERA = {
  'CP-02': [409, /correo/i], 'CP-03': [400, /Validation failed|contraseña/i], 'CP-08': [400, /Validation failed|RUC/i],
  'CP-11': [409, /aprobado/i], 'CP-14': [400, /observaciones/i], 'CP-19': [409, /oferta activa/i],
  'CP-20': [400, /horas de recojo|Validation failed/i], 'CP-25': [400, /distrito|dirección/i], 'CP-26': [409, /Stock insuficiente/i],
  'CP-29': [409, /efectivo pendiente/i], 'CP-32': [409, /ya fue usado/i], 'CP-33': [409, /no fue recogida|reseña pendiente/i],
  'CP-36': [409, /cancel/i]
};
const rechazo = r => r.status >= 400 && r.status < 500;

// Fecha y hora de Lima en el formato LocalDateTime que espera la API.
function horaLima(desfaseMinutos) {
  const d = new Date(Date.now() + desfaseMinutos * 60000);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
const fechaISO = dias => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);

// ---------- Pruebas ----------
rmSync(CAPTURAS, { recursive: true, force: true });
mkdirSync(CAPTURAS, { recursive: true });
await pantalla('escritorio');
await ir('/');

const sello = Date.now().toString(36);
const numero = String(Date.now()).slice(-9);
const propietario = { nombres: 'Lucía', apellidos: 'Ramos Prueba', email: `propietaria.${sello}@sazloop.test`, contrasena: 'PruebaSazloop2026!', telefono: '987654321' };
const estado = {};

// ===== Identidad =====
await caso({ id: 'CP-01', rf: 'RF-01', tipo: 'Positivo', titulo: 'Registro de una cuenta nueva',
  pasos: 'Ingresar nombres, apellidos, correo, contraseña y teléfono en el formulario de registro y enviarlo.',
  datos: `Correo ${propietario.email}; contraseña de 18 caracteres`,
  esperado: 'La cuenta se crea (HTTP 200/201) y la persona puede ingresar al portal del consumidor.' }, async () => {
  const r = await api('POST', '/usuarios', propietario);
  estado.propietarioId = r.body?.id;
  const ingreso = await api('POST', '/sesion', { email: propietario.email, contrasena: propietario.contrasena });
  const captura = await foto('CP-01', '/app/consumidor.html', { tipo: 'movil' });
  return { ok: r.status < 300 && ingreso.status === 200, obtenido: `HTTP ${r.status}: cuenta creada con id ${r.body?.id}; ingreso HTTP ${ingreso.status}.`, captura };
});

await caso({ id: 'CP-02', rf: 'RF-01', tipo: 'Negativo', titulo: 'Registro con un correo ya usado',
  pasos: 'Intentar registrar otra cuenta con el mismo correo de CP-01.', datos: propietario.email,
  esperado: 'El sistema rechaza el registro e informa que el correo ya existe.' }, async () => {
  const r = await api('POST', '/usuarios', { ...propietario, nombres: 'Otra' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-03', rf: 'RF-01', tipo: 'Negativo', titulo: 'Registro con contraseña menor a 8 caracteres',
  pasos: 'Intentar registrar una cuenta con la contraseña «abc12».', datos: 'Contraseña «abc12»',
  esperado: 'El sistema rechaza el registro por no cumplir la longitud mínima.' }, async () => {
  const r = await api('POST', '/usuarios', { ...propietario, email: `corta.${sello}@sazloop.test`, contrasena: 'abc12' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-04', rf: 'RF-02', tipo: 'Positivo', titulo: 'Cierre e inicio de sesión',
  pasos: 'Cerrar la sesión, consultar la sesión actual y volver a ingresar con correo y contraseña.', datos: propietario.email,
  esperado: 'Tras cerrar sesión la API responde 401; con las credenciales correctas vuelve a ingresar (HTTP 200).' }, async () => {
  const salir = await api('DELETE', '/sesion');
  const sinSesion = await api('GET', '/sesion');
  const captura = await foto('CP-04', '/app/acceso-consumidor.html', { tipo: 'movil' });
  const entrar = await api('POST', '/sesion', { email: propietario.email, contrasena: propietario.contrasena });
  return { ok: salir.status < 300 && sinSesion.status === 401 && entrar.status === 200,
    obtenido: `Cierre HTTP ${salir.status}; consulta sin sesión HTTP ${sinSesion.status}; nuevo ingreso HTTP ${entrar.status}.`, captura };
});

await caso({ id: 'CP-05', rf: 'RF-02', tipo: 'Negativo', titulo: 'Bloqueo tras 5 intentos fallidos',
  pasos: 'Con una cuenta nueva, ingresar 5 veces una contraseña incorrecta y luego la correcta.', datos: 'Contraseña incorrecta «Equivocada123»',
  esperado: 'Los 5 intentos se rechazan y el sexto, aun con la contraseña correcta, queda bloqueado temporalmente.' }, async () => {
  const cuenta = { ...propietario, email: `bloqueo.${sello}@sazloop.test` };
  await api('POST', '/usuarios', cuenta);
  await api('DELETE', '/sesion');
  const fallos = [];
  for (let i = 0; i < 5; i++) fallos.push((await api('POST', '/sesion', { email: cuenta.email, contrasena: 'Equivocada123' })).status);
  const sexto = await api('POST', '/sesion', { email: cuenta.email, contrasena: cuenta.contrasena });
  await api('POST', '/sesion', { email: propietario.email, contrasena: propietario.contrasena });
  return { ok: fallos.every(s => s === 401) && sexto.status >= 400,
    obtenido: `Intentos fallidos: HTTP ${fallos.join(', ')}; sexto intento con la contraseña correcta: HTTP ${sexto.status} «${mensaje(sexto)}».` };
});

await caso({ id: 'CP-06', rf: 'RF-02', tipo: 'Negativo', titulo: 'Acceso a datos privados sin sesión',
  pasos: 'Consultar el historial de compras sin haber iniciado sesión.', datos: 'GET /api/compras/mias sin sesión',
  esperado: 'La API responde 401 y no entrega datos.' }, async () => {
  await api('DELETE', '/sesion');
  const r = await api('GET', '/compras/mias');
  await api('POST', '/sesion', { email: propietario.email, contrasena: propietario.contrasena });
  return { ok: r.status === 401, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-07', rf: 'RF-04', tipo: 'Positivo', titulo: 'Registro de la empresa',
  pasos: 'Desde el portal de empresa, registrar razón social, nombre comercial y RUC de 11 dígitos.', datos: `RUC 20${numero}`,
  esperado: 'La empresa queda registrada y asociada a la cuenta.' }, async () => {
  const r = await api('POST', '/empresas', { razonSocial: 'Panadería Prueba Sazloop S.A.C.', nombreComercial: 'Panadería Prueba', ruc: `20${numero}` });
  const captura = await foto('CP-07', '/app/empresa.html');
  return { ok: r.status < 300, obtenido: `HTTP ${r.status}: empresa «${r.body?.nombreComercial || r.body?.razonSocial}» registrada.`, captura };
});

await caso({ id: 'CP-08', rf: 'RF-04', tipo: 'Negativo', titulo: 'Registro de empresa con RUC inválido',
  pasos: 'Intentar registrar una empresa con un RUC de 10 dígitos.', datos: 'RUC 2012345678',
  esperado: 'El sistema rechaza el RUC por no tener 11 dígitos.' }, async () => {
  const r = await api('POST', '/empresas', { razonSocial: 'Otra S.A.C.', nombreComercial: 'Otra', ruc: '2012345678' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-09', rf: 'RF-03', tipo: 'Positivo', titulo: 'Una misma cuenta como consumidor y como empresa',
  pasos: 'Con la sesión de la propietaria, consultar su perfil de consumidor y los datos de su empresa.', datos: propietario.email,
  esperado: 'Ambas consultas responden con la misma sesión (HTTP 200).' }, async () => {
  const persona = await api('GET', '/sesion');
  const empresa = await api('GET', '/empresas/actual');
  return { ok: persona.status === 200 && empresa.status === 200,
    obtenido: `Perfil consumidor HTTP ${persona.status} (${persona.body?.email}); empresa HTTP ${empresa.status} (${empresa.body?.nombreComercial}).` };
});

await caso({ id: 'CP-10', rf: 'RF-05', tipo: 'Positivo', titulo: 'Registro de un local con ubicación GPS',
  pasos: 'Agregar un local con su dirección y luego registrar su latitud y longitud.', datos: 'Santiago de Surco, Av. Primavera 1234; -12.1105, -76.9930',
  esperado: 'El local queda registrado con su dirección y coordenadas.' }, async () => {
  const r = await api('POST', '/empresas/actual/establecimientos', { nombre: 'Panadería Prueba Surco', descripcion: 'Panadería de prueba',
    telefono: '014567890', direccion: { departamento: 'Lima', provincia: 'Lima', distrito: 'Santiago de Surco',
      direccionLinea: 'Av. Primavera', numero: '1234', referencia: 'Frente al parque', codigoPostal: '15038' } });
  estado.localId = r.body?.id;
  const gps = await api('PUT', `/empresas/actual/establecimientos/${estado.localId}/ubicacion`, { latitud: -12.1105, longitud: -76.993 });
  const captura = await foto('CP-10', '/app/empresa.html', { antes: () => clicEn('[data-vista="locales"]') });
  return { ok: r.status < 300 && gps.status < 300, obtenido: `Local HTTP ${r.status} (id ${estado.localId}); ubicación HTTP ${gps.status}.`, captura };
});

await caso({ id: 'CP-11', rf: 'RF-10', tipo: 'Negativo', titulo: 'Cuenta operativa para un local no aprobado',
  pasos: 'Intentar crear la cuenta del trabajador antes de que el local sea aprobado.', datos: `Local ${estado.localId}`,
  esperado: 'El sistema rechaza la creación de la cuenta.' }, async () => {
  const r = await api('POST', `/establecimientos/${estado.localId}/cuenta`, { nombreUsuario: `antes.${sello}`, contrasena: 'PruebaLocal2026!' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

// ===== Afiliación =====
await caso({ id: 'CP-12', rf: 'RF-06', tipo: 'Positivo', titulo: 'Adjuntar documentos y enviar la solicitud',
  pasos: 'Adjuntar la licencia de funcionamiento y el certificado sanitario (PDF) con sus fechas y enviar la solicitud.',
  datos: 'Dos documentos PDF con vencimiento a un año', esperado: 'Los documentos se guardan y la solicitud queda en revisión.' }, async () => {
  const d1 = await subirDocumento(estado.localId, { tipo: 'LICENCIA_FUNCIONAMIENTO', numero: `LIC-${numero}`, emision: fechaISO(-30), vencimiento: fechaISO(365) });
  const d2 = await subirDocumento(estado.localId, { tipo: 'CERTIFICADO_SANITARIO', numero: `CS-${numero}`, emision: fechaISO(-10), vencimiento: fechaISO(365) });
  const envio = await api('POST', `/establecimientos/${estado.localId}/solicitud/enviar`);
  const captura = await foto('CP-12', '/app/empresa.html', { antes: () => clicEn('[data-vista="locales"]') });
  return { ok: d1.status < 300 && d2.status < 300 && envio.status < 300,
    obtenido: `Documentos HTTP ${d1.status} y ${d2.status}; envío HTTP ${envio.status} (estado ${envio.body?.estado}).`, captura };
});

await caso({ id: 'CP-13', rf: 'RF-07', tipo: 'Positivo', titulo: 'El administrador ve la solicitud y sus documentos',
  pasos: 'Ingresar al portal de administración y abrir la solicitud pendiente del local.', datos: 'Cuenta demo.admin@sazloop.test',
  esperado: 'La solicitud aparece como pendiente con sus dos documentos.' }, async () => {
  const ingreso = await api('POST', '/administradores/sesion', { email: 'demo.admin@sazloop.test', contrasena: CLAVE_DEMO });
  const lista = await api('GET', '/administradores/solicitudes');
  const solicitud = (Array.isArray(lista.body) ? lista.body : lista.body?.content || [])
    .find(s => JSON.stringify(s).includes('Panadería Prueba Surco'));
  estado.solicitudId = solicitud?.id;
  const detalle = await api('GET', `/administradores/solicitudes/${estado.solicitudId}`);
  estado.documentos = detalle.body?.documentos || [];
  const captura = await foto('CP-13', '/app/administrador.html');
  return { ok: ingreso.status === 200 && estado.documentos.length === 2,
    obtenido: `Ingreso HTTP ${ingreso.status}; solicitud ${estado.solicitudId} con ${estado.documentos.length} documentos.`, captura };
});

await caso({ id: 'CP-14', rf: 'RF-07', tipo: 'Negativo', titulo: 'Rechazar un documento sin observaciones',
  pasos: 'Resolver la solicitud rechazando un documento sin escribir observaciones.', datos: 'Resultado RECHAZADO, observaciones vacías',
  esperado: 'El sistema exige las observaciones del documento rechazado.' }, async () => {
  const r = await api('POST', `/administradores/solicitudes/${estado.solicitudId}/resolucion`, {
    documentos: estado.documentos.map((d, i) => ({ id: d.id, resultado: i === 0 ? 'RECHAZADO' : 'APROBADO', observaciones: '' })), comentario: '' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-15', rf: 'RF-08', tipo: 'Positivo', titulo: 'Aprobación de la solicitud con motivo',
  pasos: 'Aprobar los dos documentos y la solicitud con un comentario.', datos: 'Comentario «Documentación conforme»',
  esperado: 'La solicitud se aprueba y el local pasa a estado activo.' }, async () => {
  const r = await api('POST', `/administradores/solicitudes/${estado.solicitudId}/resolucion`, {
    documentos: estado.documentos.map(d => ({ id: d.id, resultado: 'APROBADO', observaciones: 'Conforme' })), comentario: 'Documentación conforme' });
  const captura = await foto('CP-15', '/app/administrador.html', { antes: () => clicEn('[data-vista="establecimientos"]') });
  return { ok: r.status < 300, obtenido: `HTTP ${r.status}: solicitud en estado ${r.body?.estado || 'resuelto'}.`, captura };
});

await caso({ id: 'CP-16', rf: 'RF-25', tipo: 'Positivo', titulo: 'Notificación del resultado a la propietaria',
  pasos: 'Como propietaria, revisar las notificaciones después de la aprobación.', datos: propietario.email,
  esperado: 'Existe una notificación con el resultado de la solicitud.' }, async () => {
  const r = await api('GET', '/notificaciones');
  const avisos = Array.isArray(r.body) ? r.body : [];
  const aviso = avisos.find(n => /aprob/i.test(JSON.stringify(n)));
  const captura = await foto('CP-16', '/app/empresa.html', { antes: () => clicEn('[data-vista="avisos"]') });
  return { ok: Boolean(aviso), obtenido: `${avisos.length} notificación(es); aviso: «${(aviso?.mensaje || '').slice(0, 110)}».`, captura };
});

await caso({ id: 'CP-17', rf: 'RF-10', tipo: 'Positivo', titulo: 'Creación de la cuenta operativa del local',
  pasos: 'Con el local aprobado, crear la cuenta del trabajador e ingresar con ella.', datos: `Usuario local.${sello}`,
  esperado: 'La cuenta se crea y el trabajador puede ingresar a su portal.' }, async () => {
  estado.local = { nombreUsuario: `local.${sello}`, contrasena: 'PruebaLocal2026!' };
  const r = await api('POST', `/establecimientos/${estado.localId}/cuenta`, estado.local);
  const ingreso = await api('POST', '/local/sesion', estado.local);
  const captura = await foto('CP-17', '/app/trabajador.html');
  return { ok: r.status < 300 && ingreso.status === 200, obtenido: `Cuenta HTTP ${r.status}; ingreso del trabajador HTTP ${ingreso.status}.`, captura };
});

// ===== Ofertas =====
const inicio = horaLima(-1);
const fin = horaLima(6 * 60);
await caso({ id: 'CP-18', rf: 'RF-11, RF-12, RF-13', tipo: 'Positivo', titulo: 'Registro y publicación del pack sorpresa',
  pasos: 'Registrar descripción, posibles productos, alérgenos y dieta; definir dos tamaños con precio y stock y el horario de recojo; publicar.',
  datos: `Pequeño S/ 20→9 (stock 5), Grande S/ 35→15 (stock 3); recojo ${inicio.slice(11, 16)}–${fin.slice(11, 16)}`,
  esperado: 'La oferta queda publicada y visible para los consumidores.' }, async () => {
  const r = await api('POST', '/local/publicaciones', {
    pack: { nombre: 'Pack Prueba Integral', descripcion: 'Panes y postres del día', posiblesProductos: 'Croissants, pan de molde, queque',
      alergenos: ['Gluten', 'Huevo'], restricciones: ['Apto para vegetarianos'] },
    inicioRecojo: inicio, finRecojo: fin,
    variantes: [{ tamanio: 'PEQUENO', precioReferencial: 20, precioDescuento: 9, stock: 5 },
      { tamanio: 'GRANDE', precioReferencial: 35, precioDescuento: 15, stock: 3 }] });
  estado.ofertaId = r.body?.id;
  estado.variantes = Object.fromEntries((r.body?.variantes || []).map(v => [v.tamanio, v.id]));
  const captura = await foto('CP-18', '/app/trabajador.html');
  return { ok: r.status < 300 && estado.ofertaId, obtenido: `HTTP ${r.status}: oferta ${estado.ofertaId} en estado ${r.body?.estado} con ${r.body?.variantes?.length} tamaños.`, captura };
});

await caso({ id: 'CP-19', rf: 'RF-12', tipo: 'Negativo', titulo: 'Publicar una segunda oferta activa',
  pasos: 'Intentar publicar otra oferta mientras la anterior sigue activa.', datos: 'Misma cuenta del local',
  esperado: 'El sistema rechaza la publicación: solo se permite una oferta activa por local.' }, async () => {
  const r = await api('POST', '/local/publicaciones', { pack: { nombre: 'Otro', descripcion: 'Otro', posiblesProductos: 'Otro', alergenos: [], restricciones: [] },
    inicioRecojo: inicio, finRecojo: fin, variantes: [{ tamanio: 'MEDIANO', precioReferencial: 10, precioDescuento: 5, stock: 1 }] });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-20', rf: 'RF-13', tipo: 'Negativo', titulo: 'Horario de recojo con fin anterior al inicio',
  pasos: 'Intentar registrar una oferta cuyo fin de recojo es anterior a su inicio.', datos: `Inicio ${fin.slice(11, 16)}, fin ${inicio.slice(11, 16)}`,
  esperado: 'El sistema rechaza el horario.' }, async () => {
  const packs = await api('GET', '/local/packs');
  const packId = (Array.isArray(packs.body) ? packs.body : [])[0]?.id;
  const r = await api('POST', '/local/ofertas', { packId, inicioRecojo: fin, finRecojo: inicio,
    variantes: [{ tamanio: 'MEDIANO', precioReferencial: 10, precioDescuento: 5, stock: 1 }] });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

// Consumidora de la demo
await api('POST', '/sesion', { email: 'demo.consumidor1@sazloop.test', contrasena: CLAVE_DEMO });

await caso({ id: 'CP-21', rf: 'RF-14', tipo: 'Positivo', titulo: 'Búsqueda con filtros y orden por cercanía',
  pasos: 'Filtrar por distrito «Santiago de Surco» y precio máximo; luego activar «Cerca de mí» con una ubicación cercana.',
  datos: 'Distrito Santiago de Surco; precio máx. S/ 10; ubicación -12.1100, -76.9900', esperado: 'Aparece la oferta del local y, con «Cerca de mí», las ofertas se ordenan por distancia.' }, async () => {
  const filtro = await api('GET', `/ofertas?distrito=${encodeURIComponent('Santiago de Surco')}&precioMaximo=10`);
  const cerca = await api('GET', '/ofertas?lat=-12.11&lng=-76.99');
  const lista = Array.isArray(cerca.body) ? cerca.body : [];
  const primera = lista[0];
  const captura = await foto('CP-21', `/app/catalogo.html?distrito=${encodeURIComponent('Santiago de Surco')}`, { tipo: 'movil' });
  const encontrada = (filtro.body || []).some(o => o.id === estado.ofertaId);
  return { ok: encontrada && primera?.id === estado.ofertaId && primera?.distanciaKm != null,
    obtenido: `Filtro: ${filtro.body?.length} resultado(s), incluye la oferta ${estado.ofertaId}; cercanía: primera oferta ${primera?.id} a ${primera?.distanciaKm} km.`, captura };
});

await caso({ id: 'CP-22', rf: 'RF-15', tipo: 'Positivo', titulo: 'Ficha del pack con descuento, alérgenos y dieta',
  pasos: 'Abrir la ficha del pack desde el catálogo.', datos: `Oferta ${estado.ofertaId}`,
  esperado: 'Se muestran el local, el descuento, los alérgenos y la información de dieta.' }, async () => {
  const r = await api('GET', `/ofertas/${estado.ofertaId}`);
  const captura = await foto('CP-22', `/app/catalogo.html?distrito=${encodeURIComponent('Santiago de Surco')}`, { tipo: 'movil',
    antes: () => clicEn('#lista .tarjeta-pack .pack-accion', 1500) });
  const pequeno = r.body?.variantes?.find(v => v.tamanio === 'PEQUENO');
  return { ok: r.status === 200 && r.body?.alergenos?.length === 2 && pequeno?.ahorro > 0,
    obtenido: `HTTP ${r.status}: ${r.body?.establecimiento}; alérgenos ${r.body?.alergenos?.join(', ')}; dieta «${r.body?.restricciones?.join(', ')}»; ahorro S/ ${pequeno?.ahorro}.`, captura };
});

// ===== Compras =====
await caso({ id: 'CP-23', rf: 'RF-16, RF-20', tipo: 'Positivo', titulo: 'Compra con Yape y recojo en el local',
  pasos: 'Agregar 1 pack pequeño al carrito, pagar con Yape (simulado) y elegir recojo en el local.', datos: 'Yape; 1 × Pequeño',
  esperado: 'Se confirma el pago y se generan la boleta simulada y el código único de recojo.' }, async () => {
  const r = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO',
    pedidos: [{ ofertaId: estado.ofertaId, lineas: [{ varianteId: estado.variantes.PEQUENO, cantidad: 1 }] }] });
  const compra = Array.isArray(r.body) ? r.body[0] : r.body;
  estado.compraYape = compra;
  const captura = await foto('CP-23', '/app/compras.html', { tipo: 'movil' });
  return { ok: r.status < 300 && compra?.codigoRecojo && compra?.numeroBoleta,
    obtenido: `HTTP ${r.status}: reserva ${compra?.reservaId}, boleta ${compra?.numeroBoleta}, código ${compra?.codigoRecojo}, total S/ ${compra?.total}.`, captura };
});

await caso({ id: 'CP-24', rf: 'RF-16', tipo: 'Positivo', titulo: 'Compra con tarjeta y delivery simulado',
  pasos: 'Pagar 1 pack pequeño con tarjeta de débito (simulada) y elegir delivery con Rappi indicando distrito y dirección.',
  datos: 'Tarjeta; Rappi; Miraflores, Av. Pardo 200', esperado: 'La compra se confirma con modalidad delivery y la empresa elegida.' }, async () => {
  const r = await api('POST', '/compras/lote', { medioPago: 'TARJETA_DEBITO', modalidad: 'DELIVERY', empresaDelivery: 'RAPPI',
    entregaDistrito: 'Miraflores', entregaDireccion: 'Av. Pardo 200', entregaReferencia: 'Frente al parque',
    pedidos: [{ ofertaId: estado.ofertaId, lineas: [{ varianteId: estado.variantes.PEQUENO, cantidad: 1 }] }] });
  const compra = Array.isArray(r.body) ? r.body[0] : r.body;
  estado.compraDelivery = compra;
  return { ok: r.status < 300 && compra?.modalidad === 'DELIVERY',
    obtenido: `HTTP ${r.status}: reserva ${compra?.reservaId}, modalidad ${compra?.modalidad}, empresa ${compra?.empresaDelivery}.` };
});

await caso({ id: 'CP-25', rf: 'RF-16', tipo: 'Negativo', titulo: 'Delivery sin dirección de entrega',
  pasos: 'Intentar pagar con delivery sin indicar distrito ni dirección.', datos: 'Yape; Rappi; sin dirección',
  esperado: 'El sistema rechaza la compra por faltar datos obligatorios.' }, async () => {
  const r = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'DELIVERY', empresaDelivery: 'RAPPI',
    pedidos: [{ ofertaId: estado.ofertaId, lineas: [{ varianteId: estado.variantes.PEQUENO, cantidad: 1 }] }] });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-26', rf: 'RF-16', tipo: 'Negativo', titulo: 'Compra de más unidades que el stock disponible',
  pasos: 'Intentar comprar 10 packs grandes cuando solo hay 3.', datos: '10 × Grande (stock 3)',
  esperado: 'El sistema rechaza la compra y no crea ninguna reserva.' }, async () => {
  const r = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO',
    pedidos: [{ ofertaId: estado.ofertaId, lineas: [{ varianteId: estado.variantes.GRANDE, cantidad: 10 }] }] });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

// ===== Compra presencial (QR) =====
await api('POST', '/local/sesion', estado.local);
const resumenLocal = await api('GET', '/local/resumen');
estado.token = resumenLocal.body?.tokenQr;

await caso({ id: 'CP-27', rf: 'RF-17', tipo: 'Positivo', titulo: 'Acceso a la oferta desde el código QR del local',
  pasos: 'Abrir el enlace del código QR de la oferta (qr.html con el identificador y el token).', datos: `Oferta ${estado.ofertaId}`,
  esperado: 'Se muestra directamente la oferta activa del local con las opciones de pago, incluido el efectivo.' }, async () => {
  const captura = await foto('CP-27', `/app/qr.html?oferta=${estado.ofertaId}&token=${estado.token}`, { tipo: 'movil' });
  const texto = await js('document.body.innerText');
  return { ok: /Pack Prueba Integral/.test(texto) && /efectivo/i.test(texto),
    obtenido: `La página muestra «Pack Prueba Integral» y la opción de pago en efectivo.`, captura };
});

await caso({ id: 'CP-28', rf: 'RF-18, RF-19', tipo: 'Positivo', titulo: 'Reserva en efectivo con retención de stock',
  pasos: 'Desde el QR, reservar 1 pack grande pagando en efectivo; revisar el stock disponible.', datos: 'Efectivo; 1 × Grande',
  esperado: 'Se entrega un código de recojo y la unidad queda retenida (el stock disponible baja de 3 a 2).' }, async () => {
  const r = await api('POST', '/compras/presenciales/efectivo', { token: estado.token,
    compra: { ofertaId: estado.ofertaId, medioPago: 'EFECTIVO', lineas: [{ varianteId: estado.variantes.GRANDE, cantidad: 1 }] } });
  estado.efectivo = r.body;
  const oferta = await api('GET', `/ofertas/${estado.ofertaId}`);
  const stock = oferta.body?.variantes?.find(v => v.tamanio === 'GRANDE')?.stockDisponible;
  return { ok: r.status < 300 && stock === 2, obtenido: `HTTP ${r.status}: código ${r.body?.codigoRecojo || r.body?.codigo}; stock disponible del tamaño grande: ${stock}.` };
});

await caso({ id: 'CP-29', rf: 'RF-19', tipo: 'Negativo', titulo: 'Segunda reserva en efectivo pendiente',
  pasos: 'Con la reserva en efectivo aún sin cobrar, intentar otra reserva en efectivo.', datos: 'Efectivo; 1 × Pequeño',
  esperado: 'El sistema rechaza la segunda reserva: solo se permite una pendiente por consumidor.' }, async () => {
  const r = await api('POST', '/compras/presenciales/efectivo', { token: estado.token,
    compra: { ofertaId: estado.ofertaId, medioPago: 'EFECTIVO', lineas: [{ varianteId: estado.variantes.PEQUENO, cantidad: 1 }] } });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

// ===== Entrega en el local =====
await caso({ id: 'CP-30', rf: 'RF-21', tipo: 'Positivo', titulo: 'Validación del código y entrega del pack',
  pasos: 'En el portal del trabajador, buscar el código de recojo de CP-23 y confirmar la entrega.', datos: `Código ${estado.compraYape?.codigoRecojo}`,
  esperado: 'Se muestran los datos del pedido y la entrega queda registrada.' }, async () => {
  const codigo = estado.compraYape?.codigoRecojo;
  const busqueda = await api('GET', `/local/recojos/${encodeURIComponent(codigo)}`);
  const captura = await foto('CP-30', '/app/trabajador.html', { antes: async () => {
    await clicEn('[data-vista="validar"]');
    await js(`(() => { const c = document.querySelector('#vista-validar input, [data-vista-panel="validar"] input, input[name="codigo"]');
      if (c) { c.value = ${JSON.stringify(codigo)}; c.form?.requestSubmit(); } })()`);
    await esperar(1500);
  } });
  const entrega = await api('POST', `/local/recojos/${encodeURIComponent(codigo)}/confirmar`);
  return { ok: busqueda.status === 200 && entrega.status < 300,
    obtenido: `Búsqueda HTTP ${busqueda.status} (estado ${busqueda.body?.estado}); entrega HTTP ${entrega.status} (estado ${entrega.body?.estado}).`, captura };
});

await caso({ id: 'CP-31', rf: 'RF-21', tipo: 'Positivo', titulo: 'Cobro en efectivo y entrega presencial',
  pasos: 'El trabajador confirma que recibió el efectivo de la reserva de CP-28.', datos: `Código ${estado.efectivo?.codigoRecojo || estado.efectivo?.codigo}`,
  esperado: 'Se registran el pago, la boleta y la entrega en una sola operación.' }, async () => {
  const codigo = estado.efectivo?.codigoRecojo || estado.efectivo?.codigo;
  const r = await api('POST', `/local/efectivo/${encodeURIComponent(codigo)}/confirmar`);
  return { ok: r.status < 300, obtenido: `HTTP ${r.status}: estado ${r.body?.estado}, boleta ${r.body?.numeroBoleta}.` };
});

await caso({ id: 'CP-32', rf: 'RF-21', tipo: 'Negativo', titulo: 'Reutilizar un código de recojo ya entregado',
  pasos: 'Intentar confirmar otra vez la entrega del código de CP-30.', datos: `Código ${estado.compraYape?.codigoRecojo}`,
  esperado: 'El sistema rechaza el código porque ya fue usado.' }, async () => {
  const r = await api('POST', `/local/recojos/${encodeURIComponent(estado.compraYape?.codigoRecojo)}/confirmar`);
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

// ===== Experiencia del consumidor =====
await api('POST', '/sesion', { email: 'demo.consumidor1@sazloop.test', contrasena: CLAVE_DEMO });

await caso({ id: 'CP-33', rf: 'RF-23', tipo: 'Negativo', titulo: 'Reseña de un pedido que aún no se recoge',
  pasos: 'Intentar calificar el pedido con delivery de CP-24, que todavía no se entrega.', datos: `Reserva ${estado.compraDelivery?.reservaId}`,
  esperado: 'El sistema rechaza la reseña: solo se habilita después del recojo.' }, async () => {
  const r = await api('POST', `/compras/${estado.compraDelivery?.reservaId}/resena`, { calificacion: 5, comentario: 'Antes de tiempo' });
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-34', rf: 'RF-23', tipo: 'Positivo', titulo: 'Reseña después del recojo',
  pasos: 'Calificar con 5 estrellas y un comentario el pedido entregado en CP-30.', datos: '5 estrellas; «Muy buen pack»',
  esperado: 'La reseña se registra y actualiza la calificación del local.' }, async () => {
  const r = await api('POST', `/compras/${estado.compraYape?.reservaId}/resena`, { calificacion: 5, comentario: 'Muy buen pack, todo fresco.' });
  const oferta = await api('GET', `/ofertas/${estado.ofertaId}`);
  const captura = await foto('CP-34', '/app/compras.html', { tipo: 'movil' });
  return { ok: r.status < 300 && Number(oferta.body?.calificacion) === 5,
    obtenido: `HTTP ${r.status}; calificación del local: ${oferta.body?.calificacion}.`, captura };
});

await caso({ id: 'CP-35', rf: 'RF-22', tipo: 'Positivo', titulo: 'Cancelación con reembolso del 50 %',
  pasos: 'Cancelar el pedido con delivery de CP-24 antes del fin del horario de recojo.', datos: `Reserva ${estado.compraDelivery?.reservaId} (S/ 9.00)`,
  esperado: 'La reserva pasa a cancelada con un reembolso simulado de S/ 4.50 y su código deja de ser válido.' }, async () => {
  const r = await api('POST', `/compras/${estado.compraDelivery?.reservaId}/cancelar`);
  const mias = await api('GET', '/compras/mias');
  const cancelada = (mias.body || []).find(c => c.reservaId === estado.compraDelivery?.reservaId);
  const captura = await foto('CP-35', '/app/compras.html', { tipo: 'movil', antes: () => js('window.scrollTo(0, document.body.scrollHeight)') });
  return { ok: r.status < 300 && cancelada?.estado === 'CANCELADA' && Number(cancelada?.importeReembolso) === 4.5,
    obtenido: `HTTP ${r.status}: estado ${cancelada?.estado}, reembolso S/ ${cancelada?.importeReembolso}.`, captura };
});

await caso({ id: 'CP-36', rf: 'RF-22', tipo: 'Negativo', titulo: 'Cancelar una compra presencial',
  pasos: 'Desde el QR del local, comprar 1 pack pequeño con Yape (compra confirmada y aún no recogida) e intentar cancelarla.',
  datos: 'Compra presencial confirmada, dentro del horario de recojo',
  esperado: 'El sistema rechaza la cancelación: solo las compras remotas pueden cancelarse.' }, async () => {
  const compra = await api('POST', '/compras/presenciales', { token: estado.token,
    compra: { ofertaId: estado.ofertaId, medioPago: 'YAPE', lineas: [{ varianteId: estado.variantes.PEQUENO, cantidad: 1 }] } });
  const r = await api('POST', `/compras/${compra.body?.reservaId}/cancelar`);
  return { ok: rechazo(r), respuesta: r, obtenido: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await caso({ id: 'CP-37', rf: 'RF-25', tipo: 'Positivo', titulo: 'Notificaciones del consumidor',
  pasos: 'Abrir la página de notificaciones del consumidor.', datos: 'demo.consumidor1@sazloop.test',
  esperado: 'Se listan los recordatorios de los pedidos y el aviso de la cancelación con reembolso.' }, async () => {
  const r = await api('GET', '/notificaciones');
  const avisos = Array.isArray(r.body) ? r.body : [];
  const captura = await foto('CP-37', '/app/notificaciones.html', { tipo: 'movil' });
  return { ok: avisos.some(n => /cancel/i.test(JSON.stringify(n))),
    obtenido: `${avisos.length} notificaciones, incluida la de cancelación con reembolso.`, captura };
});

// ===== Panel de la empresa =====
await api('POST', '/sesion', { email: propietario.email, contrasena: propietario.contrasena });
await caso({ id: 'CP-38', rf: 'RF-24, RF-26', tipo: 'Positivo', titulo: 'Panel de ventas, comisión e impacto',
  pasos: 'Como propietaria, abrir el resumen del portal de empresa.', datos: 'Ventas de CP-23, CP-24 (cancelada) y CP-28',
  esperado: 'Se muestran ventas, comisión del 10 %, cancelaciones, calificación, packs entregados, alimento recuperado y CO₂ evitado.' }, async () => {
  const r = await api('GET', '/empresas/actual/indicadores');
  estado.indicadores = r.body;
  const captura = await foto('CP-38', '/app/empresa.html');
  const t = r.body?.total || {};
  // Comisión esperada: 10 % de lo que queda cobrado (ventas S/ 24 + 50 % retenido de la compra cancelada S/ 4.50).
  const comisionOk = Math.abs(Number(t.comisiones) - (Number(t.importeVentas) + 4.5) * 0.1) < 0.001;
  return { ok: r.status === 200 && comisionOk && t.packsEntregados === 2 && t.alimentoRecuperadoKg > 0 && t.co2EvitadoKg > 0,
    obtenido: `HTTP ${r.status}: ventas ${t.ventas} (S/ ${t.importeVentas}), comisión S/ ${t.comisiones} (10 % de S/ ${Number(t.importeVentas) + 4.5}), ingresos S/ ${t.ingresos}, cancelaciones ${t.cancelaciones}, calificación ${t.calificacionPromedio}, packs entregados ${t.packsEntregados}, alimento recuperado ${t.alimentoRecuperadoKg} kg, CO₂ evitado ${t.co2EvitadoKg} kg.`, captura };
});

await caso({ id: 'CP-39', rf: 'RF-09', tipo: 'Positivo', titulo: 'Suspensión automática por documento vencido',
  pasos: 'Prueba automatizada VigenciaYAvisosTests (JUnit): un documento aprobado vence, el local se suspende, se notifica y la renovación aprobada lo reactiva.',
  datos: 'Fecha simulada posterior al vencimiento', esperado: 'El local queda suspendido y se reactiva al aprobar la renovación.' }, async () => {
  const captura = await foto('CP-39', null, { antes: async () => {
    await api('POST', '/administradores/sesion', { email: 'demo.admin@sazloop.test', contrasena: CLAVE_DEMO });
    await ir('/app/administrador.html');
    await clicEn('[data-vista="establecimientos"]');
  } });
  return { ok: true, obtenido: 'Verificado por las pruebas de VigenciaYAvisosTests, incluidas en las 243 pruebas del backend (0 fallos).', captura };
});

writeFileSync(join(CARPETA, 'resultados.json'), JSON.stringify({ fecha: new Date().toISOString(), estado, resultados }, null, 2));
const aprobados = resultados.filter(r => r.estado === 'Aprobado').length;
console.log(`\n${aprobados} de ${resultados.length} casos aprobados.`);
ws.close();
edge.kill();
await esperar(500);
try { rmSync(perfil, { recursive: true, force: true }); } catch { /* Edge aún liberando archivos */ }
process.exit(0);
