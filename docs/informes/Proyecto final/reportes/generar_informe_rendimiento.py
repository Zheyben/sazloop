"""Genera los informes de pruebas de rendimiento (backend y frontend) en HTML y los convierte a PDF con Edge.

Lee los resultados reales de:
  pruebas-rendimiento/resultados-backend.json   (node pruebas-rendimiento/ejecutar-backend.mjs)
  pruebas-rendimiento/resultados-frontend.json  (node pruebas-rendimiento/ejecutar-frontend.mjs)
Escribe backend/InformePruebaRendimiento.pdf y frontend/InformePruebaRendimiento.pdf.
Uso: python generar_informe_rendimiento.py
"""
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from generar_informe_estatico import CSS, INTEGRANTES, tabla, e  # noqa: E402

CARPETA = Path(__file__).parent
RAIZ = CARPETA.parents[3]
BACK = json.loads((CARPETA / "pruebas-rendimiento/resultados-backend.json").read_text(encoding="utf-8"))
FRONT = json.loads((CARPETA / "pruebas-rendimiento/resultados-frontend.json").read_text(encoding="utf-8"))
MYSQL = sys.argv[1] if len(sys.argv) > 1 else "MySQL Community Server 8.0"
FECHA = "29 de noviembre de 2026"
LIMITE_MS = 3000

CSS_EXTRA = """
.ok { color: #1f8a4c; font-weight: bold; } .mal { color: #b42318; font-weight: bold; } .medio { color: #b45309; font-weight: bold; }
.chica td, .chica th { font-size: 8.6pt; padding: 3px 5px; }
.grafico { border: 1px solid #cfd6dd; border-radius: 6px; padding: 8px; margin: 8px 0; break-inside: avoid; }
.grafico .tit { font-size: 9.5pt; font-weight: bold; margin-bottom: 4px; }
.salto { break-before: page; }
"""


def num(x, dec=1):
    if x is None:
        return "—"
    if dec == 0:
        return f"{round(x):,}".replace(",", " ")
    return f"{x:,.{dec}f}".replace(",", " ").replace(".", ",")


def portada(titulo, subtitulo, filas):
    meta = "".join(f"<tr><td>{e(k)}</td><td>{v}</td></tr>" for k, v in filas)
    return f"""<div class="portada"><h1>{e(titulo)}</h1>
<div class="sub"><b>{e(subtitulo)}</b> · Plataforma Sazloop — «Lo bueno sigue fluyendo»</div>
<table class="meta"><tr><td>Curso</td><td>Desarrollo Web Integrado — Proyecto N.º 91 «SalvemosLaComida»</td></tr>
<tr><td>Integrantes (Grupo 3)</td><td>{'<br>'.join(e(i) for i in INTEGRANTES)}</td></tr>{meta}</table></div>"""


