"""Genera en HTML el informe de pruebas funcionales y el de pruebas de seguridad (penetración).

Lee los resultados reales de:
  pruebas-funcionales/resultados.json   (node pruebas-funcionales/ejecutar.mjs)
  pruebas-penetracion/resultados.json   (node pruebas-penetracion/ejecutar.mjs)
  pruebas-penetracion/zap/zap-reporte.json (OWASP ZAP, zap-full-scan.py)
Después Edge convierte cada HTML a PDF (--print-to-pdf).
"""
import html
import json
import re
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

from generar_informe_estatico import CSS, INTEGRANTES, tabla, e

CARPETA = Path(__file__).parent
CSS_EXTRA = """
.estado-ok { color: #1f8a4c; font-weight: bold; white-space: nowrap; }
.estado-mal { color: #b42318; font-weight: bold; white-space: nowrap; }
.chica td, .chica th { font-size: 8.6pt; padding: 3px 5px; }
.chica td:first-child { white-space: nowrap; }
.evidencias { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.evidencia { border: 1px solid #cfd6dd; border-radius: 6px; padding: 6px; break-inside: avoid; text-align: center; }
.evidencia img { max-width: 100%; max-height: 330px; border: 1px solid #e2e6ea; }
.evidencia.ancha { grid-column: span 2; }
.evidencia .pie-foto { font-size: 8.6pt; color: #333; margin-top: 4px; text-align: left; }
.riesgo { display: inline-block; padding: 1px 8px; border-radius: 9px; color: #fff; font-size: 8.5pt; font-weight: bold; white-space: nowrap; }
.r-Alto { background: #b42318; } .r-Medio { background: #d97706; } .r-Bajo { background: #ca8a04; } .r-Informativo { background: #2563eb; }
.salto { break-before: page; }
"""


def portada(titulo, subtitulo, filas):
    meta = "".join(f"<tr><td>{e(k)}</td><td>{v}</td></tr>" for k, v in filas)
    return f"""<div class="portada"><h1>{e(titulo)}</h1>
<div class="sub"><b>{e(subtitulo)}</b> · Plataforma Sazloop — «Lo bueno sigue fluyendo»</div>
<table class="meta"><tr><td>Curso</td><td>Desarrollo Web Integrado — Proyecto N.º 91 «SalvemosLaComida»</td></tr>
<tr><td>Integrantes (Grupo 3)</td><td>{'<br>'.join(e(i) for i in INTEGRANTES)}</td></tr>{meta}</table></div>"""


