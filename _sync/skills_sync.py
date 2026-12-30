#!/usr/bin/env python3
"""Sincroniza las skills de la cuenta de Claude de Ernesto con la página «Mis skills de IA».

La carpeta _sync/ no se publica (GitHub Pages/Jekyll ignora las carpetas que empiezan por _).

Uso:
  python3 _sync/skills_sync.py detectar
      Lista en JSON las skills nuevas, cambiadas o retiradas respecto a lo publicado.
  python3 _sync/skills_sync.py preparar NOMBRE
      Copia la skill a /tmp/skills-publicas/NOMBRE para revisarla y adaptarla
      (versión pública: sin «Ernesto», sin depender de «Claude»).
  python3 _sync/skills_sync.py publicar NOMBRE --s "Sección" --d "Descripción corta" [--p "Perfil" --po N]
      Empaqueta /tmp/skills-publicas/NOMBRE en skills/NOMBRE.zip, crea o actualiza su ficha
      en mis-skills-de-claude.html y anota la huella de la versión original en estado.json.
  python3 _sync/skills_sync.py marcar NOMBRE
      Anota la huella actual sin volver a publicar (cambio sin efecto en la versión pública).

Plugins (copias sincronizadas en ~/.claude/plugins/synced/):
  Hay dos formas de publicarlos en la página:
  - plugin completo: una ficha con skills/PLUGIN.plugin y su esquema images/esquemas/PLUGIN.webp
    (las redes de agentes, cuyas skills y agentes solo funcionan juntos);
  - skills sueltas: una ficha por skill con skills/SKILL.zip (programacion-*-cv).
  python3 _sync/skills_sync.py preparar --plugin PLUGIN [SKILL]
      Sin SKILL: copia el plugin entero a /tmp/plugins-publicos/PLUGIN.
      Con SKILL: copia esa skill del plugin a /tmp/skills-publicas/SKILL.
  python3 _sync/skills_sync.py publicar-plugin PLUGIN --d "Descripción" [--s "Sección"]
      Empaqueta /tmp/plugins-publicos/PLUGIN en skills/PLUGIN.plugin y crea o actualiza su ficha
      (con el esquema si existe images/esquemas/PLUGIN.webp). Antes, dibuja el esquema con
      node _sync/esquema_plugin.js PLUGIN (ficha en _sync/esquemas/PLUGIN.json).
  python3 _sync/skills_sync.py publicar SKILL --plugin PLUGIN --d "..."
      Publica una skill suelta de un plugin (como una skill de la cuenta).
  python3 _sync/skills_sync.py marcar --plugin PLUGIN [SKILL ...]
      Anota la huella actual del plugin entero o de esas skills suyas sin volver a publicar.
"""
import argparse, glob, hashlib, json, os, re, shutil, sys, zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SYNC = os.path.join(REPO, "_sync")
PAGE = os.path.join(REPO, "mis-skills-de-claude.html")
ZIPS = os.path.join(REPO, "skills")
STAGE = "/tmp/skills-publicas"
STAGE_PLUGINS = "/tmp/plugins-publicos"
NO_COPIAR = {".in_use"}  # marcas internas de la aplicación, no forman parte del plugin


def cargar(nombre, defecto):
    p = os.path.join(SYNC, nombre)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return defecto


def guardar(nombre, datos):
    with open(os.path.join(SYNC, nombre), "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")


def origen():
    cands = [d for d in glob.glob(os.path.expanduser("~/.claude/skills/synced/*/")) if os.path.isdir(d)]
    cands += [d for d in glob.glob("/root/.claude/skills/synced/*/") if d not in cands]
    if not cands:
        sys.exit("ERROR: no encuentro la copia sincronizada de las skills (~/.claude/skills/synced/).")
    return cands[0]


