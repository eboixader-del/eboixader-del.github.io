#!/usr/bin/env python3
"""Monta la sección «Reflexiones docentes» con aspecto de revista.

Fuente única: _sync/reflexiones.json (artículos, temas, series y portada de cada uno).
El script:
  1. crea las miniaturas images/reflexiones/<articulo>.webp (800x500) a partir de
     la imagen «portada» de cada artículo (solo si faltan; --forzar las rehace),
  2. regenera las tarjetas y los filtros de reflexiones-docentes.html
     (entre <!-- REVISTA:INICIO --> y <!-- REVISTA:FIN -->),
  3. añade o actualiza el bloque «Sigue leyendo» al final de cada artículo
     (entre <!-- SIGUE-LEYENDO:INICIO --> y <!-- SIGUE-LEYENDO:FIN -->).

Para publicar un artículo nuevo: crea su página (copiando otra), añádelo al principio
de «articulos» en el JSON con sus temas y su imagen de portada, y ejecuta:
    python3 _sync/reflexiones.py
    python3 _sync/indice_buscador.py
Recuerda añadir la página nueva a sitemap.xml.
"""
import html
import json
import os
import re
import sys
from datetime import datetime

from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, "_sync", "reflexiones.json")
BLOG = "reflexiones-docentes.html"
DIR_MINI = "images/reflexiones"
MINI_W, MINI_H = 800, 500
CSS = '<link rel="stylesheet" href="css/revista.css?v=1" />'


def leer(ruta):
    with open(os.path.join(RAIZ, ruta), encoding="utf-8") as f:
        return f.read()


def escribir(ruta, texto):
    with open(os.path.join(RAIZ, ruta), "w", encoding="utf-8") as f:
        f.write(texto)


def e(texto):
    return html.escape(texto, quote=True)


def fecha(a):
    return datetime.strptime(a["fecha"], "%d/%m/%Y")


def minutos(a):
    return a["lectura"].replace(" de lectura", "")


def slug(a):
    return a["url"].rsplit(".", 1)[0]


def mini(a):
    return f"{DIR_MINI}/{slug(a)}.webp"


# ---------- 1. Miniaturas ----------
def miniaturas(articulos, forzar):
    os.makedirs(os.path.join(RAIZ, DIR_MINI), exist_ok=True)
    for a in articulos:
        destino = os.path.join(RAIZ, mini(a))
        if os.path.exists(destino) and not forzar:
            continue
        im = Image.open(os.path.join(RAIZ, a["portada"])).convert("RGB")
        w, h = im.size
        objetivo = MINI_W / MINI_H
        foco = a.get("foco", 0.5)
        if w / h > objetivo:  # más ancha: recorta a los lados (centrado)
            nw = round(h * objetivo)
            x = (w - nw) // 2
            im = im.crop((x, 0, x + nw, h))
        else:  # más alta: recorta arriba/abajo según el foco
            nh = round(w / objetivo)
            y = round((h - nh) * foco)
            im = im.crop((0, y, w, y + nh))
        im = im.resize((MINI_W, MINI_H), Image.LANCZOS)
        im.save(destino, "WEBP", quality=78, method=6)
        print("miniatura:", mini(a))


# ---------- Utilidades de maquetación ----------
def kicker(tema, nombres, etiqueta=None):
    return f'<span class="revista-kicker revista-kicker--{tema}">{e(etiqueta or nombres[tema])}</span>'


def meta(a, autor=True):
    partes = (["Ernesto Boixader"] if autor else []) + [a["fecha"], minutos(a) + " de lectura"]
    return '<span class="dot">·</span>'.join(f"<span>{e(p)}</span>" for p in partes)


