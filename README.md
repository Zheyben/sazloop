# Sazloop

Link del video del funcionamiento de nuestra plataforma: https://youtu.be/ANOcZlP8wvk

Este es un proyecto académico universitario del curso "Desarrollo Web Integrado" basado en el tema N.º 91 "SalvemosLaComida". Los establecimientos ofrecen excedentes de comida aptos para consumo envueltos en packs sorpresa con descuento para los consumidores.

## Diagramas

Las imágenes en tamaño completo están en la carpeta [`diagramas-png/`](diagramas-png); sus archivos editables (draw.io y DBML), en [`diagramas-png/editables/`](diagramas-png/editables). Haz clic en cada imagen para verla ampliada.

### Diagrama de casos de uso

Un caso de uso por requerimiento funcional (CU/RF-01 a CU/RF-26), agrupados por módulo.

![Diagrama de casos de uso](diagramas-png/01-Diagrama%20de%20casos%20de%20uso.png)

### Diagrama de clases

Las 31 clases de dominio con sus atributos, métodos, relaciones y multiplicidades, organizadas en seis módulos.

![Diagrama de clases](diagramas-png/02-Diagrama%20de%20clases.png)

### Diagrama entidad-relación

Las 33 tablas de la base de datos MySQL (31 entidades y 2 tablas asociativas), con sus claves primarias y foráneas. El script de creación está en [`backend/basedatos/sazloop.sql`](backend/basedatos/sazloop.sql).

![Diagrama entidad-relación](diagramas-png/03-Diagrama%20ER%20de%20base%20de%20datos.png)

### Diagrama de módulos del frontend

Qué módulo de JavaScript importa a cuál, qué páginas los cargan y qué rutas de la API REST consume cada uno.

![Diagrama de módulos del frontend](diagramas-png/04-Diagrama%20de%20modulos%20del%20frontend.png)

## Requisitos para una computadora nueva y opciones de prueba del proyecto

- Windows con **JDK 21**.
- MySQL versión 8.0.

### Opción A: H2 con datos

Creado para ver una demostración de las cuentas ya registradas para todos los portales y evitar crear cuentas uno por uno. Esto se realizó para probar la plataforma y las funcionalidades que trae.

Desde la ruta `C:\Users\Emanuel\Documents\Proyectos\Sazloop\backend` abrimos el **CMD** y ejecutamos el siguiente comando:

```bat
mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev,demo
```