def huella(carpeta):
    h = hashlib.sha256()
    # Se poda .in_use durante el recorrido (sorted() sobre os.walk lo consumía entero antes de podar,
    # y la marca .in_use/<pid>, que cambia en cada sesión, hacía que el plugin pareciera cambiado).
    entradas = []
    for raiz, dirs, archivos in os.walk(carpeta):
        dirs[:] = sorted(d for d in dirs if d not in NO_COPIAR)
        entradas.append((raiz, archivos))
    for raiz, archivos in sorted(entradas):
        for a in sorted(archivos):
            p = os.path.join(raiz, a)
            rel = os.path.relpath(p, carpeta).replace(os.sep, "/")
            with open(p, "rb") as f:
                datos = f.read().replace(b"\r\n", b"\n")
            h.update(rel.encode() + b"\0" + hashlib.sha256(datos).digest())
    return h.hexdigest()


def descripcion(carpeta):
    with open(os.path.join(carpeta, "SKILL.md"), encoding="utf-8", errors="replace") as f:
        txt = f.read()
    m = re.search(r"^description:\s*(.+)$", txt, re.M)
    return m.group(1).strip().strip('"') if m else ""


def skills_origen(cfg):
    base = origen()
    excl = set(cfg["excluir_anthropic"]) | set(cfg["excluir_privadas"])
    out = {}
    for d in sorted(os.listdir(base)):
        p = os.path.join(base, d)
        if os.path.isfile(os.path.join(p, "SKILL.md")) and d not in excl:
            out[d] = p
    return out


def _version(v):
    return tuple(int(x) if x.isdigit() else 0 for x in re.split(r"[.\-+]", str(v or "0")))


def plugins_origen():
    """Devuelve {nombre: carpeta} de los plugins sincronizados; si un plugin aparece
    varias veces (p. ej. «red-agentes-ncc» y «red-agentes-ncc~g2»), se queda con la versión más alta."""
    rutas = glob.glob(os.path.expanduser("~/.claude/plugins/synced/*/*/.claude-plugin/plugin.json"))
    rutas += [r for r in glob.glob("/root/.claude/plugins/synced/*/*/.claude-plugin/plugin.json") if r not in rutas]
    mejor = {}
    for r in rutas:
        carpeta = os.path.dirname(os.path.dirname(r))
        try:
            with open(r, encoding="utf-8") as f:
                meta = json.load(f)
        except Exception:
            continue
        n = meta.get("name") or os.path.basename(carpeta)
        clave = (_version(meta.get("version")), os.path.getmtime(r))
        if n not in mejor or clave > mejor[n][0]:
            mejor[n] = (clave, carpeta, meta.get("version", ""))
    return {n: {"carpeta": c, "version": v} for n, (_, c, v) in mejor.items()}


def copiar_limpio(src, dst):
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns(*NO_COPIAR))
    for raiz, _, archivos in os.walk(dst):
        for x in archivos:
            p = os.path.join(raiz, x)
            if x.endswith((".md", ".py", ".json", ".txt", ".csv", ".yaml", ".yml", ".js")):
                with open(p, "rb") as f:
                    b = f.read()
                with open(p, "wb") as f:
                    f.write(b.replace(b"\r\n", b"\n"))


def revisar(dst):
    print(dst)
    os.system(f"grep -rn 'Ernesto\\|Claude' {dst} | grep -v 'plugin.json' | cut -c1-220")
    os.system(f"grep -rnE '[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\\.[a-z]{{2,}}' {dst} --include='*.md' | cut -c1-220")


def leer_data():
    with open(PAGE, encoding="utf-8") as f:
        html = f.read()
    m = re.search(r"const DATA = (\[.*?\]);\n", html, re.S)
    if not m:
        sys.exit("ERROR: no encuentro 'const DATA = [...];' en la página.")
    return html, m, json.loads(m.group(1))