def bloques(articulos, series):
    """Agrupa los artículos: cada serie es un bloque; los sueltos, un bloque cada uno.
    Ordena por la fecha más reciente del bloque (la del JSON desempata)."""
    vistos, salida = set(), []
    for i, a in enumerate(articulos):
        if a.get("serie"):
            if a["serie"] in vistos:
                continue
            vistos.add(a["serie"])
            partes = sorted((x for x in articulos if x.get("serie") == a["serie"]), key=lambda x: x["parte"])
            salida.append({"serie": series[a["serie"]], "partes": partes, "orden": i,
                           "fecha": max(fecha(p) for p in partes)})
        else:
            salida.append({"serie": None, "partes": [a], "orden": i, "fecha": fecha(a)})
    salida.sort(key=lambda b: (-b["fecha"].timestamp(), b["orden"]))
    return salida


def temas_de(bloque):
    temas = []
    for p in bloque["partes"]:
        for t in p["temas"]:
            if t not in temas:
                temas.append(t)
    return temas


# ---------- 2. Página del blog ----------
def tarjeta(bloque, nombres, destacada):
    temas = temas_de(bloque)
    clases = "revista-card" + (" revista-card--serie" if bloque["serie"] else "") + (" revista-card--destacada" if destacada else "")
    primera = bloque["partes"][0]
    portada = bloque["partes"][-1] if destacada and bloque["serie"] else primera
    img_attrs = f'src="{mini(portada)}" alt="" width="{MINI_W}" height="{MINI_H}"' + ("" if destacada else ' loading="lazy"')
    out = [f'<article class="{clases}" data-temas="{" ".join(temas)}">']
    out.append(f'  <a class="revista-card__img" href="{primera["url"]}" tabindex="-1" aria-hidden="true"><img {img_attrs} /></a>')
    out.append('  <div class="revista-card__body">')
    etiquetas = []
    if destacada:
        etiquetas.append('<span class="revista-kicker revista-kicker--nuevo">Lo último</span>')
    if bloque["serie"]:
        etiquetas.append(f'<span class="revista-kicker revista-kicker--serie">Serie · {len(bloque["partes"])} partes</span>')
    etiquetas.append(kicker(temas[0], nombres))
    out.append(f'    <div class="revista-kickers">{"".join(etiquetas)}</div>')
    if bloque["serie"]:
        s = bloque["serie"]
        out.append(f'    <h3><a href="{primera["url"]}">{e(s["titulo"])}</a></h3>')
        out.append(f'    <p>{e(s["resumen"])}</p>')
        out.append('    <ol class="revista-partes">')
        for p in bloque["partes"]:
            out.append(
                f'      <li data-temas="{" ".join(p["temas"])}"><a href="{p["url"]}"><span class="revista-partes__num">Parte {p["parte"]}</span>'
                f'<span class="revista-partes__tit">{e(p["parte_titulo"])}</span>'
                f'<span class="revista-partes__meta">{e(p["fecha"])} · {e(minutos(p))}</span></a></li>'
            )
        out.append("    </ol>")
    else:
        out.append(f'    <h3><a href="{primera["url"]}">{e(primera["titulo"])}</a></h3>')
        out.append(f'    <p>{e(primera["resumen"])}</p>')
        out.append(f'    <div class="blog-meta">{meta(primera, autor=False)}</div>')
    out.append("  </div>")
    out.append("</article>")
    return "\n".join("        " + l for l in out)


