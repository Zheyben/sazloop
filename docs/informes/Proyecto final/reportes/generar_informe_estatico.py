"""Genera los informes de prueba estática de código (backend y frontend) en HTML.

Los datos provienen del análisis de SonarQube Community Build 26.11 del 29/11/2026 (API /api/measures)
y del análisis enviado por el docente el 20/10/2026. Después, Edge convierte cada HTML a PDF:
  msedge --headless=new --no-pdf-header-footer --print-to-pdf=<salida.pdf> <archivo.html>
"""
import html
import sys
from pathlib import Path

CARPETA = Path(__file__).parent

CSS = """
@page { size: A4; margin: 16mm 15mm 16mm 15mm; }
* { box-sizing: border-box; }
body { font: 10.5pt/1.45 Arial, Helvetica, sans-serif; color: #1b1f24; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 4px; color: #14532d; }
h2 { font-size: 13pt; color: #14532d; border-bottom: 2px solid #b7d7c2; padding-bottom: 3px; margin: 22px 0 10px; break-after: avoid; }
h3 { font-size: 11pt; margin: 14px 0 6px; break-after: avoid; }
p { margin: 6px 0; }
.portada { border: 1px solid #b7d7c2; background: #f3f9f5; padding: 16px 18px; border-radius: 6px; }
.portada .sub { font-size: 12pt; color: #335; margin-bottom: 10px; }
.meta { width: 100%; border-collapse: collapse; margin-top: 8px; }
.meta td { padding: 3px 6px; border: none; vertical-align: top; }
.meta td:first-child { color: #555; width: 34%; }
table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; break-inside: auto; }
th, td { border: 1px solid #cfd6dd; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #e8f1eb; font-weight: bold; }
tr { break-inside: avoid; }
td.num, th.num { text-align: right; white-space: nowrap; }
.tarjetas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0; }
.tarjeta { border: 1px solid #cfd6dd; border-radius: 6px; padding: 8px; text-align: center; break-inside: avoid; }
.tarjeta .t { font-size: 9pt; color: #555; }
.tarjeta .v { font-size: 17pt; font-weight: bold; margin-top: 2px; }
.nota { display: inline-block; width: 30px; height: 30px; line-height: 30px; border-radius: 50%; color: #fff; font-weight: bold; font-size: 14pt; }
.A { background: #1f8a4c; } .B { background: #84b31b; } .C { background: #d99a06; }
.mini { display: inline-block; min-width: 20px; padding: 0 5px; border-radius: 9px; color: #fff; font-weight: bold; text-align: center; }
.pasa { display: inline-block; background: #1f8a4c; color: #fff; padding: 2px 10px; border-radius: 4px; font-weight: bold; }
.barra { background: #e5e9ed; height: 9px; border-radius: 4px; overflow: hidden; min-width: 110px; }
.barra span { display: block; height: 100%; background: #1f8a4c; }
.aviso { border-left: 4px solid #d99a06; background: #fff8e6; padding: 6px 10px; margin: 8px 0; font-size: 9.5pt; }
code { font-family: Consolas, monospace; font-size: 9pt; background: #f1f3f5; padding: 0 3px; border-radius: 3px; }
pre { font-family: Consolas, monospace; font-size: 8.8pt; background: #f1f3f5; padding: 8px; border-radius: 4px; white-space: pre-wrap; break-inside: avoid; }
ul { margin: 4px 0 4px 18px; padding: 0; }
.pie { margin-top: 18px; font-size: 8.5pt; color: #666; border-top: 1px solid #ddd; padding-top: 6px; }
"""

INTEGRANTES = ["Espinoza Caso, Emanuel Anthony", "Capillo Delgado, Peter Julián Franco", "Bernuy Sedano, Mirko Daniel",
               "Porras Ipanaque, Jhanpier Alejandro", "Guerra Casas, Piero Leonardo"]


def e(texto):
    return html.escape(str(texto))


def nota(letra, mini=False):
    return f'<span class="{"mini" if mini else "nota"} {letra}">{letra}</span>'