def cmd_detectar(_):
    cfg = cargar("config.json", {})
    estado = cargar("estado.json", {})
    src = skills_origen(cfg)
    nuevas, cambiadas = [], []
    for n, p in src.items():
        h = huella(p)
        if n in cfg.get("pendientes_decidir", []):
            continue
        if n not in estado:
            nuevas.append({"nombre": n, "descripcion": descripcion(p)})
        elif estado[n] != h:
            cambiadas.append({"nombre": n, "descripcion": descripcion(p)})
    retiradas = [n for n in estado if n not in src and not n.startswith("plugin:")]
    # Plugins publicados en la página
    _, _, data = leer_data()
    plugs = plugins_origen()
    excl_p = set(cfg.get("excluir_plugins", []))
    completos = sorted({e["n"] for e in data if str(e.get("u", "")).endswith(".plugin")})
    sueltos = sorted({e["o"] for e in data if e.get("o") in plugs and e["o"] not in completos and e["o"] not in excl_p})
    plugins_cambiados, skills_plugin, plugins_retirados = [], [], []
    for pl in completos:
        if pl not in plugs:
            plugins_retirados.append(pl)
            continue
        h = huella(plugs[pl]["carpeta"])
        if estado.get("plugin:" + pl) != h:
            plugins_cambiados.append({"plugin": pl, "version": plugs[pl]["version"],
                                      "esquema": os.path.exists(os.path.join(SYNC, "esquemas", pl + ".json"))})
    en_pagina = {e["n"] for e in data}
    for pl in sueltos:
        base = os.path.join(plugs[pl]["carpeta"], "skills")
        for sk in sorted(os.listdir(base)) if os.path.isdir(base) else []:
            p = os.path.join(base, sk)
            if not os.path.isfile(os.path.join(p, "SKILL.md")) or sk in src:
                continue  # las que también están en la cuenta ya se vigilan arriba
            clave = f"plugin:{pl}/{sk}"
            if sk not in en_pagina:
                skills_plugin.append({"plugin": pl, "nombre": sk, "tipo": "nueva", "descripcion": descripcion(p)})
            elif estado.get(clave) != huella(p):
                skills_plugin.append({"plugin": pl, "nombre": sk, "tipo": "cambiada", "descripcion": descripcion(p)})
    sin_publicar = sorted(n for n in plugs if n not in completos and n not in sueltos and n not in excl_p)
    print(json.dumps({"origen": origen(), "nuevas": nuevas, "cambiadas": cambiadas,
                      "ya_no_estan_en_la_cuenta": retiradas,
                      "pendientes_decidir": cfg.get("pendientes_decidir", []),
                      "plugins_cambiados": plugins_cambiados,
                      "skills_de_plugin": skills_plugin,
                      "plugins_ya_no_estan": plugins_retirados,
                      "plugins_sin_publicar": sin_publicar},
                     ensure_ascii=False, indent=2))


def cmd_preparar(a):
    if a.plugin:
        plugs = plugins_origen()
        if a.plugin not in plugs:
            sys.exit(f"ERROR: el plugin {a.plugin} no está en la cuenta.")
        base = plugs[a.plugin]["carpeta"]
        if a.nombre:
            src_sk = os.path.join(base, "skills", a.nombre)
            if not os.path.isfile(os.path.join(src_sk, "SKILL.md")):
                sys.exit(f"ERROR: {a.nombre} no está en el plugin {a.plugin}.")
            dst = os.path.join(STAGE, a.nombre)
        else:
            src_sk, dst = base, os.path.join(STAGE_PLUGINS, a.plugin)
        copiar_limpio(src_sk, dst)
        revisar(dst)
        return
    if not a.nombre:
        sys.exit("ERROR: falta el nombre de la skill.")
    cfg = cargar("config.json", {})
    src = skills_origen(cfg)
    if a.nombre not in src:
        sys.exit(f"ERROR: {a.nombre} no está en la cuenta (o está excluida).")
    dst = os.path.join(STAGE, a.nombre)
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src[a.nombre], dst)
    for raiz, _, archivos in os.walk(dst):
        for x in archivos:
            p = os.path.join(raiz, x)
            if x.endswith((".md", ".py", ".json", ".txt", ".csv", ".yaml", ".yml")):
                with open(p, "rb") as f:
                    b = f.read()
                with open(p, "wb") as f:
                    f.write(b.replace(b"\r\n", b"\n"))
    print(dst)
    os.system(f"grep -rn 'Ernesto\\|Claude' {dst} | cut -c1-220")


