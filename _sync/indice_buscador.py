#!/usr/bin/env python3
"""Genera js/buscador-indice.json, el índice del buscador de toda la web.

Lee las páginas del propio repositorio (no descarga nada) y recoge:
  - los capítulos de las dos bibliotecas de recursos,
  - las apps de la galería,
  - las skills propias,
  - los GPTs y Gems,
  - los artículos de «Reflexiones docentes»,
  - y el resto de páginas de la web.

Uso, desde la raíz del repositorio:
    python3 _sync/indice_buscador.py

Vuelve a ejecutarlo cada vez que añadas un recurso, una app, una skill o un artículo.
"""
import glob
import html
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, "js", "buscador-indice.json")

TIPOS_RECURSO = {
    "breakout": "Breakout",
    "prueba": "Prueba escrita",
    "actividad": "Actividad",
    "comic": "Cómic",
    "app": "App",
}
BIBLIOTECAS = [
    ("recursos-de-fisica-y-quimica.html", "Física y Química"),
    ("recursos-de-biologia-y-geologia.html", "Biología y Geología"),
]
# Páginas que no se indexan como «página»
EXCLUIR = {"404.html"}


def leer(ruta):
    with open(os.path.join(RAIZ, ruta), encoding="utf-8") as f:
        return f.read()


def limpio(fragmento):
    texto = re.sub(r"<[^>]+>", " ", fragmento)
    return re.sub(r"\s+", " ", html.unescape(texto)).strip()


def corto(texto, n=170):
    return texto if len(texto) <= n else texto[: n - 1].rsplit(" ", 1)[0] + "…"


def meta(s, nombre):
    m = re.search(r'<meta name="%s" content="([^"]*)"' % nombre, s)
    return html.unescape(m.group(1)) if m else ""


def titulo_pagina(s):
    m = re.search(r"<title>(.*?)</title>", s, re.S)
    t = html.unescape(m.group(1)).strip() if m else ""
    return re.sub(r"\s*\|\s*Eboixader\s*$", "", t)


def texto_principal(s, n=900):
    m = re.search(r"<main.*?</main>", s, re.S)
    cuerpo = m.group(0) if m else s
    cuerpo = re.sub(r"<(script|style|svg|form|dialog)[^>]*>.*?</\1>", " ", cuerpo, flags=re.S)
    cuerpo = re.sub(r'<section id="contacto".*?</section>', " ", cuerpo, flags=re.S)
    cuerpo = re.sub(r"<!-- SIGUE-LEYENDO:INICIO.*?<!-- SIGUE-LEYENDO:FIN -->", " ", cuerpo, flags=re.S)
    return limpio(cuerpo)[:n]


entradas = []


ICONOS_RECURSO = {"breakout": "🔐", "prueba": "📝", "actividad": "🧩", "comic": "💬", "app": "🎮"}


def nueva(tipo, titulo, url, contexto="", desc="", extra="", icono=""):
    e = {"k": tipo, "t": titulo, "u": url, "c": contexto, "d": corto(desc), "x": extra}
    if icono:
        e["i"] = icono
    entradas.append(e)


# 1. Capítulos de las bibliotecas
for pagina, materia in BIBLIOTECAS:
    s = leer(pagina)
    for libro in re.finditer(
        r'<dialog class="book-dialog" id="(libro-[^"]+)".*?<h2[^>]*>(.*?)</h2>(.*?)</dialog>', s, re.S
    ):
        ancla, titulo_libro, cuerpo = libro.group(1), limpio(libro.group(2)), libro.group(3)
        for cap in re.finditer(r'<li class="resource-item chapter" data-type="(\w+)">(.*?)</li>', cuerpo, re.S):
            tipo, li = cap.group(1), cap.group(2)
            enlace = re.search(r'href="([^"]+)"[^>]*>(.*?)</a>', li, re.S)
            if not enlace:  # recurso no disponible
                continue
            p = re.search(r"<p[^>]*>(.*?)</p>", li, re.S)
            nueva(
                "recurso",
                limpio(enlace.group(2)),
                html.unescape(enlace.group(1)),
                f"{TIPOS_RECURSO.get(tipo, tipo)} · {materia} · {titulo_libro}",
                limpio(p.group(1)) if p else "",
                f"{pagina}#{ancla}",
                ICONOS_RECURSO.get(tipo, ""),
            )