def barra(valor):
    if valor in ("", None):
        return '<span style="color:#888">sin código ejecutable</span>'
    return f'<div class="barra"><span style="width:{float(valor)}%"></span></div>'


def tabla(cabeceras, filas, numericas=()):
    cab = "".join(f'<th class="{"num" if i in numericas else ""}">{e(c)}</th>' for i, c in enumerate(cabeceras))
    cuerpo = "".join("<tr>" + "".join(
        f'<td class="{"num" if i in numericas else ""}">{c}</td>' for i, c in enumerate(f)) + "</tr>" for f in filas)
    return f"<table><thead><tr>{cab}</tr></thead><tbody>{cuerpo}</tbody></table>"


def documento(d):
    tarjetas = "".join(f'<div class="tarjeta"><div class="t">{e(t)}</div><div class="v">{v}</div></div>' for t, v in d["tarjetas"])
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{e(d['titulo'])}</title><style>{CSS}</style></head><body>
<div class="portada">
  <h1>Informe de prueba estática de código</h1>
  <div class="sub"><b>{e(d['parte'])}</b> · Plataforma Sazloop — «Lo bueno sigue fluyendo»</div>
  <table class="meta">
    <tr><td>Curso</td><td>Desarrollo Web Integrado — Proyecto N.º 91 «SalvemosLaComida»</td></tr>
    <tr><td>Integrantes (Grupo 3)</td><td>{'<br>'.join(e(i) for i in INTEGRANTES)}</td></tr>
    <tr><td>Herramienta</td><td>SonarQube Community Build 26.11.0.134175 (servidor local en Docker)</td></tr>
    <tr><td>Proyecto en SonarQube</td><td>{e(d['proyecto'])} (clave <code>{e(d['clave'])}</code>), rama <code>main</code></td></tr>
    <tr><td>Fecha del análisis</td><td>29 de noviembre de 2026</td></tr>
    <tr><td>Resultado</td><td><span class="pasa">✓ Umbral de calidad: PASA</span> &nbsp; 0 observaciones abiertas · 0 hotspots de seguridad</td></tr>
  </table>
</div>

<h2>1. Objetivo y alcance</h2>
<p>{d['objetivo']}</p>
<p>La prueba estática revisa el código fuente <b>sin ejecutar la aplicación</b>: SonarQube aplica sus reglas de seguridad,
fiabilidad y mantenibilidad, mide la duplicación y la complejidad, e incorpora la cobertura que generan las pruebas
automáticas. Como criterio de aceptación se usó el umbral de calidad por defecto de SonarQube (<i>Sonar way</i>):
ninguna observación nueva, cobertura del código nuevo de al menos 80 % y duplicación del código nuevo de 3 % o menos.</p>

<h2>2. Configuración del análisis</h2>
{tabla(["Elemento", "Valor"], d['configuracion'] + [["Fuente de los datos", "API del servidor SonarQube local (<code>/api/measures</code>, <code>/api/issues</code>, <code>/api/hotspots</code>, <code>/api/qualitygates</code>), 29/11/2026. Repositorio: https://github.com/Zheyben/Sazloop"]])}

<h2>3. Resultado general</h2>
<div class="tarjetas">{tarjetas}</div>
<p>{d['resumen']}</p>

<h2>4. Métricas del código analizado</h2>
{tabla(["Métrica", "Valor", "Interpretación"], d['metricas'], numericas=(1,))}

<h2>5. Comparación con el análisis del 20 de octubre de 2026</h2>
<p>El docente entregó un análisis inicial del proyecto el 20/10/2026, que se tomó como línea base. La tabla compara ese
resultado con el análisis final.</p>
{tabla(["Indicador", "20/10/2026 (inicial)", "29/11/2026 (final)"], d['comparacion'])}
<div class="aviso">El análisis inicial se realizó en otro servidor y con otra versión de SonarQube (26.7). Algunas reglas cambian
entre versiones, por lo que la comparación es orientativa regla por regla; los totales y las calificaciones sí son comparables.</div>

<h2>6. Observaciones encontradas y su corrección</h2>
{d['correcciones']}