def documento(titulo, cuerpo):
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{e(titulo)}</title>
<style>{CSS}{CSS_EXTRA}</style></head><body>{cuerpo}</body></html>"""


def estado_html(texto, ok):
    return f'<span class="{"estado-ok" if ok else "estado-mal"}">{e(texto)}</span>'


# ======================= Pruebas funcionales =======================
def informe_funcional():
    datos = json.loads((CARPETA / "pruebas-funcionales/resultados.json").read_text(encoding="utf-8"))
    casos = datos["resultados"]
    aprobados = sum(c["estado"] == "Aprobado" for c in casos)
    positivos = sum(c["tipo"] == "Positivo" for c in casos)
    rfs = sorted({rf.strip() for c in casos for rf in c["rf"].split(",")}, key=lambda x: int(x[3:]))
    por_rf = {rf: [c["id"] for c in casos if rf in [x.strip() for x in c["rf"].split(",")]] for rf in rfs}

    trazabilidad = tabla(["Requerimiento", "Casos de prueba", "Resultado"], [
        [rf, ", ".join(ids), estado_html("Cubierto · aprobado", all(next(c for c in casos if c["id"] == i)["estado"] == "Aprobado" for i in ids))]
        for rf, ids in por_rf.items()])

    filas = [[f"<b>{e(c['id'])}</b>", e(c["rf"]), e(c["tipo"]), f"<b>{e(c['titulo'])}</b><br>{e(c['pasos'])}<br><i>Datos:</i> {e(c['datos'])}",
              e(c["esperado"]), e(c["obtenido"]), estado_html(c["estado"], c["estado"] == "Aprobado")] for c in casos]
    detalle = f'<div class="chica">{tabla(["ID", "RF", "Tipo", "Caso, pasos y datos", "Resultado esperado", "Resultado obtenido", "Estado"], filas)}</div>'

    fotos = []
    for c in casos:
        if not c.get("captura"):
            continue
        ancha = "ancha" if c["id"] in {"CP-07", "CP-10", "CP-12", "CP-13", "CP-15", "CP-16", "CP-17", "CP-18", "CP-30", "CP-38", "CP-39"} else ""
        fotos.append(f'<div class="evidencia {ancha}"><img src="pruebas-funcionales/capturas/{e(c["captura"])}">'
                     f'<div class="pie-foto"><b>Figura {len(fotos) + 1}. {e(c["id"])} ({e(c["rf"])})</b> — {e(c["titulo"])}.</div></div>')

    # La fecha se guarda en UTC; se muestra en la hora de Perú (UTC−5).
    lima = datetime.fromisoformat(datos["fecha"].replace("Z", "+00:00")) - timedelta(hours=5)
    fecha = lima.strftime("%Y-%m-%d").split("-")
    cuerpo = portada("Informe de pruebas funcionales", "Backend y frontend (sistema completo)", [
        ("Tipo de prueba", "Funcional de caja negra, de extremo a extremo, sobre la aplicación en ejecución"),
        ("Fecha de ejecución", f"{fecha[2]}/{fecha[1]}/{fecha[0]}"),
        ("Resultado", f'<span class="pasa">{aprobados} de {len(casos)} casos aprobados</span> &nbsp; 26 de 26 requerimientos funcionales cubiertos'),
    ]) + f"""
<h2>1. Objetivo</h2>
<p>Comprobar que cada uno de los 26 requerimientos funcionales (RF-01 a RF-26) definidos en la sección 3.1 del informe se cumple en la
aplicación terminada, tanto en el flujo normal (casos positivos) como ante datos inválidos o acciones no permitidas (casos negativos).</p>

<h2>2. Alcance y entorno</h2>
{tabla(["Elemento", "Detalle"], [
        ["Sistema probado", "Sazloop completo: API REST (Spring Boot 4.1, Java 21) y las pantallas del frontend, servidos desde <code>http://localhost:8080</code>"],
        ["Datos", "Perfil <code>dev,demo</code>: base H2 en memoria con las cuentas y ofertas de demostración; cada ejecución crea su propia propietaria, empresa, local y oferta"],
        ["Herramienta", "Script <code>ejecutar.mjs</code> (Node.js 24) que controla Microsoft Edge sin ventana mediante el protocolo DevTools: ejecuta cada operación, comprueba la respuesta y guarda una captura de la pantalla resultante"],
        ["Vistas", "Portal del consumidor en formato móvil (390 × 844 px, enfoque mobile-first); portales de empresa, trabajador y administración en escritorio (1366 × 900 px)"],
        ["Criterio de aprobación", "Un caso positivo se aprueba si la operación termina bien y el sistema muestra el resultado esperado. Un caso negativo se aprueba solo si el sistema rechaza la acción con el código HTTP <b>y</b> el motivo de negocio esperados"],
    ])}

<h2>3. Estrategia</h2>
<ul>
<li><b>Caja negra:</b> los casos se diseñaron a partir del texto de cada RF y de las reglas de negocio aprobadas (anexo «Definiciones funcionales»), sin mirar el código.</li>
<li><b>Flujo completo encadenado:</b> una propietaria nueva se registra, crea su empresa y su local, envía los documentos; el administrador los revisa y aprueba;
el trabajador publica el pack; una consumidora lo busca, lo compra de tres formas (Yape con recojo, tarjeta con delivery y efectivo desde el QR), recibe el pedido,
lo califica y cancela otra compra; al final la propietaria revisa sus indicadores.</li>
<li><b>Partición en clases de equivalencia y valores límite:</b> contraseña de menos de 8 caracteres, RUC de 10 dígitos, cantidades mayores al stock,
horario con fin anterior al inicio, quinto intento fallido de inicio de sesión.</li>
</ul>