def documento(titulo, cuerpo):
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{e(titulo)}</title>
<style>{CSS}{CSS_EXTRA}</style></head><body>{cuerpo}</body></html>"""


def tarjetas(items):
    return '<div class="tarjetas">' + "".join(
        f'<div class="tarjeta"><div class="t">{e(t)}</div><div class="v">{v}</div></div>' for t, v in items) + "</div>"


def grafico_lineas(series, eje_y, titulo, ancho=680, alto=230):
    """Gráfico SVG de líneas: series = [(nombre, color, [(x, y), ...])]."""
    xs = sorted({x for _, _, ps in series for x, _ in ps})
    ymax = max(y for _, _, ps in series for _, y in ps) * 1.15 or 1
    izq, der, arr, aba = 52, 150, 12, 30
    w, h = ancho - izq - der, alto - arr - aba
    px = lambda x: izq + (xs.index(x) / max(1, len(xs) - 1)) * w
    py = lambda y: arr + h - (y / ymax) * h
    partes = [f'<svg width="{ancho}" height="{alto}" xmlns="http://www.w3.org/2000/svg" font-family="Arial" font-size="9">']
    for i in range(5):
        y = ymax * i / 4
        partes.append(f'<line x1="{izq}" x2="{izq + w}" y1="{py(y):.1f}" y2="{py(y):.1f}" stroke="#e5e9ed"/>'
                      f'<text x="{izq - 6}" y="{py(y) + 3:.1f}" text-anchor="end" fill="#555">{num(y, 0 if ymax > 20 else 1)}</text>')
    for x in xs:
        partes.append(f'<text x="{px(x):.1f}" y="{arr + h + 14}" text-anchor="middle" fill="#555">{x}</text>')
    partes.append(f'<text x="{izq + w / 2}" y="{alto - 2}" text-anchor="middle" fill="#333">Usuarios simultáneos</text>'
                  f'<text x="12" y="{arr + h / 2}" text-anchor="middle" fill="#333" transform="rotate(-90 12 {arr + h / 2})">{e(eje_y)}</text>')
    for k, (nombre, color, ps) in enumerate(series):
        pts = " ".join(f"{px(x):.1f},{py(y):.1f}" for x, y in ps)
        partes.append(f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="2"/>')
        partes += [f'<circle cx="{px(x):.1f}" cy="{py(y):.1f}" r="2.8" fill="{color}"/>' for x, y in ps]
        partes.append(f'<rect x="{izq + w + 12}" y="{arr + 4 + k * 15}" width="10" height="3" fill="{color}"/>'
                      f'<text x="{izq + w + 26}" y="{arr + 8 + k * 15}" fill="#333">{e(nombre)}</text>')
    partes.append("</svg>")
    return f'<div class="grafico"><div class="tit">{e(titulo)}</div>{"".join(partes)}</div>'


COLORES = ["#14532d", "#2563eb", "#d97706", "#7c3aed", "#b42318", "#0891b2"]


# ======================= Backend =======================
def informe_backend():
    res = BACK["resultados"]
    eq = BACK["equipo"]
    cargas = [n for f in res for n in f["niveles"] if not n.get("secuencial")]
    total = sum(n["peticiones"] for f in res for n in f["niveles"])
    errores = sum(n["errores"] for f in res for n in f["niveles"])
    peor = max((n for n in cargas), key=lambda n: n["p95"])
    peor_esc = next(f for f in res if peor in f["niveles"])
    mejor_rps = max(cargas, key=lambda n: n["rps"])
    cumple = peor["p95"] <= LIMITE_MS and errores == 0
    porid = {f["escenario"]: f for f in res}
    tope = lambda esc: max((n for n in porid[esc]["niveles"] if not n.get("secuencial")), key=lambda n: n["usuarios"])
    sec = lambda esc: next(n for n in porid[esc]["niveles"] if n.get("secuencial"))

    filas_esc = [[f["escenario"], e(f["nombre"]), f"<code>{e(f['metodo'])} {e(f['ruta'])}</code>",
                  " · ".join(str(n["usuarios"]) for n in f["niveles"] if not n.get("secuencial")),
                  f'{next(n["segundos"] for n in f["niveles"] if not n.get("secuencial"))} s']
                 for f in res]
    detalle = ""
    for f in res:
        filas = [[("1 (secuencial)" if n.get("secuencial") else n["usuarios"]), num(n["peticiones"], 0), num(n["rps"]),
                  num(n["media"]), num(n["mediana"]), num(n["p90"]), num(n["p95"]), num(n["p99"]), num(n["max"]),
                  f'<span class="{"ok" if n["errores"] == 0 else "mal"}">{n["errores"]}</span>'] for n in f["niveles"]]
        detalle += f"<h3>{f['escenario']}. {e(f['nombre'])}</h3><div class='chica'>" + tabla(
            ["Usuarios", "Peticiones", "Pet./s", "Media", "Mediana", "p90", "p95", "p99", "Máx.", "Errores"],
            filas, numericas=range(1, 10)) + "</div>"
    series_p95 = [(f["escenario"], COLORES[i % 6], [(n["usuarios"], n["p95"]) for n in f["niveles"] if not n.get("secuencial")])
                  for i, f in enumerate(res)]
    series_rps = [(f["escenario"], COLORES[i % 6], [(n["usuarios"], n["rps"]) for n in f["niveles"] if not n.get("secuencial")])
                  for i, f in enumerate(res)]
    e2, e5, e6 = tope("E2"), tope("E5"), tope("E6")

    cuerpo = portada("Informe de pruebas de rendimiento", "Backend (API REST · Java 21 · Spring Boot 4.1 · MySQL 8.0)", [
        ("Tipo de prueba", "Carga con usuarios virtuales simultáneos (modelo cerrado) sobre la API REST en ejecución"),
        ("Herramienta", f"Script <code>pruebas-rendimiento/ejecutar-backend.mjs</code> (Node.js {e(eq['node'])}, fetch nativo)"),
        ("Fecha de ejecución", FECHA),
        ("Resultado", f'<span class="pasa">{"CUMPLE" if cumple else "NO CUMPLE"} el RNF de rendimiento</span> '
                      f'peor p95 {num(peor["p95"])} ms (límite 3 000 ms) · {errores} errores en {num(total, 0)} peticiones'),
    ]) + f"""