<h2>7. Cobertura de pruebas por {e(d['unidad'])}</h2>
<p>{d['cobertura_intro']}</p>
{tabla(d['cobertura_cab'], d['cobertura'], numericas=(1, 2, 3))}

<h2>8. Conclusiones</h2>
<ul>{''.join(f'<li>{c}</li>' for c in d['conclusiones'])}</ul>

<h2>Anexo. Cómo repetir el análisis</h2>
<p>Requisitos: Docker Desktop con el contenedor de SonarQube iniciado (<code>docker start sonarqube</code>), {e(d['requisitos'])}
y un token de SonarQube (<i>My Account → Security</i>) guardado en la variable de entorno <code>SONAR_TOKEN</code>.</p>
<pre>{e(d['comandos'])}</pre>
</body></html>"""


def fila_cov(nombre, ncloc, cov, lineas, ramas):
    return [nombre, f"{ncloc:,}".replace(",", " "), f"{cov.replace('.', ',')} %" if cov else "—", barra(cov)]


BACKEND = {
    "titulo": "Informe de prueba estática - Backend",
    "parte": "Backend (API REST · Java 21 · Spring Boot 4.1)",
    "proyecto": "GRUPO 3", "clave": "grupo3-sazloop-backend",
    "objetivo": "Verificar la calidad del código del backend de Sazloop antes de la entrega final: confirmar que no tiene "
                "vulnerabilidades, errores de fiabilidad ni problemas de mantenibilidad pendientes, y que las pruebas "
                "automáticas recorren prácticamente todo el código. Se analizaron las fuentes de <code>backend/src/main/java</code> "
                "y el <code>pom.xml</code>; las pruebas de <code>backend/src/test/java</code> se usan para medir la cobertura.",
    "configuracion": [
        ["Escáner", "SonarScanner para Maven (<code>sonar-maven-plugin</code> 5.1), ejecutado desde <code>backend/</code>"],
        ["Código analizado", "Java (5 059 líneas) y XML (131 líneas): 144 archivos"],
        ["Pruebas y cobertura", "239 pruebas JUnit 5 + Spring Boot Test con base H2 (perfil <code>dev</code>); cobertura con JaCoCo 0.8.13 (<code>target/site/jacoco/jacoco.xml</code>)"],
        ["Configuración", "Propiedades <code>sonar.*</code> en <code>backend/pom.xml</code>"],
        ["Umbral de calidad", "Sonar way (predeterminado de SonarQube)"],
    ],
    "tarjetas": [
        ("Seguridad", nota("A") + "<div style='font-size:9pt'>0 vulnerabilidades</div>"),
        ("Fiabilidad", nota("A") + "<div style='font-size:9pt'>0 errores</div>"),
        ("Mantenibilidad", nota("A") + "<div style='font-size:9pt'>0 observaciones · deuda 0,0 %</div>"),
        ("Hotspots de seguridad", nota("A") + "<div style='font-size:9pt'>0 por revisar</div>"),
        ("Cobertura", "98,6 %"),
        ("Pruebas automáticas", "239"),
        ("Duplicación", "0,3 %"),
        ("Umbral de calidad", '<span class="pasa">PASA</span>'),
    ],
    "resumen": "El backend obtiene la calificación <b>A</b> en las tres dimensiones de calidad, <b>no tiene observaciones abiertas</b> "
               "ni puntos sensibles de seguridad por revisar, y cumple el umbral de calidad. Las 239 pruebas automáticas cubren "
               "el 99,0 % de las líneas y el 97,8 % de las condiciones (ramas) del código.",
    "metricas": [
        ["Líneas de código (sin comentarios ni blancos)", "5 190", "Java 5 059 · XML 131"],
        ["Archivos / clases / métodos", "144 / 177 / 339", "Seis módulos de dominio más <code>shared</code> y <code>demo</code>"],
        ["Complejidad ciclomática", "757", "Promedio de 2,2 caminos por método: métodos cortos y fáciles de probar"],
        ["Complejidad cognitiva", "369", "Ningún método supera el límite de 15 que exige SonarQube"],
        ["Densidad de comentarios", "5,9 %", "Javadoc en clases y métodos públicos (ver <code>backend/documentacion/javadoc</code>)"],
        ["Cobertura total", "98,6 %", "Combina líneas y condiciones"],
        ["Cobertura de líneas", "99,0 %", "1 737 de 1 755 líneas ejecutables (18 sin cubrir)"],
        ["Cobertura de condiciones", "97,8 %", "804 de 822 condiciones (18 sin cubrir)"],
        ["Líneas duplicadas", "0,3 %", "2 bloques duplicados"],
        ["Deuda técnica", "0,0 %", "Tiempo estimado de corrección pendiente: 0"],
    ],
    "comparacion": [
        ["Seguridad", nota("A", True) + " 0 observaciones", nota("A", True) + " 0 observaciones"],
        ["Fiabilidad", nota("C", True) + " 46 observaciones", nota("A", True) + " <b>0 observaciones</b>"],
        ["Mantenibilidad", nota("A", True) + " 59 observaciones · deuda 0,2 %", nota("A", True) + " <b>0 observaciones</b> · deuda 0,0 %"],
        ["Hotspots de seguridad", "0", "0"],
        ["Cobertura de pruebas", "0,0 % (0 pruebas medidas)", "<b>98,6 %</b> (239 pruebas)"],
        ["Duplicación", "0,4 % (2 bloques)", "0,3 % (2 bloques)"],
        ["Líneas de código", "4 494", "5 190"],
        ["Umbral de calidad", "—", '<span class="pasa">PASA</span>'],
    ],
    "correcciones": """
