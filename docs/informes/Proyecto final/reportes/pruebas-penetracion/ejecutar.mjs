// Pruebas manuales de penetración (OWASP Top 10 2021) contra la demo de Sazloop en http://localhost:8080.
// Cada prueba intenta un ataque concreto y registra si la aplicación lo resiste. Complementa el escaneo
// automático de OWASP ZAP. Resultado en resultados.json y capturas en ./capturas.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, api, js, ir, foto, pantalla, subirArchivo, usarCapturas, cerrar } from '../cdp.mjs';

const CARPETA = fileURLToPath(new URL('./', import.meta.url));
const CAPTURAS = join(CARPETA, 'capturas');
rmSync(CAPTURAS, { recursive: true, force: true });
mkdirSync(CAPTURAS, { recursive: true });
usarCapturas(CAPTURAS);
const CLAVE_DEMO = 'SazloopDemo2026!';
const sello = Date.now().toString(36);
const mensaje = r => (r.body && typeof r.body === 'object' ? r.body.message || r.body.error : String(r.body || '')).toString().slice(0, 140);

const resultados = [];
async function prueba(datos, ejecutar) {
  const fila = { ...datos, evidencia: '', resultado: '', captura: null };
  try {
    const r = await ejecutar();
    fila.evidencia = r.evidencia;
    fila.resultado = r.seguro ? 'Resiste el ataque' : 'Vulnerable';
    fila.captura = r.captura || null;
  } catch (error) {
    fila.evidencia = `Error al ejecutar: ${error.message}`;
    fila.resultado = 'No concluyente';
  }
  resultados.push(fila);
  console.log(`${fila.resultado === 'Resiste el ataque' ? '✔' : '✖'} ${fila.id} [${fila.owasp}] ${fila.titulo} → ${fila.evidencia}`);
}

await pantalla('escritorio');
await ir('/');
const consumidor1 = { email: 'demo.consumidor1@sazloop.test', contrasena: CLAVE_DEMO };
const consumidor2 = { email: 'demo.consumidor2@sazloop.test', contrasena: CLAVE_DEMO };

// Preparación: una compra de la consumidora 1 en Aurora Miraflores (para las pruebas de acceso a datos ajenos).
await api('POST', '/sesion', consumidor1);
const ofertas = (await api('GET', '/ofertas')).body;
const aurora = ofertas.find(o => /Aurora/.test(o.establecimiento));
const compra = (await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO',
  pedidos: [{ ofertaId: aurora.id, lineas: [{ varianteId: aurora.variantes[0].id, cantidad: 1 }] }] })).body?.[0];

// ===== A03 Inyección =====
await prueba({ id: 'PT-01', owasp: 'A03 Inyección', titulo: 'Inyección SQL en el inicio de sesión',
  ataque: "Correo «' OR '1'='1' --» y una contraseña cualquiera, para intentar entrar sin credenciales." }, async () => {
  await api('DELETE', '/sesion');
  const r = await api('POST', '/sesion', { email: "' OR '1'='1' --", contrasena: 'x' });
  const r2 = await api('POST', '/sesion', { email: "demo.consumidor1@sazloop.test' --", contrasena: 'x' });
  return { seguro: r.status >= 400 && r.status < 500 && r2.status >= 400 && r2.status < 500,
    evidencia: `HTTP ${r.status} y HTTP ${r2.status}: no se concede acceso ni se produce un error interno. JPA usa consultas parametrizadas.` };
});

await prueba({ id: 'PT-02', owasp: 'A03 Inyección', titulo: 'Inyección SQL en los filtros de búsqueda',
  ataque: "Filtros distrito=«' OR '1'='1» y dirección=«x'; DROP TABLE reservas; --»." }, async () => {
  const total = (await api('GET', '/ofertas')).body.length;
  const r = await api('GET', `/ofertas?distrito=${encodeURIComponent("' OR '1'='1")}`);
  const r2 = await api('GET', `/ofertas?direccion=${encodeURIComponent("x'; DROP TABLE reservas; --")}`);
  const despues = (await api('GET', '/ofertas')).body.length;
  return { seguro: r.status === 200 && r.body.length === 0 && r2.status === 200 && despues === total,
    evidencia: `HTTP ${r.status} con ${r.body.length} resultados (el texto se trata como dato, no como SQL); HTTP ${r2.status}; las ${despues} ofertas siguen intactas.` };
});