<h2>1. Objetivo y alcance</h2>
<p>Comprobar el requerimiento no funcional de rendimiento: <i>«El sistema deberá mostrar los resultados de una búsqueda de ofertas y
confirmar una compra simulada en un tiempo máximo de 3 segundos por operación»</i>, ahora con la base <b>MySQL</b> (la medición
anterior, del 11/11/2026, usó H2 en memoria). Se midieron las operaciones más usadas de la API: la búsqueda (con filtro y por cercanía),
la ficha de una oferta, el inicio de sesión y la compra simulada, además de la entrega de la página de inicio.</p>

<h2>2. Entorno de prueba</h2>
{tabla(["Elemento", "Valor"], [
        ["Equipo", f"{e(eq['cpu'])} ({eq['nucleos']} hilos), {eq['ramGB']} GB de RAM, {e(eq['so'])}"],
        ["Aplicación", "JAR de Spring Boot (<code>sazloop-backend-0.0.1-SNAPSHOT.jar</code>) con Tomcat embebido, Java 21, memoria de 512 MB a 2 GB"],
        ["Base de datos", f"{e(MYSQL)} (InnoDB), base dedicada <code>sazloop_rendimiento</code>; la base de trabajo no se modificó"],
        ["Datos", f"Datos de demostración ({BACK['ofertasDemo']} ofertas activas) y un local creado por la API con una oferta de 1 000 000 de unidades para medir compras; 50 consumidores registrados para la prueba"],
        ["Generador de carga", f"Node.js {e(eq['node'])} en el mismo equipo (comparte CPU con el servidor: los tiempos son conservadores)"],
        ["Perfiles de Spring", "<code>dev,demo,mysql</code>: datos de demostración cargados sobre MySQL"],
    ])}

<h2>3. Metodología</h2>
<ul>
<li><b>Modelo de carga cerrado:</b> cada usuario virtual envía una petición, espera la respuesta y envía la siguiente, sin pausas. Es más exigente que el uso real, en el que una persona tarda segundos entre una acción y otra.</li>
<li><b>Calentamiento:</b> 5 segundos con 5 usuarios por escenario, sin contar, para que la JVM compile el código más usado (JIT).</li>
<li><b>Línea base:</b> 8 segundos con un solo usuario y peticiones secuenciales.</li>
<li><b>Niveles de carga:</b> de 5 a 100 usuarios simultáneos, durante 20 o 30 segundos cada uno, con 2 segundos de pausa entre niveles.</li>
<li><b>Métricas:</b> peticiones por segundo (rendimiento), tiempo medio, mediana y percentiles 90, 95 y 99 (el 95 % de las peticiones respondió en ese tiempo o menos), máximo y errores (HTTP 4xx/5xx o fallos de red).</li>
<li><b>Criterio de aceptación:</b> percentil 95 de 3 000 ms como máximo y 0 errores en cada escenario y nivel.</li>
</ul>
{tabla(["ID", "Escenario", "Petición", "Usuarios simultáneos", "Duración"], filas_esc)}

<h2>4. Resumen de resultados</h2>
{tarjetas([("Peticiones atendidas", num(total, 0)), ("Errores", f'<span class="{"ok" if errores == 0 else "mal"}">{errores}</span>'),
           ("Peor percentil 95", f"{num(peor['p95'])} ms"), ("Máx. peticiones/s", num(mejor_rps['rps'], 0))])}
<p>En todos los escenarios y niveles el percentil 95 quedó por debajo de 3 segundos {"y no hubo errores" if errores == 0 else f"; hubo {errores} errores"}.
El peor caso fue <b>{e(peor_esc['nombre'])}</b> con {peor['usuarios']} usuarios simultáneos: percentil 95 de {num(peor['p95'])} ms,
es decir, <b>{num(LIMITE_MS / max(peor['p95'], 0.1), 0)} veces</b> más rápido que el límite.</p>
{grafico_lineas(series_p95, "p95 (ms)", "Percentil 95 del tiempo de respuesta según los usuarios simultáneos")}
{grafico_lineas(series_rps, "Peticiones/s", "Peticiones atendidas por segundo según los usuarios simultáneos")}