<h3>6.1 Observaciones del análisis inicial (20/10/2026)</h3>
<p>El análisis inicial reportó 46 observaciones de fiabilidad y 59 de mantenibilidad. Una misma regla (S8688) cuenta en las dos
dimensiones. Todas se corrigieron el 26/11/2026 (commit <code>019122a</code>, «Corrección a la par de la auditoría de SC»).</p>
""" + tabla(["Regla", "Descripción", "Cant.", "Corrección aplicada"], [
        ["java:S8688", "Los métodos <code>.now()</code> deben indicar la zona horaria", "43",
         "Se creó la clase <code>shared/Tiempo</code>, el reloj único del sistema en la zona <code>America/Lima</code>; todas las fechas usan <code>Tiempo.ahora()</code> y <code>Tiempo.hoy()</code>"],
        ["java:S1659", "No declarar varias variables en una misma línea", "4", "Una declaración por línea en <code>IndicadoresEmpresaService</code>"],
        ["java:S1135", "Comentarios <code>TODO</code> pendientes", "3", "Se completaron o retiraron las tareas pendientes"],
        ["java:S3776", "Complejidad cognitiva mayor a 15", "3", "Se dividieron los métodos en métodos auxiliares más pequeños"],
        ["java:S6218", "<code>record</code> con arreglos sin <code>equals</code>/<code>hashCode</code>", "3", "Se sobrescribieron <code>equals</code>, <code>hashCode</code> y <code>toString</code> en los 3 <code>record</code> con arreglos de bytes"],
        ["java:S1192", "Textos literales duplicados", "2", "Se reemplazaron por constantes"],
        ["java:S3358", "Operadores ternarios anidados", "2", "Se reescribieron como sentencias independientes"],
        ["java:S107", "Método con demasiados parámetros (11)", "1", "Se reorganizó el método de carga de datos de demostración"],
        ["java:S1612", "Lambda reemplazable por referencia a método", "1", "Se usó <code>Resena::getCalificacion</code>"],
    ], numericas=(2,)) + """