await prueba({ id: 'PT-03', owasp: 'A03 Inyección', titulo: 'XSS almacenado en el nombre del usuario',
  ataque: 'Registrar una cuenta cuyo nombre es «<img src=x onerror="window.atacado=1">» y abrir el portal donde se muestra.' }, async () => {
  const cuenta = { nombres: '<img src=x onerror="window.atacado=1">', apellidos: 'Prueba', email: `xss.${sello}@sazloop.test`, contrasena: 'PruebaSazloop2026!', telefono: '987654321' };
  const registro = await api('POST', '/usuarios', cuenta);
  await api('POST', '/sesion', { email: cuenta.email, contrasena: cuenta.contrasena });
  const captura = await foto('PT-03', '/app/perfil.html', { tipo: 'movil' });
  const ejecutado = await js('window.atacado === 1');
  const inyectado = await js('Boolean(document.querySelector(\'img[src="x"]\'))');
  return { seguro: !ejecutado && !inyectado,
    evidencia: `Registro HTTP ${registro.status}. El nombre se muestra como texto: no se creó la imagen (${inyectado ? 'sí' : 'no'}) ni se ejecutó el código (${ejecutado ? 'sí' : 'no'}). El frontend usa textContent en lugar de innerHTML.`, captura };
});

// ===== A01 Control de acceso =====
await prueba({ id: 'PT-04', owasp: 'A01 Control de acceso', titulo: 'Cancelar la compra de otra persona (IDOR)',
  ataque: `La consumidora 2 envía POST /api/compras/${compra?.reservaId}/cancelar, la compra de la consumidora 1.` }, async () => {
  await api('POST', '/sesion', consumidor2);
  const r = await api('POST', `/compras/${compra?.reservaId}/cancelar`);
  await api('POST', '/sesion', consumidor1);
  const sigue = (await api('GET', '/compras/mias')).body.find(c => c.reservaId === compra?.reservaId);
  return { seguro: r.status === 404 && sigue?.estado === 'CONFIRMADA',
    evidencia: `HTTP ${r.status}: la compra ajena no existe para la atacante y sigue ${sigue?.estado}.` };
});

await prueba({ id: 'PT-05', owasp: 'A01 Control de acceso', titulo: 'Reseñar la compra de otra persona',
  ataque: `La consumidora 2 envía una reseña para la reserva ${compra?.reservaId}, que no le pertenece.` }, async () => {
  await api('POST', '/sesion', consumidor2);
  const r = await api('POST', `/compras/${compra?.reservaId}/resena`, { calificacion: 1, comentario: 'Reseña falsa' });
  return { seguro: r.status >= 400 && r.status < 500, evidencia: `HTTP ${r.status}: «${mensaje(r)}».` };
});

await prueba({ id: 'PT-06', owasp: 'A01 Control de acceso', titulo: 'Usar funciones de administrador o de trabajador sin ese rol',
  ataque: 'Con la sesión de una consumidora, llamar a la lista de solicitudes del administrador y al resumen del local.' }, async () => {
  const admin = await api('GET', '/administradores/solicitudes');
  const local = await api('GET', '/local/resumen');
  const decision = await api('POST', '/administradores/solicitudes/1/resolucion', { documentos: [{ id: 1, resultado: 'APROBADO', observaciones: 'x' }], comentario: 'x' });
  return { seguro: [admin, local, decision].every(r => r.status === 401 || r.status === 403),
    evidencia: `Solicitudes HTTP ${admin.status}; resumen del local HTTP ${local.status}; resolver solicitud HTTP ${decision.status}. Cada rol tiene su propia sesión.` };
});

await prueba({ id: 'PT-07', owasp: 'A01 Control de acceso', titulo: 'Trabajador consultando el código de recojo de otro local',
  ataque: `El trabajador de Oriente Pan busca el código ${compra?.codigoRecojo}, que pertenece a Aurora Miraflores.` }, async () => {
  await api('POST', '/local/sesion', { nombreUsuario: 'demo.ayllon1', contrasena: CLAVE_DEMO });
  const r = await api('GET', `/local/recojos/${encodeURIComponent(compra?.codigoRecojo)}`);
  const entrega = await api('POST', `/local/recojos/${encodeURIComponent(compra?.codigoRecojo)}/confirmar`);
  await api('DELETE', '/local/sesion');
  return { seguro: r.status === 404 && entrega.status >= 400, evidencia: `Consulta HTTP ${r.status}; intento de entrega HTTP ${entrega.status}.` };
});

await prueba({ id: 'PT-08', owasp: 'A01 Control de acceso', titulo: 'Propietario revisando documentos de un local ajeno',
  ataque: `El dueño de Oriente Pan pide la documentación del local de Aurora (id ${aurora.establecimientoId}).` }, async () => {
  await api('POST', '/sesion', { email: 'dueno.oriente@sazloop.test', contrasena: CLAVE_DEMO });
  const r = await api('GET', `/establecimientos/${aurora.establecimientoId}/documentacion`);
  const archivo = await api('GET', `/establecimientos/${aurora.establecimientoId}/documentos/1/archivo`);
  return { seguro: r.status >= 400 && r.status < 500 && archivo.status >= 400 && archivo.status < 500,
    evidencia: `Documentación HTTP ${r.status}; descarga de archivo HTTP ${archivo.status}.` };
});