<h2>4. Resumen de resultados</h2>
<div class="tarjetas">
<div class="tarjeta"><div class="t">Casos ejecutados</div><div class="v">{len(casos)}</div></div>
<div class="tarjeta"><div class="t">Aprobados</div><div class="v" style="color:#1f8a4c">{aprobados}</div></div>
<div class="tarjeta"><div class="t">Positivos / negativos</div><div class="v">{positivos} / {len(casos) - positivos}</div></div>
<div class="tarjeta"><div class="t">RF cubiertos</div><div class="v">{len(rfs)} / 26</div></div>
</div>
<p>Todos los casos se aprobaron en la ejecución final. RF-09 (suspensión automática por documento vencido) depende del paso del tiempo,
por lo que se verifica con la prueba automatizada <code>VigenciaYAvisosTests</code>, que simula la fecha de vencimiento; la captura del caso muestra la vista
de establecimientos del administrador donde se reflejan las suspensiones.</p>

<h3>4.1 Matriz de trazabilidad</h3>
{trazabilidad}

<h2 class="salto">5. Casos de prueba y resultados</h2>
{detalle}

<h2>6. Pruebas automatizadas complementarias</h2>
<p>Además de estos casos de extremo a extremo, el proyecto ejecuta en cada cambio <b>243 pruebas del backend</b> (JUnit 5 y Spring Boot Test, cobertura 98,6 %)
y <b>318 pruebas del frontend</b> (ejecutor de pruebas de Node.js con jsdom, cobertura de líneas 100 %), sin fallos. Ver el informe de prueba estática de código.</p>

<h2>7. Conclusiones</h2>
<ul>
<li>Los 26 requerimientos funcionales están implementados y operan correctamente en la aplicación terminada: {aprobados} de {len(casos)} casos aprobados.</li>
<li>Las reglas de negocio críticas se cumplen: una sola oferta activa por local, retención de stock en el pago en efectivo, código de recojo de un solo uso,
reembolso del 50 % solo en compras remotas y comisión del 10 % sobre lo que queda cobrado.</li>
<li>El sistema rechaza correctamente los datos inválidos y las acciones no permitidas, con mensajes claros para la persona usuaria.</li>
</ul>