<h3>6.2 Observaciones del primer análisis propio (26/11/2026)</h3>
""" + tabla(["Regla", "Problema", "Corrección"], [
        ["java:S8786", "La expresión regular <code>[.\\s]+$</code> de <code>RevisionAfiliacionService</code> podía volverse lenta con textos especiales (<i>backtracking</i>)",
         "Se reemplazó por un recorrido del texto desde el final que quita puntos y espacios; mismo resultado y sin riesgo de lentitud"],
        ["java:S8700", "Una prueba calculaba una duración entre dos <code>LocalDateTime</code>, que no tienen zona horaria",
         "La prueba compara dos <code>ZonedDateTime</code> en la zona <code>America/Lima</code>"],
    ]) + "<p>Resultado: el análisis final del 29/11/2026 no reporta ninguna observación abierta.</p>",
    "unidad": "módulo",
    "cobertura_intro": "Cobertura total (líneas y condiciones) de cada módulo del paquete <code>com.sazloop</code>. Las líneas sin cubrir se "
                       "concentran en el módulo <code>demo</code>, que solo carga datos de demostración en la base H2 y no forma parte de la lógica de negocio.",
    "cobertura_cab": ["Módulo", "Líneas de código", "Cobertura", ""],
    "cobertura": [
        fila_cov("afiliacion — solicitudes, documentos y revisión", 1264, "100.0", 0, 0),
        fila_cov("identidad — usuarios, empresas y locales", 1241, "98.7", 0, 0),
        fila_cov("reservas — reservas, retención de stock y recojo", 1029, "98.8", 0, 0),
        fila_cov("ofertas — packs, variantes y publicación", 692, "98.7", 0, 0),
        fila_cov("experiencia — reseñas, notificaciones e impacto", 369, "100.0", 0, 0),
        fila_cov("transacciones — pagos, boletas y comisiones", 205, "100.0", 0, 0),
        fila_cov("demo — datos de demostración (H2)", 157, "78.6", 0, 0),
        fila_cov("shared — sesiones, reloj y límite de intentos", 88, "100.0", 0, 0),
        ["<b>Total del backend</b>", "<b>5 059</b>", "<b>98,6 %</b>", barra("98.6")],
    ],
    "conclusiones": [
        "El backend cumple el umbral de calidad de SonarQube con calificación <b>A</b> en seguridad, fiabilidad y mantenibilidad, sin observaciones ni hotspots pendientes.",
        "Las 105 observaciones del análisis inicial se corrigieron. La principal, el uso de fechas sin zona horaria (43 casos), se resolvió con un reloj único en la hora de Perú, lo que además evita errores en los horarios de recojo si el servidor corre en otra zona.",
        "La cobertura pasó de 0 % a <b>98,6 %</b> gracias a 239 pruebas automáticas que incluyen casos de error y validación de reglas de negocio.",
        "La complejidad y la duplicación se mantienen bajas (0,3 %), lo que facilita el mantenimiento por cualquier integrante del equipo.",
    ],
    "requisitos": "Java 21",
    "comandos": "cd backend\n$env:SPRING_PROFILES_ACTIVE = \"dev\"\n.\\mvnw.cmd clean verify sonar:sonar \"-Dsonar.scm.disabled=true\"",
}

FRONTEND = {
    "titulo": "Informe de prueba estática - Frontend",
    "parte": "Frontend (HTML · CSS · JavaScript con módulos ES)",
    "proyecto": "GRUPO 3 FRONT", "clave": "grupo3-sazloop-frontend",
    "objetivo": "Verificar la calidad del código del frontend de Sazloop antes de la entrega final: confirmar que no tiene "
                "vulnerabilidades, errores de fiabilidad ni problemas de mantenibilidad pendientes, y que las pruebas automáticas "
                "de las pantallas recorren todo el código JavaScript. Se analizaron las páginas, hojas de estilo y scripts de "
                "<code>frontend/</code>; se excluyen la librería externa <code>app/vendor</code>, las pruebas y los archivos generados.",
    "configuracion": [
        ["Escáner", "SonarScanner CLI (imagen Docker <code>sonarsource/sonar-scanner-cli</code>), ejecutado desde <code>frontend/</code>"],
        ["Código analizado", "JavaScript (2 923 líneas), CSS (1 202) y HTML (998): 38 archivos"],
        ["Exclusiones", "<code>app/vendor/**</code> (generador de QR de terceros), <code>tests/**</code>, <code>documentacion/**</code>, <code>jsdoc/**</code>, <code>coverage/**</code>, <code>node_modules/**</code>"],
        ["Pruebas y cobertura", "318 pruebas con el ejecutor de pruebas de Node.js y jsdom (navegador simulado); cobertura en formato LCOV (<code>coverage/lcov.info</code>)"],
        ["Configuración", "<code>frontend/sonar-project.properties</code> y <code>frontend/package.json</code>"],
        ["Umbral de calidad", "Sonar way (predeterminado de SonarQube)"],
    ],
    "tarjetas": [
        ("Seguridad", nota("A") + "<div style='font-size:9pt'>0 vulnerabilidades</div>"),
        ("Fiabilidad", nota("A") + "<div style='font-size:9pt'>0 errores</div>"),
        ("Mantenibilidad", nota("A") + "<div style='font-size:9pt'>0 observaciones · deuda 0,0 %</div>"),
        ("Hotspots de seguridad", nota("A") + "<div style='font-size:9pt'>0 por revisar</div>"),
        ("Cobertura", "98,3 %"),
        ("Pruebas automáticas", "318"),
        ("Duplicación", "0,0 %"),
        ("Umbral de calidad", '<span class="pasa">PASA</span>'),
    ],
    "resumen": "El frontend obtiene la calificación <b>A</b> en las tres dimensiones de calidad, <b>no tiene observaciones abiertas</b> "
               "ni puntos sensibles de seguridad por revisar, y cumple el umbral de calidad. Las 318 pruebas automáticas recorren el "
               "<b>100 % de las líneas</b> de JavaScript y el 94,2 % de sus condiciones.",
    "metricas": [
        ["Líneas de código (sin comentarios ni blancos)", "5 123", "JavaScript 2 923 · CSS 1 202 · HTML 998"],
        ["Archivos / funciones", "38 / 418", "17 scripts, 16 páginas HTML y 5 hojas de estilo"],
        ["Complejidad ciclomática", "1 069", "Promedio de 2,6 caminos por función"],
        ["Complejidad cognitiva", "819", "Ninguna función supera el límite de SonarQube"],
        ["Densidad de comentarios", "2,6 %", "Funciones comentadas; documentación generada con JSDoc (<code>frontend/documentacion/javadoc</code>)"],
        ["Cobertura total", "98,3 %", "Combina líneas y condiciones"],
        ["Cobertura de líneas", "100,0 %", "3 218 de 3 218 líneas ejecutables"],
        ["Cobertura de condiciones", "94,2 %", "1 272 de 1 350 condiciones (78 sin cubrir)"],
        ["Líneas duplicadas", "0,0 %", "Sin bloques duplicados"],
        ["Deuda técnica", "0,0 %", "Tiempo estimado de corrección pendiente: 0"],
    ],
    "comparacion": [
        ["Seguridad", nota("B", True) + " 8 observaciones", nota("A", True) + " <b>0 observaciones</b>"],
        ["Fiabilidad", nota("C", True) + " 2 observaciones", nota("A", True) + " <b>0 observaciones</b>"],
        ["Mantenibilidad", nota("A", True) + " 58 observaciones", nota("A", True) + " <b>0 observaciones</b> · deuda 0,0 %"],
        ["Hotspots de seguridad", "0", "0"],
        ["Cobertura de pruebas", "0,0 % (sin pruebas)", "<b>98,3 %</b> (318 pruebas)"],
        ["Duplicación", "0,0 %", "0,0 %"],
        ["Umbral de calidad", "—", '<span class="pasa">PASA</span>'],
    ],
    "correcciones": """