def cmd_publicar(a):
    cfg = cargar("config.json", {})
    src = skills_origen(cfg)
    dst = os.path.join(STAGE, a.nombre)
    if not os.path.isfile(os.path.join(dst, "SKILL.md")):
        sys.exit(f"ERROR: primero ejecuta 'preparar {a.nombre}'.")
    restos = [l for l in os.popen(f"grep -rn 'Ernesto' {dst}").read().splitlines()]
    if restos and not a.forzar:
        sys.exit("ERROR: la versión pública aún nombra a Ernesto:\n" + "\n".join(restos))
    zp = os.path.join(ZIPS, a.nombre + ".zip")
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for raiz, _, archivos in sorted(os.walk(dst)):
            for x in sorted(archivos):
                p = os.path.join(raiz, x)
                z.write(p, os.path.join(a.nombre, os.path.relpath(p, dst)))
    html, m, data = leer_data()
    ficha = next((e for e in data if e.get("n") == a.nombre), None)
    if ficha is None:
        ficha = {"n": a.nombre, "g": "propias", "s": a.s or "Otras herramientas propias",
                 "d": a.d, "o": "cuenta", "u": f"skills/{a.nombre}.zip"}
        mismos = [i for i, e in enumerate(data) if e.get("g") == "propias" and e.get("s") == ficha["s"]]
        if not mismos:
            mismos = [i for i, e in enumerate(data) if e.get("g") == "propias"] or [len(data) - 1]
        pos = next((i for i in mismos if data[i]["n"] > a.nombre), mismos[-1] + 1)
        data.insert(pos, ficha)
    else:
        if a.s:
            ficha["s"] = a.s
        if a.d:
            ficha["d"] = a.d
        ficha["u"] = f"skills/{a.nombre}.zip"
    if a.p:
        ficha["p"], ficha["po"] = a.p, a.po
    if not ficha.get("d"):
        sys.exit("ERROR: falta la descripción corta (--d).")
    nuevo = "const DATA = " + json.dumps(data, ensure_ascii=False) + ";\n"
    html = html[:m.start()] + nuevo + html[m.end():]
    with open(PAGE, "w", encoding="utf-8") as f:
        f.write(html)
    estado = cargar("estado.json", {})
    if a.plugin:
        if ficha.get("o") == "cuenta":
            ficha["o"] = a.plugin
            html, m, data = leer_data()  # vuelve a escribir con el origen correcto
            for e in data:
                if e.get("n") == a.nombre:
                    e["o"] = a.plugin
            html = html[:m.start()] + "const DATA = " + json.dumps(data, ensure_ascii=False) + ";\n" + html[m.end():]
            with open(PAGE, "w", encoding="utf-8") as f:
                f.write(html)
        estado[f"plugin:{a.plugin}/{a.nombre}"] = huella(os.path.join(plugins_origen()[a.plugin]["carpeta"], "skills", a.nombre))
    elif a.nombre in src:
        estado[a.nombre] = huella(src[a.nombre])
    guardar("estado.json", estado)
    print(f"OK: {zp} y ficha actualizados")