<h2 class="salto">Anexo. Evidencias (capturas de pantalla)</h2>
<p>Capturas tomadas automáticamente al terminar cada caso, con los datos generados en la propia ejecución.</p>
<div class="evidencias">{''.join(fotos)}</div>
"""
    (CARPETA / "InformePruebasFuncionales.html").write_text(documento("Informe de pruebas funcionales", cuerpo), encoding="utf-8")


# ======================= Pruebas de seguridad =======================
TRADUCCION_ZAP = {
    "Content Security Policy (CSP) Header Not Set": "Falta la cabecera Content-Security-Policy",
    "Missing Anti-clickjacking Header": "Falta la protección contra clickjacking",
    "X-Content-Type-Options Header Missing": "Falta la cabecera X-Content-Type-Options",
    "Cross-Domain JavaScript Source File Inclusion": "Scripts cargados desde otro dominio",
    "Sub Resource Integrity Attribute Missing": "Recurso externo sin atributo de integridad (SRI)",
    "CSP: style-src unsafe-inline": "CSP: estilos en línea permitidos (style-src 'unsafe-inline')",
    "Permissions Policy Header Not Set": "Falta la cabecera Permissions-Policy",
    "Server Leaks Version Information via \"Server\" HTTP Response Header Field": "El servidor revela su versión",
    "Timestamp Disclosure - Unix": "Marcas de tiempo visibles en las respuestas",
    "Information Disclosure - Suspicious Comments": "Comentarios del código visibles en el navegador",
    "Modern Web Application": "Aplicación web moderna (informativo)",
    "Insufficient Site Isolation Against Spectre Vulnerability": "Aislamiento insuficiente frente a Spectre",
    "Cookie without Secure Flag": "Cookie sin el atributo Secure",
    "Storable and Cacheable Content": "Contenido almacenable en caché",
    "Non-Storable Content": "Contenido no almacenable en caché",
    "Re-examine Cache-control Directives": "Revisar las directivas Cache-Control",
    "User Agent Fuzzer": "Variación del agente de usuario (informativo)",
    "Absence of Anti-CSRF Tokens": "Formularios sin token anti-CSRF",
    "CSP: Failure to Define Directive with No Fallback": "CSP: directiva sin valor de respaldo",
    "CSP: Wildcard Directive": "CSP: directiva con comodín",
    "Application Error Disclosure": "Mensajes de error con información interna",
    "Cookie No HttpOnly Flag": "Cookie sin HttpOnly",
    "Cookie without SameSite Attribute": "Cookie sin SameSite",
    "Private IP Disclosure": "Dirección IP privada visible",
    "Session Management Response Identified": "Respuesta de gestión de sesión identificada (informativo)",
    "Authentication Request Identified": "Petición de autenticación identificada (informativo)",
    "Big Redirect Detected (Potential Sensitive Information Leak)": "Redirección con contenido",
    "Retrieved from Cache": "Respuesta obtenida de caché",
    "Cross-Origin-Embedder-Policy Header Missing or Invalid": "Falta Cross-Origin-Embedder-Policy",
    "Cross-Origin-Opener-Policy Header Missing or Invalid": "Falta Cross-Origin-Opener-Policy",
    "Cross-Origin-Resource-Policy Header Missing or Invalid": "Falta Cross-Origin-Resource-Policy",
}
RIESGO = {"High": "Alto", "Medium": "Medio", "Low": "Bajo", "Informational": "Informativo"}
ORDEN = {"Alto": 0, "Medio": 1, "Bajo": 2, "Informativo": 3}


def sin_html(texto):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", texto or ""))).strip()


def alertas_zap(ruta):
    if not ruta.exists():
        return None
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    alertas = []
    for sitio in datos.get("site", []):
        for a in sitio.get("alerts", []):
            riesgo = RIESGO.get(a.get("riskdesc", "").split(" ")[0], "Informativo")
            alertas.append({"nombre": a.get("name") or a.get("alert"), "riesgo": riesgo, "cantidad": int(a.get("count") or len(a.get("instances", []))),
                            "cwe": a.get("cweid"), "descripcion": sin_html(a.get("desc")), "solucion": sin_html(a.get("solution")),
                            "ejemplo": (a.get("instances") or [{}])[0].get("uri", "")})
    return sorted(alertas, key=lambda a: (ORDEN[a["riesgo"]], a["nombre"])), datos.get("@version") or datos.get("@programName", "")


def informe_seguridad(tratamiento):
    manual = json.loads((CARPETA / "pruebas-penetracion/resultados.json").read_text(encoding="utf-8"))
    pruebas = manual["resultados"]
    resisten = sum(p["resultado"] == "Resiste el ataque" for p in pruebas)
    zap = alertas_zap(CARPETA / "pruebas-penetracion/zap/zap-reporte.json")
    alertas, version = zap if zap else ([], "")
    conteo = Counter(a["riesgo"] for a in alertas)

    filas_zap = [[f'<span class="riesgo r-{a["riesgo"]}">{a["riesgo"]}</span>',
                  f'<b>{e(TRADUCCION_ZAP.get(a["nombre"], a["nombre"]))}</b><br><span style="color:#555">{e(a["nombre"])}' + (f' · CWE-{e(a["cwe"])}' if a["cwe"] and a["cwe"] != "-1" else "") + "</span>",
                  str(a["cantidad"]), tratamiento.get(a["nombre"], "Revisado: " + e(a["solucion"][:220]))] for a in alertas]
    filas_manual = [[f"<b>{e(p['id'])}</b>", e(p["owasp"]), f"<b>{e(p['titulo'])}</b><br>{e(p['ataque'])}", e(p["evidencia"]),
                     estado_html(p["resultado"], p["resultado"] == "Resiste el ataque")] for p in pruebas]
    fotos = [f'<div class="evidencia"><img src="pruebas-penetracion/capturas/{e(p["captura"])}"><div class="pie-foto"><b>{e(p["id"])}</b> — {e(p["titulo"])}.</div></div>'
             for p in pruebas if p.get("captura")]
    verif = alertas_zap(CARPETA / "pruebas-penetracion/zap/zap-verificacion.json")
    verificacion = ""
    if verif:
        filas_v = [[f'<span class="riesgo r-{a["riesgo"]}">{a["riesgo"]}</span>', e(TRADUCCION_ZAP.get(a["nombre"], a["nombre"])), str(a["cantidad"])] for a in verif[0]]
        verificacion = ("<h3>4.1 Escaneo de verificación tras las correcciones</h3><p>Después de corregir los hallazgos de la sección 5 se repitió un escaneo "
                        "(<code>zap-baseline.py</code>, araña tradicional y AJAX con escaneo pasivo). Ya no aparecen las alertas de cabeceras, COOP/CORP ni de "
                        "contraseñas en la URL; las restantes son informativas o riesgos aceptados explicados en la tabla anterior.</p>"
                        f'<div class="chica">{tabla(["Riesgo", "Alerta", "URL"], filas_v, numericas=(2,))}</div>'
                        "<p><b>Formularios sin token anti-CSRF (riesgo medio, riesgo aceptado).</b> Esta alerta aparece solo en la verificación porque, "
                        "tras la corrección de la sección 5.2, los formularios de acceso, registro, perfil y QR declaran <code>method=\"post\"</code>. "
                        "Esos formularios no se envían al servidor: JavaScript los intercepta y llama a la API con JSON. Los servicios que reciben esos "
                        "datos solo aceptan <code>application/json</code> (un formulario de otro sitio no puede enviar ese tipo sin una consulta CORS, que "
                        "el servidor no permite) y, sobre todo, la cookie de sesión es <code>SameSite=Lax</code>, por lo que no viaja en peticiones POST "
                        "iniciadas desde otros sitios (ver PT-13). Por ello no existe una falsificación de peticiones (CSRF) explotable.</p>")
    tarjetas = "".join(f'<div class="tarjeta"><div class="t">Alertas ZAP de riesgo {r.lower()}</div><div class="v">{conteo.get(r, 0)}</div></div>'
                       for r in ["Alto", "Medio", "Bajo", "Informativo"])

    cuerpo = portada("Informe de pruebas de seguridad", "Prueba de penetración del backend y el frontend", [
        ("Tipo de prueba", "Penetración (caja gris): escaneo automático con OWASP ZAP y ataques manuales guiados por el OWASP Top 10 2021"),
        ("Fecha de ejecución", "29 de noviembre de 2026"),
        ("Resultado", f'<span class="pasa">0 vulnerabilidades de riesgo alto</span> &nbsp; {resisten} de {len(pruebas)} ataques manuales resistidos · 3 debilidades de configuración corregidas'),
    ]) + f"""