def pagina_blog(datos, nombres, series):
    articulos = datos["articulos"]
    bl = bloques(articulos, series)
    cuenta = {t["id"]: sum(1 for a in articulos if t["id"] in a["temas"]) for t in datos["temas"]}
    chips = [f'<button type="button" class="chip" data-tema="" aria-pressed="true">Todos <small>{len(articulos)}</small></button>']
    for t in datos["temas"]:
        chips.append(
            f'<button type="button" class="chip chip--{t["id"]}" data-tema="{t["id"]}" aria-pressed="false">{e(t["nombre"])} <small>{cuenta[t["id"]]}</small></button>'
        )
    filtros = (
        '      <div class="revista-filtros" id="revista-filtros" hidden>\n'
        '        <span class="revista-filtros__label" id="revista-filtros-label">Temas</span>\n'
        '        <div class="chips" role="group" aria-labelledby="revista-filtros-label">\n'
        + "\n".join("          " + c for c in chips)
        + "\n        </div>\n"
        f'        <p class="library-status" id="revista-status" role="status">{len(articulos)} artículos · {sum(1 for b in bl if b["serie"])} series</p>\n'
        "      </div>\n"
    )
    tarjetas = "\n\n".join(tarjeta(b, nombres, i == 0) for i, b in enumerate(bl))
    bloque = (
        "<!-- REVISTA:INICIO (generado por _sync/reflexiones.py; no editar a mano) -->\n"
        '  <section class="revista">\n'
        '    <div class="container">\n'
        + filtros
        + '      <div class="revista-grid" id="revista-grid">\n\n'
        + tarjetas
        + "\n\n      </div>\n"
        '      <p class="revista-vacio" id="revista-vacio" hidden>No hay artículos con ese tema todavía.</p>\n'
        "    </div>\n"
        "  </section>\n"
        "  <!-- REVISTA:FIN -->"
    )
    s = leer(BLOG)
    if "<!-- REVISTA:INICIO" in s:
        s = re.sub(r"<!-- REVISTA:INICIO.*?<!-- REVISTA:FIN -->", lambda m: bloque, s, flags=re.S)
    else:
        s, n = re.subn(r"<!-- POSTS -->\s*<section>.*?</section>", lambda m: "<!-- POSTS -->\n  " + bloque, s, count=1, flags=re.S)
        assert n == 1, "No encuentro el bloque <!-- POSTS --> en " + BLOG
    s = poner_css(s)
    if "js/revista.js" not in s:
        s = s.replace('<script src="js/main.js', '<script src="js/revista.js?v=1" defer></script>\n<script src="js/main.js', 1)
    escribir(BLOG, s)


def poner_css(s):
    if "css/revista.css" in s:
        return re.sub(r'<link rel="stylesheet" href="css/revista\.css[^"]*" />', CSS, s)
    return re.sub(r'(<link rel="stylesheet" href="css/style\.css[^"]*" />)', lambda m: m.group(1) + "\n" + CSS, s, count=1)


# ---------- 3. «Sigue leyendo» ----------
def relacionados(a, articulos, n=3):
    puntos = []
    for b in articulos:
        if b is a or (a.get("serie") and b.get("serie") == a["serie"]):
            continue
        comunes = len(set(a["temas"]) & set(b["temas"]))
        if not comunes:
            continue
        p = comunes * 10 + (6 if a["temas"][0] == b["temas"][0] else 0) + (2 if a["temas"][0] in b["temas"] else 0)
        puntos.append((p, fecha(b), b))
    puntos.sort(key=lambda x: (-x[0], -x[1].timestamp()))
    elegidos, series_usadas = [], set()
    for _, _, b in puntos:
        if b.get("serie"):
            if b["serie"] in series_usadas:
                continue
            series_usadas.add(b["serie"])
        elegidos.append(b)
        if len(elegidos) == n:
            break
    if len(elegidos) < n:  # completa con lo más reciente
        for b in sorted(articulos, key=lambda x: -fecha(x).timestamp()):
            if b is a or b in elegidos or (a.get("serie") and b.get("serie") == a["serie"]):
                continue
            if b.get("serie") and b["serie"] in series_usadas:
                continue
            elegidos.append(b)
            series_usadas.add(b.get("serie"))
            if len(elegidos) == n:
                break
    return elegidos