Cuando aparezca `Tomcat started on port 8080`, abre [http://localhost:8080/](http://localhost:8080/). El sitio público y los portales se abren desde esa misma dirección.
Utiliza los siguientes accesos para ingresar a las cuentas:

| Acceso | Establecimiento o persona | Usuario o correo | Contraseña |
| --- | --- | --- | --- |
| Administrador | Administración de prueba | `demo.admin@sazloop.test` | `SazloopDemo2026!` |
| Empresa | Aurora Cocina (Miraflores y San Borja) | `duena.aurora@sazloop.test` | `SazloopDemo2026!` |
| Empresa | Oriente Pan (Ate) | `dueno.oriente@sazloop.test` | `SazloopDemo2026!` |
| Empresa | Sazón Urbano (Ate) | `duena.sazon@sazloop.test` | `SazloopDemo2026!` |
| Trabajador | Aurora Miraflores | `demo.miraflores` | `SazloopDemo2026!` |
| Trabajador | Oriente Pan Ate | `demo.ayllon1` | `SazloopDemo2026!` |
| Trabajador | Sazón Urbano Ate | `demo.ayllon2` | `SazloopDemo2026!` |
| Consumidor | Valeria Quispe | `demo.consumidor1@sazloop.test` | `SazloopDemo2026!` |
| Consumidor | Diego Flores | `demo.consumidor2@sazloop.test` | `SazloopDemo2026!` |

Las cuentas de **trabajador** usan un nombre de usuario, no un correo, y se ingresan solo en [http://localhost:8080/app/acceso-locales.html](http://localhost:8080/app/acceso-locales.html) con la pestaña **Trabajador** seleccionada (el formulario dice «Ingresar como trabajador»). Las cuentas de **empresa** se ingresan en esa misma página con la pestaña **Empresa**. Tras 5 intentos fallidos seguidos, la cuenta se bloquea 5 minutos.

La demo carga **tres empresas, cuatro establecimientos, dos consumidores y tres ofertas**, una por cada establecimiento activo. Aurora San Borja queda pendiente de revisión administrativa, sin cuenta de trabajador ni oferta hasta que se apruebe.

## Opción B: MySQL local

Inicia MySQL y ejecuta una sola vez en MySQL Workbench o en la consola de MySQL:

```sql
CREATE DATABASE IF NOT EXISTS sazloop;
```

### Configurar MySQL

Tu usuario y contraseña de MySQL **no se escriben en el repositorio**. Cada integrante los guarda en un archivo local que Git ignora:

1. En la carpeta `backend/`, copia el archivo `application-local.properties.example`.
2. A la copia quítale el `.example` para que se llame `application-local.properties`.
3. Ábrelo y escribe tu usuario y tu contraseña de MySQL:

```properties
spring.datasource.username=root
spring.datasource.password=TU_CONTRASEÑA_DE_MYSQL
```

4. Arranca el backend **desde la carpeta `backend/`**: `mvnw.cmd spring-boot:run` (el perfil `mysql` es el predeterminado). El archivo se busca en la carpeta desde la que arrancas.

`application-local.properties` está en el `.gitignore`: nunca se sube a GitHub. Si no existe, el perfil `mysql` usa los valores de ejemplo de `application-mysql.properties` (`root` / `cambia_esto`) y no podrá conectarse. El perfil `dev` (H2) no lee este archivo.

Para ingresar al administrador debes ingresar estas credenciales:
- Email: admin@correo.com
- Contraseña: admin123

Abre [http://localhost:8080/](http://localhost:8080/) cuando arranque Tomcat. Las tablas se crean o actualizan automáticamente. **MySQL conserva sus datos** al detener la aplicación, pero una instalación nueva no recibe las cuentas de H2 ni las de otra computadora. La cuenta administradora se crea solamente si el correo indicado todavía no existe en esa base; cambiar la variable después no modifica su contraseña.

## Calidad del código y pruebas automáticas

El proyecto se analiza con **SonarQube** y tiene **561 pruebas automáticas**, todas sin fallos. Último análisis (29 de noviembre de 2026):

| | Seguridad | Fiabilidad | Mantenibilidad | Cobertura de pruebas | Pruebas | Umbral de calidad |
|---|---|---|---|---|---|---|
| Backend | A | A | A | **98,6 %** | 243 | ✅ Passed |
| Frontend | A | A | A | **98,3 %** | 318 | ✅ Passed |

![Tarjetas de SonarQube](backend/documentacion/capturas/sonarqube-proyectos.png)

El detalle de cada análisis está en `backend/InformePruebaEstaticaCodigo.pdf` y `frontend/InformePruebaEstaticaCodigo.pdf`.

### Correr las pruebas

**Backend** (Java 21), desde la carpeta `backend/`. Usa el perfil `dev` para no escribir en MySQL:

```bat
set SPRING_PROFILES_ACTIVE=dev
mvnw.cmd clean verify
```

El informe de cobertura queda en `backend/target/site/jacoco/index.html`.

**Frontend** (Node 22 o superior), desde la carpeta `frontend/`. `npm install` solo la primera vez: instala jsdom, un navegador simulado que se usa solo para las pruebas.

```bat
npm install
npm test
```

### Evidencias de las pruebas

Los scripts que ejecutaron las pruebas, sus resultados y las capturas están en [`docs/informes/Proyecto final/reportes/`](docs/informes/Proyecto%20final/reportes):

| Prueba | Reporte | Script y resultados |
|---|---|---|
| Funcionales (39 casos, 26 RF) | [`InformePruebasFuncionales.pdf`](docs/informes/Proyecto%20final/reportes/InformePruebasFuncionales.pdf) | [`pruebas-funcionales/`](docs/informes/Proyecto%20final/reportes/pruebas-funcionales) |
| Penetración (OWASP ZAP y 15 ataques) | [`backend/InformePruebaSeguridad.pdf`](backend/InformePruebaSeguridad.pdf) | [`pruebas-penetracion/`](docs/informes/Proyecto%20final/reportes/pruebas-penetracion) |
| Rendimiento (carga sobre MySQL y Core Web Vitals) | [`backend/InformePruebaRendimiento.pdf`](backend/InformePruebaRendimiento.pdf) y [`frontend/InformePruebaRendimiento.pdf`](frontend/InformePruebaRendimiento.pdf) | [`pruebas-rendimiento/`](docs/informes/Proyecto%20final/reportes/pruebas-rendimiento) |

## Entregables del proyecto final

| Entregable | Backend | Frontend |
|---|---|---|
| Código | [`backend/src/`](backend/src) | [`frontend/app/`](frontend/app), [`frontend/js/`](frontend/js) |
| Documentación del código | [`backend/documentacion/javadoc/`](backend/documentacion/javadoc/index.html) | [`frontend/documentacion/javadoc/`](frontend/documentacion/javadoc/index.html) (JSDoc) |
| Diagrama de clases | [`backend/DiagramaClases.png`](backend/DiagramaClases.png) | [`frontend/DiagramaClases.png`](frontend/DiagramaClases.png) (diagrama de módulos) |
| Casos de uso y modelo ER | [`diagramas-png/`](diagramas-png) (todos los diagramas en PNG y sus editables) | |
| Prueba estática de código | [`backend/InformePruebaEstaticaCodigo.pdf`](backend/InformePruebaEstaticaCodigo.pdf) | [`frontend/InformePruebaEstaticaCodigo.pdf`](frontend/InformePruebaEstaticaCodigo.pdf) |
| Prueba de rendimiento | `backend/InformePruebaRendimiento.pdf` | `frontend/InformePruebaRendimiento.pdf` |
| Prueba de seguridad | `backend/InformePruebaSeguridad.pdf` | `frontend/InformePruebaSeguridad.pdf` |
| Guía de instalación | [`backend/README.md`](backend/README.md) | [`frontend/README.md`](frontend/README.md) |

Documentos generales, en esta carpeta:

- [`InformeFinal.pdf`](InformeFinal.pdf)
- [`ProjectCharter.pdf`](ProjectCharter.pdf)
- [`CronogramaActividades.pdf`](CronogramaActividades.pdf)
- `VideoFuncionamiento.mp4`