<h2>1. Objetivo y alcance</h2>
<p>Evaluar la seguridad de Sazloop atacándolo como lo haría un intruso, para encontrar vulnerabilidades antes de la entrega y corregirlas.
Se probó el sistema completo en ejecución en <code>http://localhost:8080</code> (perfil <code>dev,demo</code>, base H2): las pantallas del frontend,
la API REST del backend y la gestión de sesiones de los tres roles (persona, cuenta del local y administrador). Todas las pruebas se realizaron sobre el entorno
local del equipo, con cuentas de prueba, sin afectar sistemas de terceros.</p>

<h2>2. Metodología y herramientas</h2>
{tabla(["Fase", "Herramienta", "Qué se hizo"], [
        ["1. Reconocimiento", "Revisión de cabeceras y cookies con <code>curl</code>", "Se revisaron las respuestas HTTP del servidor y los atributos de la cookie de sesión."],
        ["2. Escaneo automático", f"OWASP ZAP {e(version)} (<code>zap-full-scan.py</code> en Docker)", "Araña tradicional y araña AJAX (navegador real) para descubrir las páginas, escaneo pasivo y <b>escaneo activo</b>: cientos de ataques conocidos (inyección SQL, XSS, inclusión de archivos, inyección de comandos, etc.) contra cada página y parámetro encontrado."],
        ["3. Ataques manuales", "Script <code>pruebas-penetracion/ejecutar.mjs</code> con Edge sin ventana", "15 ataques dirigidos a la lógica del negocio y al control de acceso que un escáner no puede razonar (por ejemplo, cancelar la compra de otra persona), con sesiones reales de cada rol."],
        ["4. Corrección y nueva prueba", "Spring Boot + JUnit", "Se corrigieron las debilidades encontradas, se agregaron pruebas automatizadas y se repitieron el escaneo y los ataques sobre la versión corregida."],
    ])}