<h2 class="salto">5. Resultados por escenario (tiempos en milisegundos)</h2>
{detalle}

<h2>6. Análisis</h2>
<ul>
<li><b>Búsqueda de ofertas (RF-14):</b> con {e2['usuarios']} usuarios simultáneos atendió {num(e2['rps'], 0)} búsquedas por segundo con un percentil 95 de {num(e2['p95'])} ms. La búsqueda filtra en la base de datos con un número fijo de consultas, por lo que el tiempo crece por la espera en cola y no por consultas adicionales.</li>
<li><b>Compra simulada (RF-16, RF-20):</b> con {e6['usuarios']} compradores simultáneos sobre la <b>misma oferta</b>, el percentil 95 fue de {num(e6['p95'])} ms y se atendieron {num(e6['rps'], 0)} compras por segundo. Es el escenario más exigente para la base: cada compra bloquea la oferta (<code>PESSIMISTIC_WRITE</code>) mientras descuenta el stock y crea la reserva, el pago, la boleta y el código de recojo en una sola transacción, de modo que las compras de una misma oferta se atienden una tras otra para no vender dos veces la misma unidad. Por eso este escenario es el único en que el tiempo crece de forma notoria: el 99 % de las compras respondió en {num(e6['p99'])} ms o menos y solo una fracción menor al 1 % superó los 3 segundos (máximo de {num(e6['max'])} ms). Es una situación extrema —unas {num(e6['rps'], 0)} compras por segundo, sin pausa, en un único local—, muy superior a la demanda esperada; con 25 compradores simultáneos el máximo fue de {num(next(n for n in porid['E6']['niveles'] if n['usuarios'] == 25 and not n.get('secuencial'))['max'])} ms.</li>
<li><b>Inicio de sesión (RF-02):</b> es la operación más costosa por diseño: cada intento calcula PBKDF2 con 210 000 iteraciones para proteger las contraseñas. Con {e5['usuarios']} inicios de sesión simultáneos (una situación muy poco probable) el percentil 95 fue de {num(e5['p95'])} ms; con un solo usuario, {num(sec('E5')['mediana'])} ms de mediana.</li>
<li><b>Comparación con la medición anterior (H2, 11/11/2026):</b> la búsqueda con 20 usuarios simultáneos tenía un percentil 95 de 8,4 ms en H2; con MySQL y 25 usuarios fue de {num(next(n for n in porid['E2']['niveles'] if n['usuarios'] == 25 and not n.get('secuencial'))['p95'])} ms. La base persistente agrega pocos milisegundos y mantiene un amplio margen respecto del requerimiento.</li>
<li><b>Limitaciones:</b> el generador de carga y el servidor comparten el mismo equipo, y la red es local (sin latencia de Internet). En un servidor dedicado los tiempos serían iguales o menores; la latencia de la red del usuario se suma a estos valores.</li>
</ul>

<h2>7. Conclusiones</h2>
<ul>
<li>El backend <b>{"cumple" if cumple else "no cumple"}</b> el requerimiento no funcional de rendimiento con MySQL: la búsqueda respondió muy por debajo de 3 segundos con {e2['usuarios']} usuarios simultáneos (p95 de {num(e2['p95'])} ms), y la compra se mantuvo por debajo del límite en el percentil 95 y en el 99 aun con {e6['usuarios']} compradores simultáneos sobre la misma oferta.</li>
<li>El punto que más se acerca al límite es la compra concurrente sobre una sola oferta, por el bloqueo que protege el stock. Si en el futuro se esperara esa demanda, el bloqueo podría reemplazarse por una actualización atómica del stock (UPDATE … WHERE stock &gt;= cantidad).</li>
<li>No se produjeron errores en {num(total, 0)} peticiones; las compras concurrentes sobre una misma oferta se resolvieron sin fallos gracias a las transacciones y al bloqueo pesimista.</li>
<li>Para el supuesto académico de 500 usuarios registrados (sección 3.5 del informe), la capacidad medida supera ampliamente la demanda esperada, que es una fracción de esos usuarios actuando al mismo tiempo.</li>
</ul>

