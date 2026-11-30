// Detalle del pack en pantallas táctiles (ofertas-portal.js): cerrar tocando fuera, bloqueo del desplazamiento
// de fondo, el botón «Añadir al carrito» con toques y punteros, errores al guardar y la clave de cada pedido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina, esperar, clic, CONSUMIDOR } from './navegador.js';

const CLAVE = `sazloop-carrito-${CONSUMIDOR.id}`;
const OFERTA = {
  id: 1, establecimientoId: 10, establecimiento: 'Panadería 1', distrito: 'Ate', direccion: 'Av. Central 123',
  calificacion: 4.5, pack: 'Pack Dulce', descripcion: 'Panes y postres del día', posiblesProductos: 'Croissants',
  alergenos: [], restricciones: [], inicioRecojo: '2026-12-01T18:00:00', finRecojo: '2026-12-01T21:00:00',
  estado: 'PUBLICADA', distanciaKm: null,
  variantes: [{ id: 11, tamanio: 'PEQUENO', precioReferencial: 20, precioDescuento: 8, ahorro: 12, stockDisponible: 5 }]
};

const pagina = abrirPagina('catalogo.html', {
  servidor: {
    'GET /api/sesion': CONSUMIDOR,
    'GET /api/notificaciones': [],
    'GET /api/compras/mias': [],
    'GET /api/ofertas': [OFERTA],
    'GET /api/ofertas/1': OFERTA
  }
});
await import('../app/portal-main.js');
await esperar();

// El botón ignora un segundo toque durante 700 ms; cada prueba adelanta el reloj para empezar limpia.
const relojReal = Date.now;
let adelanto = 0;
Date.now = () => relojReal() + adelanto;
const avanzarReloj = () => { adelanto += 1000; };

const detalle = () => pagina.$('#detalle');
const boton = () => pagina.$('.detalle-agregar');
const carrito = () => JSON.parse(pagina.window.sessionStorage.getItem(CLAVE) || '[]');

async function abrirDetalle(unidades = 1) {
  pagina.window.sessionStorage.removeItem(CLAVE);
  avanzarReloj();
  clic(pagina.$('#lista .tarjeta-pack .pack-accion'));
  await esperar();
  const campo = pagina.$('input[name="v11"]');
  campo.value = String(unidades);
  campo.dispatchEvent(new pagina.window.Event('input', { bubbles: true }));
}

function puntero(tipo, { x = 10, y = 10, pointerType = 'touch', button = 0 } = {}) {
  const evento = new pagina.window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button });
  Object.defineProperty(evento, 'pointerType', { value: pointerType });
  boton().dispatchEvent(evento);
}

test('tocar fuera del recuadro cierra el detalle; tocar dentro no', async () => {
  await abrirDetalle();
  clic(pagina.$('.detalle-marco'));
  assert.equal(detalle().open, true, 'un toque dentro del recuadro no lo cierra');
  clic(detalle());
  assert.equal(detalle().open, false);
});

test('con el detalle abierto, deslizar el fondo no desplaza la página', async () => {
  await abrirDetalle();
  const fondo = new pagina.window.Event('touchmove', { bubbles: true, cancelable: true });
  detalle().dispatchEvent(fondo);
  assert.equal(fondo.defaultPrevented, true);
  const dentro = new pagina.window.Event('touchmove', { bubbles: true, cancelable: true });
  pagina.$('.detalle-marco').dispatchEvent(dentro);
  assert.equal(dentro.defaultPrevented, false, 'dentro del recuadro sí se puede desplazar');
  detalle().close();
});

test('un toque sin moverse en «Añadir al carrito» añade el pack una sola vez', async () => {
  await abrirDetalle(2);
  puntero('pointerdown');
  puntero('pointerup', { x: 14, y: 12 });
  clic(boton()); // el navegador dispara también el clic del mismo toque: no debe duplicar
  await esperar();
  assert.equal(carrito().length, 1);
  assert.deepEqual(carrito()[0].lineas, [{ varianteId: 11, cantidad: 2 }]);
  assert.equal(detalle().open, false);
});

test('si el dedo se desliza sobre el botón, no añade nada', async () => {
  await abrirDetalle();
  puntero('pointerdown');
  puntero('pointerup', { x: 60, y: 10 });
  await esperar();
  assert.equal(carrito().length, 0);
  assert.equal(detalle().open, true);
  detalle().close();
});

test('ignora el botón derecho del mouse y un pointerup sin pointerdown previo', async () => {
  await abrirDetalle();
  puntero('pointerdown', { pointerType: 'mouse', button: 2 });
  puntero('pointerup', { pointerType: 'mouse', button: 2 });
  puntero('pointerup');
  await esperar();
  assert.equal(carrito().length, 0);
  assert.equal(detalle().open, true);
  detalle().close();
});

test('si no se puede guardar el carrito, lo avisa sin cerrar el detalle', async () => {
  await abrirDetalle();
  pagina.alertas.length = 0;
  const almacen = Object.getPrototypeOf(pagina.window.sessionStorage);
  const guardar = almacen.setItem;
  almacen.setItem = () => { throw new Error('Almacenamiento lleno'); };
  try {
    pagina.$('#formulario-detalle-pack').requestSubmit();
    await esperar();
  } finally {
    almacen.setItem = guardar;
  }
  assert.equal(pagina.$('.detalle-aviso').textContent, 'Almacenamiento lleno');
  assert.ok(pagina.alertas.some(a => a.title === 'No se pudo añadir' && a.text === 'Almacenamiento lleno'));
  assert.equal(detalle().open, true);
  detalle().close();
});

test('la clave del pedido usa randomUUID y, si no existe, getRandomValues', async () => {
  const { nuevaClavePedido } = await import('../app/ofertas-portal.js');
  assert.match(nuevaClavePedido(), /^[0-9a-f-]{36}$/);
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const clave = nuevaClavePedido(1_700_000_000_000);
    assert.match(clave, /^pedido-[0-9a-z]+-[0-9a-z]+$/);
    assert.notEqual(clave, nuevaClavePedido(1_700_000_000_000), 'dos claves seguidas son distintas');
  } finally {
    delete globalThis.crypto.randomUUID;
  }
});

test('no hubo errores de JavaScript en la página', () => {
  Date.now = relojReal;
  assert.deepEqual(pagina.errores, []);
});