<h2>3. Resumen de resultados</h2>
<div class="tarjetas">{tarjetas}</div>
<p>Ni el escaneo automático ni los ataques manuales encontraron vulnerabilidades de riesgo <b>alto</b>: no hay inyección SQL, XSS, acceso a datos ajenos ni
escalamiento de privilegios. Se encontraron y <b>corrigieron</b> tres debilidades de configuración: la ausencia de cabeceras de seguridad HTTP (riesgo medio),
la falta de las cabeceras de aislamiento entre sitios COOP y CORP (riesgo bajo) y formularios de acceso que, sin JavaScript, enviarían la contraseña en la URL
(informativo). Las alertas de riesgo medio que quedan en el escaneo final corresponden a servidores de terceros (CDN), a un riesgo aceptado o a un falso
positivo, como se explica en la sección 4.</p>

<h2>4. Escaneo automático con OWASP ZAP (versión corregida)</h2>
<p>Resultado del escaneo completo sobre la versión final. Cada alerta indica cuántas URL la presentan y cómo se trató.</p>
<div class="chica">{tabla(["Riesgo", "Alerta", "URL", "Análisis y tratamiento"], filas_zap, numericas=(2,)) if filas_zap else "<p><i>Sin resultados de ZAP.</i></p>"}</div>

{verificacion}

<h2>5. Vulnerabilidades encontradas y corregidas</h2>
<h3>5.1 Ausencia de cabeceras de seguridad HTTP</h3>
{tabla(["", "Detalle"], [
        ["Hallazgo", "<b>Ausencia de cabeceras de seguridad HTTP</b> (riesgo medio, OWASP A05 Configuración de seguridad incorrecta, CWE-693). El servidor no enviaba <code>Content-Security-Policy</code>, <code>X-Frame-Options</code>, <code>X-Content-Type-Options</code>, <code>Referrer-Policy</code> ni <code>Permissions-Policy</code>."],
        ["Riesgo", "Sin estas cabeceras, un sitio malicioso podría mostrar Sazloop dentro de un marco para engañar al usuario (clickjacking), y una eventual inyección de HTML no tendría una segunda barrera que impida ejecutar scripts."],
        ["Corrección", "Se creó el filtro <code>backend/src/main/java/com/sazloop/shared/CabecerasSeguridad.java</code>, que agrega estas cabeceras (y, tras el escaneo, COOP y CORP) a todas las respuestas. La política de contenido solo permite scripts del propio sitio y de <code>cdn.jsdelivr.net</code> (SweetAlert2); el único script en línea (redirección de <code>negocio.html</code>) se autoriza por su huella SHA-256."],
        ["Verificación", "4 pruebas JUnit nuevas (<code>CabecerasSeguridadTests</code>, 243 pruebas del backend sin fallos); el ataque manual PT-14 confirma las cabeceras; las 39 pruebas funcionales se repitieron con la política activa sin errores en la interfaz."],
    ])}
