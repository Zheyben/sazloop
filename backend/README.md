# Sazloop — Backend

API REST de Sazloop hecha con **Spring Boot 4.1** y **Java 21**. El mismo servidor también entrega las páginas del frontend: al compilar, Maven copia los archivos de `../frontend` como recursos estáticos. Por eso todo el sistema se abre desde una sola dirección: [http://localhost:8080/](http://localhost:8080/).

## Contenido de esta carpeta

| Elemento | Qué es |
|---|---|
| `src/main/java/com/sazloop/` | Código fuente, organizado por módulos (ver abajo). |
| `src/main/resources/` | Configuración de Spring (`application*.properties`) y archivos de la demo. |
| `src/test/java/com/sazloop/` | Pruebas automáticas (JUnit 5 + Spring Boot Test). |
| `pom.xml`, `mvnw`, `mvnw.cmd`, `.mvn/` | Proyecto Maven y su *wrapper* (no hace falta instalar Maven). |
| `application-local.properties.example` | Plantilla para el usuario y la contraseña de MySQL de cada integrante. |
| `documentacion/javadoc/` | Javadoc del código. Abrir `documentacion/javadoc/index.html`. |
| `DiagramaClases.png` | Diagrama de clases del dominio. |
| `InformePruebaEstaticaCodigo.pdf` | Informe de análisis estático con SonarQube. |
| `InformePruebaRendimiento.pdf` | Informe de pruebas de rendimiento. |
| `InformePruebaSeguridad.pdf` | Informe de pruebas de seguridad. |

### Módulos del código (`com.sazloop`)

| Paquete | Responsabilidad |
|---|---|
| `identidad` | Usuarios, consumidores, empresas, establecimientos, cuentas de local, perfil e inicio de sesión. |
| `afiliacion` | Solicitudes de afiliación de establecimientos, documentos y su revisión. |
| `ofertas` | Ofertas de packs sorpresa, variantes, stock, alérgenos y restricciones. |
| `reservas` | Reservas, detalle, retención de stock, códigos de recojo y recojos. |
| `transacciones` | Pagos y boletas simulados, cancelaciones, reembolsos y comisiones. |
| `experiencia` | Reseñas, notificaciones e impacto (alimento recuperado y CO₂ evitado). |
| `shared` | Piezas comunes: sesiones por rol, límite de intentos de inicio de sesión y manejo del tiempo. |
| `demo` | Carga de datos de demostración para el perfil `demo`. |

## Requisitos

- **JDK 21**.
- **MySQL 8.0**, solo para la opción B. La opción A usa H2 en memoria y no necesita instalar nada más.

## Cómo ejecutarlo

Todos los comandos se ejecutan **desde esta carpeta (`backend/`)**.

### Opción A: H2 con datos de demostración

```bat
mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev,demo
```

Cuando aparezca `Tomcat started on port 8080`, abre [http://localhost:8080/](http://localhost:8080/). Las cuentas de demostración están en el [README principal](../README.md).

### Opción B: MySQL local

1. Crea la base de datos una sola vez:

   ```sql
   CREATE DATABASE IF NOT EXISTS sazloop;
   ```

2. Copia `application-local.properties.example`, renombra la copia a `application-local.properties` y escribe tu usuario y tu contraseña de MySQL. Ese archivo está en el `.gitignore` y nunca se sube a GitHub.
3. Arranca el backend (el perfil `mysql` es el predeterminado):

   ```bat
   mvnw.cmd spring-boot:run
   ```

Las tablas se crean o se actualizan automáticamente al arrancar.

## Pruebas y cobertura

```bat
set SPRING_PROFILES_ACTIVE=dev
mvnw.cmd clean verify
```

El perfil `dev` hace que las pruebas usen H2 y no escriban en MySQL. El informe de cobertura (JaCoCo) queda en `target/site/jacoco/index.html`.

## Volver a generar el Javadoc

```bat
mvnw.cmd javadoc:javadoc -Ddoclint=none -Dshow=private
```

Maven deja el resultado en `target/reports/apidocs/`. Copia esa carpeta a `documentacion/javadoc/` para actualizar la versión que se entrega.