def cmd_publicar_plugin(a):
    plugs = plugins_origen()
    if a.plugin not in plugs:
        sys.exit(f"ERROR: el plugin {a.plugin} no está en la cuenta.")
    dst = os.path.join(STAGE_PLUGINS, a.plugin)
    if not os.path.isfile(os.path.join(dst, ".claude-plugin", "plugin.json")):
        sys.exit(f"ERROR: primero ejecuta 'preparar --plugin {a.plugin}'.")
    zp = os.path.join(ZIPS, a.plugin + ".plugin")
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for raiz, dirs, archivos in os.walk(dst):
            dirs[:] = sorted(d for d in dirs if d not in NO_COPIAR)
            for x in sorted(archivos):
                p = os.path.join(raiz, x)
                z.write(p, os.path.relpath(p, dst))
    html, m, data = leer_data()
    ficha = next((e for e in data if e.get("n") == a.plugin), None)
    if ficha is None:
        if not a.d:
            sys.exit("ERROR: falta la descripción corta (--d).")
        ficha = {"n": a.plugin, "g": "propias", "s": a.s or "Redes de agentes", "d": a.d, "o": a.plugin}
        mismos = [i for i, e in enumerate(data) if e.get("g") == "propias" and e.get("s") == ficha["s"]]
        pos = (mismos[-1] + 1) if mismos else next((i + 1 for i, e in enumerate(data) if e.get("n") == "sa-lomloe"), 0)
        data.insert(pos, ficha)
    else:
        if a.s:
            ficha["s"] = a.s
        if a.d:
            ficha["d"] = a.d
    ficha["u"] = f"skills/{a.plugin}.plugin"
    esquema = os.path.join("images", "esquemas", a.plugin + ".webp")
    if os.path.exists(os.path.join(REPO, esquema)):
        ficha["e"] = esquema
    if a.p:
        ficha["p"], ficha["po"] = a.p, a.po
    html = html[:m.start()] + "const DATA = " + json.dumps(data, ensure_ascii=False) + ";\n" + html[m.end():]
    with open(PAGE, "w", encoding="utf-8") as f:
        f.write(html)
    estado = cargar("estado.json", {})
    estado["plugin:" + a.plugin] = huella(plugs[a.plugin]["carpeta"])
    guardar("estado.json", estado)
    print(f"OK: {zp} y ficha actualizados" + ("" if "e" in ficha else " (AVISO: sin esquema)"))


def cmd_marcar(a):
    estado = cargar("estado.json", {})
    if a.plugin:
        base = plugins_origen()[a.plugin]["carpeta"]
        if not a.nombres:
            estado["plugin:" + a.plugin] = huella(base)
        for n in a.nombres:
            estado[f"plugin:{a.plugin}/{n}"] = huella(os.path.join(base, "skills", n))
        guardar("estado.json", estado)
        print("OK")
        return
    cfg = cargar("config.json", {})
    src = skills_origen(cfg)
    for n in a.nombres:
        estado[n] = huella(src[n])
    guardar("estado.json", estado)
    print("OK")


ap = argparse.ArgumentParser()
sp = ap.add_subparsers(dest="cmd", required=True)
sp.add_parser("detectar").set_defaults(f=cmd_detectar)
p = sp.add_parser("preparar"); p.add_argument("nombre", nargs="?"); p.add_argument("--plugin"); p.set_defaults(f=cmd_preparar)
p = sp.add_parser("publicar"); p.add_argument("nombre"); p.add_argument("--s"); p.add_argument("--d")
p.add_argument("--p"); p.add_argument("--po", type=int, default=0); p.add_argument("--plugin")
p.add_argument("--forzar", action="store_true"); p.set_defaults(f=cmd_publicar)
p = sp.add_parser("publicar-plugin"); p.add_argument("plugin"); p.add_argument("--s"); p.add_argument("--d")
p.add_argument("--p"); p.add_argument("--po", type=int, default=0); p.set_defaults(f=cmd_publicar_plugin)
p = sp.add_parser("marcar"); p.add_argument("nombres", nargs="*"); p.add_argument("--plugin"); p.set_defaults(f=cmd_marcar)
a = ap.parse_args()
a.f(a)