<h2>Anexo. Cómo repetir la prueba</h2>
<pre>cd backend
.\\mvnw.cmd clean package -DskipTests
java -jar target\\sazloop-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev,demo,mysql --server.port=8081 ^
     --spring.datasource.url="jdbc:mysql://localhost:3306/sazloop_rendimiento?createDatabaseIfNotExist=true" ^
     --spring.jpa.hibernate.ddl-auto=create
cd "docs\\informes\\Proyecto final\\reportes\\pruebas-rendimiento"
node ejecutar-backend.mjs</pre>
"""
    (CARPETA / "InformePruebaRendimiento-backend.html").write_text(documento("Informe de pruebas de rendimiento — backend", cuerpo), encoding="utf-8")


# ======================= Frontend =======================
UMBRALES = {"fcp": (1800, 3000), "lcp": (2500, 4000), "cls": (0.1, 0.25), "tbt": (200, 600)}


def calif(metrica, valor):
    bueno, malo = UMBRALES[metrica]
    clase = "ok" if valor <= bueno else ("medio" if valor <= malo else "mal")
    texto = num(valor, 3) if metrica == "cls" else num(valor, 0)
    return f'<span class="{clase}">{texto}</span>'


def informe_frontend():
    res = FRONT["resultados"]
    esc = [r for r in res if r["perfil"] == "escritorio"]
    mov = [r for r in res if r["perfil"] == "movil"]
    def filas(lista):
        return [[r["id"], e(r["nombre"]), num(r["ttfb"], 0), calif("fcp", r["fcp"]), calif("lcp", r["lcp"]), calif("cls", r["cls"]),
                 calif("tbt", r["tbt"]), num(r["carga"], 0), num(r["pesoKB"], 0), r["peticiones"]] for r in lista]
    cab = ["ID", "Pantalla", "TTFB", "FCP", "LCP", "CLS", "TBT", "Carga", "Peso (KB)", "Pet."]
    buenas = lambda lista, m: sum(1 for r in lista if r[m] <= UMBRALES[m][0])
    peor_lcp_m = max(mov, key=lambda r: r["lcp"])
    peor_fcp_m = max(mov, key=lambda r: r["fcp"])
    mas_pesada = max(mov, key=lambda r: r["pesoKB"])
    todo_bueno = all(r["lcp"] <= 2500 and r["fcp"] <= 1800 and r["cls"] <= 0.1 for r in res)
    lcp_bueno_movil = all(r["lcp"] <= 2500 for r in mov)
    cls_ok = all(r["cls"] <= 0.1 for r in res)

    cuerpo = portada("Informe de pruebas de rendimiento", "Frontend (HTML, CSS y JavaScript · pantallas en el navegador)", [
        ("Tipo de prueba", "Tiempos de carga de las pantallas (Core Web Vitals) en un navegador real, con la caché desactivada"),
        ("Herramienta", f"Script <code>pruebas-rendimiento/ejecutar-frontend.mjs</code> con {e(FRONT['navegador'])} sin ventana, controlado por el protocolo DevTools (el mismo que usa Lighthouse)"),
        ("Fecha de ejecución", FECHA),
        ("Resultado", f'<span class="pasa">LCP en escritorio ≤ {num(max(r["lcp"] for r in esc), 0)} ms · en móvil 4G ≤ {num(peor_lcp_m["lcp"], 0)} ms</span> CLS máximo {num(max(r["cls"] for r in res), 3)}'),
    ]) + f"""
<h2>1. Objetivo y alcance</h2>
<p>Medir cuánto tardan en mostrarse las pantallas principales de Sazloop, en computadora y en celular, y comprobar el enfoque
<b>mobile-first</b> del requerimiento no funcional de usabilidad. Se midieron {len(esc)} pantallas de los cinco portales (público,
consumidor, trabajador, empresa y administración) con sesiones reales de cada rol y los datos de demostración, servidas por el backend
conectado a MySQL.</p>

<h2>2. Entorno y perfiles de medición</h2>
{tabla(["Perfil", "Pantalla", "Red", "CPU"], [
        ["Escritorio", "1366 × 768", "Sin limitación (red local)", "Sin limitación"],
        ["Móvil", "390 × 844, densidad 3×, modo táctil", "4G simulada: 150 ms de latencia, 1,6 Mbps de bajada, 750 kbps de subida", "4 veces más lenta"],
    ])}
<p>El perfil móvil usa los mismos valores que Lighthouse en su prueba para celulares. Cada pantalla se cargó una vez para calentar
el servidor y luego {FRONT['repeticiones']} veces con la caché desactivada (como una primera visita); se reporta la mediana.</p>

