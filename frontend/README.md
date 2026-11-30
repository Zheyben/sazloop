# Sazloop — Frontend

Interfaz web de Sazloop hecha con **HTML, CSS y JavaScript sin frameworks**, usando módulos ES (`import` / `export`). Se comunica con el backend por la API REST `/api`. Para los avisos y las confirmaciones usa [SweetAlert2](https://sweetalert2.github.io/).

## Contenido de esta carpeta

| Elemento | Qué es |
|---|---|
| `index.html`, `css/`, `js/`, `img/` | Página pública de inicio y elección del portal de ingreso. |
| `app/` | Páginas y scripts de los portales: consumidor, compra por QR, trabajador, empresa y administración. |
| `app/vendor/` | Librería externa para generar códigos QR (no es código del grupo). |
| `tests/` | Pruebas automáticas (ejecutor de pruebas de Node + jsdom). |
| `package.json` | Dependencias de desarrollo y comandos (`npm test`, `npm run docs`). |
| `sonar-project.properties` | Configuración del análisis con SonarQube. |
| `jsdoc/` | Configuración de JSDoc para generar la documentación. |
| `documentacion/javadoc/` | Documentación del código generada con JSDoc (el equivalente de Javadoc en JavaScript). Abrir `documentacion/javadoc/index.html`. |
| `DiagramaClases.png` | Diagrama de módulos: qué archivo importa a cuál, qué páginas los cargan y qué rutas de la API usan. |
| `InformePruebaEstaticaCodigo.pdf` | Informe de análisis estático con SonarQube. |
| `InformePruebaRendimiento.pdf` | Informe de pruebas de rendimiento. |
| `InformePruebaSeguridad.pdf` | Informe de pruebas de seguridad. |

### Portales

| Portal | Páginas | Script principal |
|---|---|---|
| Inicio y acceso | `index.html`, `app/acceso-*.html` | `js/acceso.js`, `app/accesos.js` |
| Consumidor | `app/consumidor.html`, `catalogo.html`, `compras.html`, `perfil.html`, `notificaciones.html` | `app/portal-main.js` |
| Compra presencial (QR) | `app/qr.html` | `app/qr.js` |
| Trabajador del local | `app/trabajador.html` | `app/trabajador.js` |
| Empresa | `app/empresa.html` | `app/empresa.js` |
| Administración | `app/administrador.html` | `app/administrador.js` |

Las piezas compartidas están en `app/comun.js` (llamadas a la API, avisos, formatos) y en `app/panel.js` (componentes de los tres paneles de gestión).

## Cómo ejecutarlo

El frontend **no necesita un servidor propio**: el backend lo entrega junto con la API. Arranca el backend (ver [`../backend/README.md`](../backend/README.md)) y abre [http://localhost:8080/](http://localhost:8080/).

## Pruebas

Se necesita **Node 22 o superior**. Desde esta carpeta (`frontend/`):

```bat
npm install
npm test
```

`npm install` solo hace falta la primera vez: instala jsdom (un navegador simulado para las pruebas) y JSDoc. Para medir la cobertura:

```bat
npm run test:cobertura
```

## Volver a generar la documentación

```bat
npm run docs
```

El resultado queda en `documentacion/javadoc/`. El código documenta sus funciones con comentarios `//`; el plugin `jsdoc/comentarios-linea.js` los convierte en documentación al generarla, sin modificar el código fuente.