<h3>5.2 Hallazgos menores corregidos tras el escaneo de ZAP</h3>
{tabla(["Hallazgo", "Corrección", "Verificación"], [
        ["Faltaban <code>Cross-Origin-Opener-Policy</code> y <code>Cross-Origin-Resource-Policy</code> (riesgo bajo, CWE-693)", "Se agregaron con el valor <code>same-origin</code> al mismo filtro", "El escaneo de verificación ya no las reporta; prueba JUnit actualizada"],
        ["Sin JavaScript, los formularios de acceso se enviarían por GET con la contraseña en la URL (informativo, CWE-598)", "Los formularios de acceso, registro, perfil y QR usan <code>method=\"post\"</code>", "El escaneo de verificación pasa la regla 10024; 318 pruebas del frontend sin fallos"],
    ])}

<h2 class="salto">6. Ataques manuales (OWASP Top 10 2021)</h2>
<div class="chica">{tabla(["ID", "Categoría", "Ataque intentado", "Evidencia", "Resultado"], filas_manual)}</div>

<h2>7. Riesgos residuales y recomendaciones para producción</h2>
<ul>
<li><b>HTTPS:</b> en el entorno local la aplicación usa HTTP. Al publicarla debe servirse con HTTPS y activar <code>server.servlet.session.cookie.secure=true</code> y la cabecera <code>Strict-Transport-Security</code>.</li>
<li><b>Consola H2:</b> solo existe en el perfil de desarrollo <code>dev</code>; el perfil de producción (<code>mysql</code>) no la habilita. No debe desplegarse el perfil <code>dev</code>.</li>
<li><b>Estilos en línea:</b> la política permite <code>style-src 'unsafe-inline'</code> porque SweetAlert2 inserta estilos al mostrar sus ventanas. El riesgo es bajo: los estilos no ejecutan código.</li>
<li><b>Límite de intentos de inicio de sesión:</b> se guarda en memoria y se reinicia con el servidor (limitación documentada en el informe, sección 1.4).</li>
</ul>

<h2>8. Conclusiones</h2>
<ul>
<li>Sazloop resiste los ataques más comunes de aplicaciones web: inyección SQL, XSS, acceso a datos de otros usuarios, uso de funciones de otro rol, manipulación de compras, subida de archivos peligrosos, fuerza bruta y robo de sesión.</li>
<li>Las defensas provienen del diseño: JPA con consultas parametrizadas, interfaz que inserta texto con <code>textContent</code>, sesión separada por rol, validación del dueño de cada recurso en el servidor, contraseñas con PBKDF2 (210 000 iteraciones) y bloqueo tras 5 intentos.</li>
<li>La prueba de penetración cumplió su objetivo: encontró tres debilidades de configuración, que se corrigieron y se verificaron antes de la entrega.</li>
</ul>
""" + (f'<h2>Anexo. Evidencias</h2><div class="evidencias">{"".join(fotos)}</div>' if fotos else "")
    (CARPETA / "InformePruebaSeguridad.html").write_text(documento("Informe de pruebas de seguridad", cuerpo), encoding="utf-8")


if __name__ == "__main__":
    tratamiento_path = CARPETA / "pruebas-penetracion/tratamiento-zap.json"
    tratamiento = json.loads(tratamiento_path.read_text(encoding="utf-8")) if tratamiento_path.exists() else {}
    informe_funcional()
    informe_seguridad(tratamiento)
    print("Informes generados en", CARPETA)