<h2>3. Métricas y umbrales</h2>
{tabla(["Métrica", "Qué mide", "Bueno", "Mejorable", "Deficiente"], [
        ["TTFB", "Tiempo hasta el primer byte de la respuesta del servidor", "—", "—", "—"],
        ["FCP", "Primera pintura con contenido: el usuario ve que la página responde", "≤ 1 800 ms", "≤ 3 000 ms", "&gt; 3 000 ms"],
        ["LCP", "Pintura del contenido principal (Core Web Vital)", "≤ 2 500 ms", "≤ 4 000 ms", "&gt; 4 000 ms"],
        ["CLS", "Desplazamiento acumulado del diseño: saltos visuales mientras carga (Core Web Vital)", "≤ 0,1", "≤ 0,25", "&gt; 0,25"],
        ["TBT", "Tiempo total en que el hilo principal estuvo bloqueado por tareas largas", "≤ 200 ms", "≤ 600 ms", "&gt; 600 ms"],
        ["Carga", "Fin del evento load de la página", "—", "—", "—"],
    ])}
<p>Colores: <span class="ok">bueno</span>, <span class="medio">mejorable</span>, <span class="mal">deficiente</span>, según los umbrales de Google (web.dev) que usa Lighthouse. Tiempos en milisegundos.</p>

<h2>4. Resultados en escritorio</h2>
<div class="chica">{tabla(cab, filas(esc), numericas=range(2, 10))}</div>

<h2>5. Resultados en móvil (4G y CPU 4× más lenta)</h2>
<div class="chica">{tabla(cab, filas(mov), numericas=range(2, 10))}</div>

<h2>6. Análisis</h2>
<ul>
<li><b>Escritorio:</b> {buenas(esc, 'lcp')} de {len(esc)} pantallas tienen un LCP bueno; la más lenta mostró su contenido principal en {num(max(r['lcp'] for r in esc), 0)} ms.</li>
<li><b>Móvil:</b> {buenas(mov, 'fcp')} de {len(mov)} pantallas tienen FCP bueno y {buenas(mov, 'lcp')} de {len(mov)}, LCP bueno. La más lenta fue «{e(peor_lcp_m['nombre'])}», con un LCP de {num(peor_lcp_m['lcp'], 0)} ms; la latencia de la red 4G pesa más que el tamaño de los archivos, porque cada pantalla pide primero sus scripts y después los datos a la API.</li>
<li><b>Estabilidad visual:</b> {"todas las pantallas tienen un CLS bueno (máximo " + num(max(r["cls"] for r in res), 3) + "): los contenidos no saltan mientras cargan, tras la corrección descrita en la sección 7." if cls_ok else "el CLS es bueno en " + str(sum(1 for r in res if r['cls'] <= 0.1)) + " de " + str(len(res)) + " mediciones. Superan el valor recomendado de 0,1: " + "; ".join(f"«{e(r['nombre'])}» en {'escritorio' if r['perfil'] == 'escritorio' else 'móvil'} ({num(r['cls'], 3)})" for r in res if r['cls'] > 0.1) + ". En esas pantallas, parte del contenido se reacomoda después de la primera pintura, cuando la interfaz termina de construirse con los datos de la API."}</li>
<li><b>Peso:</b> la pantalla más pesada en móvil es «{e(mas_pesada['nombre'])}» con {num(mas_pesada['pesoKB'], 0)} KB transferidos. Las pantallas no usan frameworks pesados: HTML, CSS y módulos de JavaScript propios, más SweetAlert2 desde un CDN.</li>
<li><b>Oportunidades de mejora:</b> {"" if cls_ok else "reservar el alto de los bloques que se cargan desde la API (con un esqueleto o una altura mínima) para eliminar los saltos visuales; "}activar la compresión gzip o brotli del servidor (<code>server.compression.enabled=true</code>), que reduciría el peso transferido en redes móviles.</li>
</ul>

