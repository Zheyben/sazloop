"""Cuenta las pruebas automáticas ejecutadas a partir de los reportes reales de Maven Surefire y del ejecutor de Node.

Uso: python contar_pruebas.py <salida de npm test guardada en un archivo>
Lee backend/target/surefire-reports/TEST-*.xml (generados por mvnw verify) y escribe conteo-pruebas.json.
"""
import json
import re
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

AQUI = Path(__file__).parent
RAIZ = AQUI.parents[4]
SUREFIRE = RAIZ / "backend/target/surefire-reports"

DESCRIPCIONES = {
    "integracion": ("Flujos completos (integración)", "Contexto de Spring, recorridos de punta a punta (documentos → aprobación → oferta → compra → recojo), datos de demostración y vigencias."),
    "identidad": ("Identidad", "Registro, inicio de sesión por rol, perfil, empresas, locales, cuentas operativas e indicadores."),
    "afiliacion": ("Afiliación", "Documentos, solicitudes, revisión por el administrador, suspensión por vencimiento y renovación."),
    "ofertas": ("Ofertas", "Packs, variantes, una sola oferta activa, búsqueda con filtros y distancia, calificación."),
    "reservas": ("Reservas y transacciones", "Compras remotas y presenciales, efectivo, stock, cancelación con reembolso, vencimiento y recojo."),
    "experiencia": ("Experiencia", "Reseñas, notificaciones e impacto (alimento recuperado y CO₂ evitado)."),
    "shared": ("Compartido (shared)", "Sesiones por rol, límite de intentos, reloj de Lima y cabeceras de seguridad."),
}

por_modulo = defaultdict(lambda: {"clases": 0, "pruebas": 0, "fallos": 0})
for xml in sorted(SUREFIRE.glob("TEST-*.xml")):
    raiz = ET.parse(xml).getroot()
    nombre = raiz.get("name")  # p. ej. com.sazloop.reservas.CompraRecojoServiceTests
    partes = nombre.split(".")
    modulo = partes[2] if len(partes) > 3 else "integracion"
    m = por_modulo[modulo]
    m["clases"] += 1
    m["pruebas"] += int(raiz.get("tests"))
    m["fallos"] += int(raiz.get("failures")) + int(raiz.get("errors"))

modulos = []
for clave in ["identidad", "afiliacion", "ofertas", "reservas", "experiencia", "shared", "integracion"]:
    if clave in por_modulo:
        nombre, descripcion = DESCRIPCIONES[clave]
        modulos.append({"clave": clave, "nombre": nombre, "descripcion": descripcion, **por_modulo[clave]})

salida_npm = Path(sys.argv[1]).read_text(encoding="utf-8", errors="replace")
total_front = int(re.search(r"ℹ tests (\d+)", salida_npm).group(1))
fallos_front = int(re.search(r"ℹ fail (\d+)", salida_npm).group(1))
archivos_front = len(list((RAIZ / "frontend/tests").glob("*.test.js")))

datos = {
    "backend": {"total": sum(m["pruebas"] for m in modulos), "clases": sum(m["clases"] for m in modulos),
                "fallos": sum(m["fallos"] for m in modulos), "modulos": modulos},
    "frontend": {"total": total_front, "clases": archivos_front, "fallos": fallos_front,
                 "descripcion": "Las pantallas de los cinco portales en un navegador simulado (jsdom): accesos, catálogo, carrito, compras, QR, perfil, notificaciones y paneles."},
}
(AQUI / "conteo-pruebas.json").write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: {"total": v["total"], "clases": v["clases"], "fallos": v["fallos"]} for k, v in datos.items()}, ensure_ascii=False))