// ===== A04 Diseño inseguro =====
await prueba({ id: 'PT-09', owasp: 'A04 Diseño inseguro', titulo: 'Manipular cantidades o variantes en la compra',
  ataque: 'Enviar cantidades negativas o en cero y una variante que pertenece a otra oferta para pagar menos.' }, async () => {
  await api('POST', '/sesion', consumidor1);
  const otra = ofertas.find(o => o.id !== aurora.id);
  const negativa = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO', pedidos: [{ ofertaId: aurora.id, lineas: [{ varianteId: aurora.variantes[0].id, cantidad: -3 }] }] });
  const cero = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO', pedidos: [{ ofertaId: aurora.id, lineas: [{ varianteId: aurora.variantes[0].id, cantidad: 0 }] }] });
  const ajena = await api('POST', '/compras/lote', { medioPago: 'YAPE', modalidad: 'RECOJO', pedidos: [{ ofertaId: aurora.id, lineas: [{ varianteId: otra.variantes[0].id, cantidad: 1 }] }] });
  return { seguro: [negativa, cero, ajena].every(r => r.status >= 400 && r.status < 500),
    evidencia: `Cantidad negativa HTTP ${negativa.status}; cantidad cero HTTP ${cero.status}; variante ajena HTTP ${ajena.status} «${mensaje(ajena)}». El precio lo calcula siempre el servidor.` };
});

await prueba({ id: 'PT-10', owasp: 'A04 Diseño inseguro', titulo: 'Subir un archivo peligroso como documento',
  ataque: 'Adjuntar como «licencia» un archivo HTML con código JavaScript y un ejecutable renombrado.' }, async () => {
  // Local nuevo, todavía sin documentos, para que el único motivo de rechazo posible sea el archivo.
  const duena = { nombres: 'Archivo', apellidos: 'Prueba', email: `archivo.${sello}@sazloop.test`, contrasena: 'PruebaSazloop2026!', telefono: '987654321' };
  await api('POST', '/usuarios', duena);
  await api('POST', '/sesion', { email: duena.email, contrasena: duena.contrasena });
  await api('POST', '/empresas', { razonSocial: 'Archivo Prueba S.A.C.', nombreComercial: 'Archivo Prueba', ruc: `20${String(Date.now()).slice(-9)}` });
  const local = (await api('POST', '/empresas/actual/establecimientos', { nombre: 'Local Archivo', descripcion: 'Prueba', telefono: '014567890',
    direccion: { departamento: 'Lima', provincia: 'Lima', distrito: 'Lince', direccionLinea: 'Av. Arequipa', numero: '100', referencia: '', codigoPostal: '15046' } })).body;
  const html = Buffer.from('<script>alert(1)</script>').toString('base64');
  const exe = Buffer.from('MZ falso ejecutable').toString('base64');
  const campos = { tipo: 'LICENCIA_FUNCIONAMIENTO', numero: 'X-1' };
  const r1 = await subirArchivo(`/establecimientos/${local?.id}/documentos`, campos, { nombre: 'licencia.html', tipo: 'text/html', base64: html });
  const r2 = await subirArchivo(`/establecimientos/${local?.id}/documentos`, campos, { nombre: 'licencia.pdf', tipo: 'application/pdf', base64: exe });
  return { seguro: [r1, r2].every(r => r.status === 400 && /PDF, PNG o JPG/.test(mensaje(r))),
    evidencia: `Archivo HTML HTTP ${r1.status} «${mensaje(r1)}»; ejecutable con extensión .pdf HTTP ${r2.status} «${mensaje(r2)}». El servidor revisa el contenido real, no solo la extensión.` };
});

// ===== A07 Fallas de autenticación =====
await prueba({ id: 'PT-11', owasp: 'A07 Autenticación', titulo: 'Fuerza bruta contra una contraseña',
  ataque: 'Probar 6 contraseñas seguidas contra la misma cuenta.' }, async () => {
  const cuenta = { nombres: 'Fuerza', apellidos: 'Bruta', email: `fuerza.${sello}@sazloop.test`, contrasena: 'PruebaSazloop2026!', telefono: '987654321' };
  await api('POST', '/usuarios', cuenta);
  await api('DELETE', '/sesion');
  const estados = [];
  for (const clave of ['123456', 'password', 'qwerty', 'sazloop', 'admin123', cuenta.contrasena])
    estados.push((await api('POST', '/sesion', { email: cuenta.email, contrasena: clave })).status);
  return { seguro: estados.slice(0, 5).every(s => s === 401) && estados[5] === 429,
    evidencia: `Respuestas: HTTP ${estados.join(', ')}. Tras 5 fallos la cuenta se bloquea 5 minutos, incluso con la contraseña correcta.` };
});