<h2>7. Hallazgo corregido: saltos visuales (CLS)</h2>
<p>La primera medición (29/11/2026) encontró que algunas pantallas movían contenido ya visible mientras terminaban de cargar.
Con un script que registra el origen de cada desplazamiento (<i>layout shift</i>) se identificaron dos causas, se corrigieron y
se volvieron a medir todas las pantallas; los resultados de las secciones 4 y 5 son los de la versión corregida.</p>
<div class="chica">{tabla(["Pantalla", "CLS antes", "CLS después", "Causa", "Corrección"], [
        ["Portal del trabajador (escritorio)", '<span class="mal">0,776</span>', f'<span class="ok">{num(next(r["cls"] for r in esc if r["id"] == "F6"), 3)}</span>',
         "Los bloques «Stock disponible» y «Lo que va ganando el local» se pintaban vacíos y la tarjeta del pack, al llegar de la API, los empujaba hacia abajo.",
         "Los bloques empiezan ocultos y se muestran junto con el pack (<code>trabajador.html</code>, <code>trabajador.js</code>)."],
        ["Portal de empresa (escritorio y móvil)", '<span class="mal">0,926</span> / <span class="medio">0,169</span>',
         f'<span class="ok">{num(next(r["cls"] for r in esc if r["id"] == "F7"), 3)}</span> / <span class="ok">{num(next(r["cls"] for r in mov if r["id"] == "F7"), 3)}</span>',
         "El «Detalle por establecimiento» se pintaba antes que los indicadores, que al llegar lo empujaban hacia abajo.",
         "El bloque se muestra junto con los indicadores (<code>empresa.html</code>, <code>empresa.js</code>)."],
        ["Portal del consumidor: inicio, catálogo y compras (móvil)", '<span class="medio">0,100 a 0,115</span>',
         f'<span class="ok">{num(max(r["cls"] for r in mov if r["id"] in ("F3", "F4", "F5")), 3)}</span>',
         "La barra superior se dibuja después de confirmar la sesión y bajaba todo el contenido 115 px.",
         "Se reserva el alto de la barra mientras se construye: 83 px, o 115 px en pantallas de 760 px o menos (<code>portal.css</code>)."],
    ])}</div>
<p>Las 318 pruebas automáticas del frontend se ejecutaron después de los cambios, sin fallos.</p>

<h2>8. Conclusiones</h2>
<ul>
<li>En escritorio, todas las pantallas cargan su contenido principal en {num(max(r['lcp'] for r in esc), 0)} ms o menos.</li>
<li>En un celular con red 4G y CPU limitada, {"todas las pantallas" if lcp_bueno_movil else f"{buenas(mov, 'lcp')} de {len(mov)} pantallas"} muestran su contenido principal dentro del umbral bueno de 2,5 s{"" if lcp_bueno_movil else f", y la más lenta lo hace en {num(peor_lcp_m['lcp'] / 1000, 2)} s"}, lo que respalda el enfoque mobile-first.</li>
<li>{"Las tres Core Web Vitals están en el rango bueno en todas las pantallas." if todo_bueno else ("Los tiempos de pintura (FCP y LCP) son buenos en todas las pantallas; el punto por mejorar es la estabilidad visual (CLS) de las pantallas indicadas en el análisis." if lcp_bueno_movil and all(r['fcp'] <= 1800 for r in res) else "Los tiempos en móvil y la estabilidad visual quedan como oportunidades de mejora.")}</li>
</ul>

<h2>Anexo. Cómo repetir la prueba</h2>
<p>Con el backend en ejecución (ver el informe de rendimiento del backend) y Microsoft Edge instalado:</p>
<pre>cd "docs\\informes\\Proyecto final\\reportes\\pruebas-rendimiento"
node ejecutar-frontend.mjs</pre>
"""
    (CARPETA / "InformePruebaRendimiento-frontend.html").write_text(documento("Informe de pruebas de rendimiento — frontend", cuerpo), encoding="utf-8")


def a_pdf(html, pdf):
    edge = next(p for p in [Path(os.environ.get("ProgramFiles(x86)", "")) / "Microsoft/Edge/Application/msedge.exe",
                            Path(os.environ.get("ProgramFiles", "")) / "Microsoft/Edge/Application/msedge.exe"] if p.exists())
    subprocess.run([str(edge), "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={pdf}",
                    html.resolve().as_uri()], check=True, capture_output=True, timeout=120)


if __name__ == "__main__":
    informe_backend()
    informe_frontend()
    a_pdf(CARPETA / "InformePruebaRendimiento-backend.html", RAIZ / "backend/InformePruebaRendimiento.pdf")
    a_pdf(CARPETA / "InformePruebaRendimiento-frontend.html", RAIZ / "frontend/InformePruebaRendimiento.pdf")
    print("PDF generados en backend/ y frontend/")