def sigue_leyendo(a, articulos, nombres, series):
    tema = a["temas"][0]
    out = ["<!-- SIGUE-LEYENDO:INICIO (generado por _sync/reflexiones.py; no editar a mano) -->",
           '  <section class="sigue-leyendo" aria-labelledby="sigue-leyendo-titulo">',
           '    <div class="container">']
    if a.get("serie"):
        s = series[a["serie"]]
        partes = sorted((x for x in articulos if x.get("serie") == a["serie"]), key=lambda x: x["parte"])
        out.append(f'      <nav class="serie-nav" aria-label="Serie «{e(s["titulo"])}»">')
        out.append(f'        <p class="serie-nav__titulo"><span class="revista-kicker revista-kicker--serie">Serie · {len(partes)} partes</span> {e(s["titulo"])}</p>')
        out.append('        <ol class="revista-partes">')
        for p in partes:
            actual = p is a
            atr = ' aria-current="page"' if actual else ""
            estado = "Estás leyendo" if actual else ("Sigue con" if p["parte"] > a["parte"] else "Lee antes")
            out.append(
                f'          <li><a href="{p["url"]}"{atr}><span class="revista-partes__num">Parte {p["parte"]}</span>'
                f'<span class="revista-partes__tit">{e(p["parte_titulo"])}</span>'
                f'<span class="revista-partes__meta">{estado} · {e(minutos(p))}</span></a></li>'
            )
        out.append("        </ol>")
        out.append("      </nav>")
    out.append('      <span class="eyebrow">Sigue leyendo</span>')
    out.append(f'      <h2 id="sigue-leyendo-titulo">Más reflexiones sobre {e(nombres[tema].lower() if tema != "ia" else "IA generativa")}</h2>')
    out.append('      <div class="sigue-grid">')
    for b in relacionados(a, articulos):
        t = next((x for x in b["temas"] if x in a["temas"]), b["temas"][0])
        out.append('        <article class="sigue-card">')
        out.append(f'          <a class="sigue-card__img" href="{b["url"]}" tabindex="-1" aria-hidden="true"><img src="{mini(b)}" alt="" width="{MINI_W}" height="{MINI_H}" loading="lazy" /></a>')
        out.append(f'          <div class="sigue-card__body">{kicker(t, nombres)}')
        out.append(f'            <h3><a href="{b["url"]}">{e(b["titulo"])}</a></h3>')
        out.append(f'            <div class="blog-meta">{meta(b, autor=False)}</div>')
        out.append("          </div>")
        out.append("        </article>")
    out.append("      </div>")
    out.append('      <p class="sigue-mas">'
               f'<a href="{BLOG}?tema={tema}">Todo sobre {e(nombres[tema])} →</a>'
               f'<a href="{BLOG}">Todas las reflexiones →</a></p>')
    out.append("    </div>")
    out.append("  </section>")
    out.append("  <!-- SIGUE-LEYENDO:FIN -->")
    return "\n".join(out)


def articulos_html(datos, nombres, series):
    articulos = datos["articulos"]
    for a in articulos:
        s = leer(a["url"])
        bloque = sigue_leyendo(a, articulos, nombres, series)
        if "<!-- SIGUE-LEYENDO:INICIO" in s:
            s = re.sub(r"<!-- SIGUE-LEYENDO:INICIO.*?<!-- SIGUE-LEYENDO:FIN -->", lambda m: bloque, s, flags=re.S)
        else:
            assert "<!-- STATEMENT -->" in s, "Falta <!-- STATEMENT --> en " + a["url"]
            s = s.replace("<!-- STATEMENT -->", bloque + "\n\n  <!-- STATEMENT -->", 1)
        escribir(a["url"], poner_css(s))


def main():
    datos = json.loads(leer("_sync/reflexiones.json"))
    nombres = {t["id"]: t["nombre"] for t in datos["temas"]}
    series = {s["id"]: s for s in datos["series"]}
    miniaturas(datos["articulos"], "--forzar" in sys.argv)
    pagina_blog(datos, nombres, series)
    articulos_html(datos, nombres, series)
    print(f"{len(datos['articulos'])} artículos, {len(datos['series'])} series: listo.")


if __name__ == "__main__":
    main()