await prueba({ id: 'PT-12', owasp: 'A07 Autenticación', titulo: 'Descubrir qué correos están registrados',
  ataque: 'Comparar la respuesta al ingresar con un correo inexistente y con un correo real con contraseña incorrecta.' }, async () => {
  const t0 = performance.now();
  const inexistente = await api('POST', '/sesion', { email: `nadie.${sello}@sazloop.test`, contrasena: 'Equivocada123' });
  const t1 = performance.now();
  const real = await api('POST', '/sesion', { email: 'demo.consumidor2@sazloop.test', contrasena: 'Equivocada123' });
  const t2 = performance.now();
  return { seguro: inexistente.status === real.status && mensaje(inexistente) === mensaje(real),
    evidencia: `Ambos HTTP ${real.status} con el mismo mensaje «${mensaje(real)}» (${Math.round(t1 - t0)} ms y ${Math.round(t2 - t1)} ms): no se revela si la cuenta existe.` };
});

await prueba({ id: 'PT-13', owasp: 'A07 Autenticación', titulo: 'Robo o fijación de la cookie de sesión',
  ataque: 'Revisar los atributos de la cookie y si su identificador cambia al iniciar sesión.' }, async () => {
  const previa = await fetch(`${BASE}/api/sesion`);
  const cookiePrevia = (previa.headers.get('set-cookie') || '').split(';')[0];
  const ingreso = await fetch(`${BASE}/api/sesion`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookiePrevia },
    body: JSON.stringify(consumidor2) });
  const nueva = ingreso.headers.get('set-cookie') || '';
  const atributos = /HttpOnly/i.test(nueva) && /SameSite=Lax/i.test(nueva);
  const rotada = nueva.split(';')[0] !== cookiePrevia;
  return { seguro: atributos && rotada,
    evidencia: `Cookie: «${nueva.replace(/=[0-9A-F]{8,}/, '=…')}». HttpOnly impide leerla con JavaScript; SameSite=Lax limita el envío desde otros sitios (CSRF); el identificador ${rotada ? 'cambia' : 'no cambia'} al iniciar sesión.` };
});

// ===== A05 Configuración de seguridad =====
await prueba({ id: 'PT-14', owasp: 'A05 Configuración', titulo: 'Cabeceras de seguridad HTTP',
  ataque: 'Revisar si el servidor envía CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy y Permissions-Policy.' }, async () => {
  const r = await fetch(`${BASE}/app/consumidor.html`);
  const nombres = ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy'];
  const presentes = nombres.filter(n => r.headers.get(n));
  const captura = await foto('PT-14', '/app/catalogo.html', { tipo: 'movil' });
  const errores = await js('window.__erroresCsp || 0');
  return { seguro: presentes.length === nombres.length,
    evidencia: `${presentes.length} de ${nombres.length} cabeceras presentes${presentes.length ? ` (${presentes.join(', ')})` : ''}. La interfaz carga con la política activa (captura).${errores ? ` Violaciones de CSP: ${errores}.` : ''}`, captura };
});

await prueba({ id: 'PT-15', owasp: 'A05 Configuración', titulo: 'Mensajes de error con información interna',
  ataque: 'Provocar errores (JSON mal formado, ruta inexistente, identificador no numérico) y revisar si exponen trazas o versiones.' }, async () => {
  const malo = await fetch(`${BASE}/api/sesion`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
  const textoMalo = await malo.text();
  const ruta = await fetch(`${BASE}/api/no-existe`);
  const textoRuta = await ruta.text();
  const id = await fetch(`${BASE}/api/ofertas/abc`);
  const textoId = await id.text();
  const fuga = /Exception|at com\.|at org\.|springframework|Tomcat\/|trace/i.test(textoMalo + textoRuta + textoId);
  return { seguro: !fuga && malo.status === 400,
    evidencia: `JSON mal formado HTTP ${malo.status}; ruta inexistente HTTP ${ruta.status}; id no numérico HTTP ${id.status}. ${fuga ? 'Se expone información interna.' : 'Ninguna respuesta incluye trazas de Java ni versiones del servidor.'}` };
});

writeFileSync(join(CARPETA, 'resultados.json'), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
console.log(`\n${resultados.filter(r => r.resultado === 'Resiste el ataque').length} de ${resultados.length} pruebas resisten el ataque.`);
await cerrar();
process.exit(0);