# 2. Apps de la galería (incluye las de otros docentes)
s = leer("apps-interactivas.html")
for card in re.finditer(r'<article class="app-card"[^>]*data-own="(\d)"[^>]*>(.*?)</article>', s, re.S):
    propia, c = card.group(1) == "1", card.group(2)
    a = re.search(r'<h3><a href="([^"]+)"[^>]*>(.*?)</a>', c, re.S)
    materia = limpio(re.search(r'class="app-subject">(.*?)<', c).group(1))
    autor = limpio(re.search(r'class="app-meta">(.*?)</p>', c, re.S).group(1))
    desc = limpio(re.search(r'class="app-desc">(.*?)</p>', c, re.S).group(1))
    contexto = f"App · {materia}" + ("" if propia else f" · {autor}")
    nueva("app", limpio(a.group(2)), html.unescape(a.group(1)), contexto, desc)

# 3. Skills propias
s = leer("mis-skills-de-claude.html")
datos = json.loads(re.search(r"const DATA = (\[.*?\]);\n", s, re.S).group(1))
for d in datos:
    if d.get("g") != "propias":
        continue
    nueva("skill", d["n"], "mis-skills-de-claude.html?q=" + d["n"], f"Skill · {d['s']}", d["d"])

# 3b. Web de alfabetización en IA (proyecto propio en otro repositorio)
nueva("pagina", "Alfabetización en IA", "https://eboixader-del.github.io/alfabetizacion/", "Proyecto destacado",
      "Herramientas, cursos y actividades con IA de Infantil a Bachillerato, con recomendador y rúbricas para valorar si son adecuadas a cada edad.",
      "alfabetizacion inteligencia artificial infantil primaria eso bachillerato rubricas recomendador recursos de aula", "🎒")

# 4. GPTs y Gems
s = leer("mis-gpts.html")
for li in re.finditer(r'<li class="resource-item">(.*?)</li>', s, re.S):
    c = li.group(1)
    p = re.search(r"<p[^>]*>(.*?)</p>", c, re.S)
    desc = limpio(p.group(1)) if p else ""
    base = re.search(r'class="no-link">(.*?)<', c)
    for a in re.finditer(r'<a href="(https://(?:chatgpt\.com|gemini\.google\.com|g\.co)[^"]+)"[^>]*>(.*?)</a>', c, re.S):
        nombre = limpio(a.group(2))
        if base:
            nombre = f"{limpio(base.group(1))} ({nombre.lower()})"
        tipo = "GPT" if "chatgpt.com" in a.group(1) else "Gem"
        nueva("gpt", nombre, html.unescape(a.group(1)), f"{tipo} · Asistente de IA", desc)

# 5. Artículos (en el orden del blog; la lista vive en _sync/reflexiones.json)
with open(os.path.join(RAIZ, "_sync", "reflexiones.json"), encoding="utf-8") as f:
    blog = json.load(f)
temas_blog = {t["id"]: t["nombre"] for t in blog["temas"]}
articulos = set()
for a in blog["articulos"]:
    url = a["url"]
    articulos.add(url)
    cuerpo = texto_principal(leer(url)) if os.path.exists(os.path.join(RAIZ, url)) else ""
    nueva(
        "articulo",
        a["titulo"],
        url,
        f"Artículo · {a['fecha']} · {temas_blog[a['temas'][0]]}",
        a["resumen"],
        cuerpo,
    )

# 6. Resto de páginas
for ruta in sorted(glob.glob(os.path.join(RAIZ, "*.html")) + glob.glob(os.path.join(RAIZ, "*", "index.html"))):
    rel = os.path.relpath(ruta, RAIZ).replace(os.sep, "/")
    if rel in EXCLUIR or rel in articulos or rel.startswith("_"):
        continue
    s = leer(rel)
    url = "index.html" if rel == "index.html" else rel.replace("index.html", "")
    titulo = "Inicio" if rel == "index.html" else (titulo_pagina(s) or rel)
    nueva("pagina", titulo, url, "Página", meta(s, "description"), texto_principal(s, 600))

with open(SALIDA, "w", encoding="utf-8") as f:
    json.dump(entradas, f, ensure_ascii=False, separators=(",", ":"))

resumen = {}
for e in entradas:
    resumen[e["k"]] = resumen.get(e["k"], 0) + 1
print(f"{len(entradas)} entradas en {os.path.relpath(SALIDA, RAIZ)}: {resumen}")