<p>Las 68 observaciones del análisis inicial (8 de seguridad, 2 de fiabilidad y 58 de mantenibilidad) se atendieron en tres etapas:</p>
""" + tabla(["Fecha", "Observaciones", "Regla / problema", "Corrección aplicada"], [
        ["26/11/2026", "17", "Las 8 de seguridad, las 2 de fiabilidad y 7 de mantenibilidad del análisis inicial",
         "Corrección del código junto con la auditoría (commit <code>019122a</code>). El primer análisis propio, ya con SonarQube 26.11, no reportó ninguna de seguridad ni de fiabilidad"],
        ["26/11/2026", "51", "<code>javascript:S9383</code>: las promesas deben esperarse con <code>await</code>, terminar en <code>.catch</code> o marcarse como ignoradas con <code>void</code>",
         "Se revisaron las 51 llamadas. En 50, la función ya maneja sus propios errores o es un aviso visual: se marcaron con <code>void</code>. En <code>compras.js</code>, <code>mostrarCarrito()</code> no manejaba sus errores: se agregó <code>.catch</code> con el aviso «No se pudo mostrar el carrito»"],
        ["29/11/2026", "1", "<code>javascript:S2245</code>: uso de <code>Math.random()</code> (generador predecible) para la clave de cada pedido del carrito, introducido por el ajuste de vista responsive",
         "Se reemplazó por <code>crypto.getRandomValues()</code>, criptográficamente seguro, en la función <code>nuevaClavePedido</code> de <code>ofertas-portal.js</code>; se agregaron 9 pruebas para el código nuevo"],
    ], numericas=(1,)) + "<p>Resultado: el análisis final del 29/11/2026 no reporta ninguna observación abierta.</p>",
    "unidad": "archivo",
    "cobertura_intro": "Cobertura total (líneas y condiciones) de cada script. Todas las líneas están cubiertas; el porcentaje restante "
                       "corresponde a condiciones alternativas poco frecuentes (por ejemplo, valores ausentes en respuestas del servidor). "
                       "Las páginas HTML y las hojas de estilo no tienen código ejecutable.",
    "cobertura_cab": ["Script", "Líneas de código", "Cobertura", ""],
    "cobertura": [fila_cov(f"<code>{n}</code>", l, c, 0, 0) for n, l, c in [
        ("app/compras.js", 454, "98.2"), ("app/empresa.js", 395, "98.0"), ("app/trabajador.js", 392, "98.4"),
        ("app/ofertas-portal.js", 357, "96.7"), ("app/administrador.js", 182, "99.0"), ("app/qr.js", 182, "96.8"),
        ("app/panel.js", 162, "100.0"), ("app/accesos.js", 159, "99.6"), ("app/comun.js", 148, "99.6"),
        ("app/perfil.js", 126, "98.8"), ("app/portal.js", 125, "98.9"), ("app/resenas-portal.js", 100, "97.9"),
        ("app/portal-main.js", 55, "96.5"), ("js/acceso.js", 42, "100.0"), ("app/notificaciones.js", 37, "96.7"),
        ("app/consumidor.js", 5, "100.0"), ("app/catalogo.js", 2, "100.0")]] + [
        ["<b>Total del frontend</b>", "<b>2 923</b>", "<b>98,3 %</b>", barra("98.3")]],
    "conclusiones": [
        "El frontend cumple el umbral de calidad de SonarQube con calificación <b>A</b> en seguridad, fiabilidad y mantenibilidad, sin observaciones ni hotspots pendientes.",
        "Las 68 observaciones del análisis inicial se corrigieron, incluidas las 8 de seguridad, y se detectó y corrigió a tiempo un nuevo riesgo (generador de números predecible) introducido en el último ajuste de la interfaz.",
        "La cobertura pasó de 0 % a <b>98,3 %</b>, con el 100 % de las líneas de JavaScript recorridas por 318 pruebas que simulan el uso real de cada pantalla.",
        "No hay código duplicado, y la documentación del código se genera automáticamente con JSDoc.",
    ],
    "requisitos": "Node.js 22 o superior",
    "comandos": "cd frontend\nnpm install          # solo la primera vez\nnpm run test:cobertura\ndocker run --rm -e SONAR_TOKEN=$env:SONAR_TOKEN -e SONAR_HOST_URL=http://host.docker.internal:9000 `\n  -v \"${PWD}:/usr/src\" sonarsource/sonar-scanner-cli",
}

if __name__ == "__main__":
    for nombre, datos in (("backend", BACKEND), ("frontend", FRONTEND)):
        destino = CARPETA / f"InformePruebaEstaticaCodigo-{nombre}.html"
        destino.write_text(documento(datos), encoding="utf-8")
        print(destino)
    sys.exit(0)
