#!/usr/bin/env node
// Dibuja el esquema de funcionamiento de un plugin a partir de _sync/esquemas/NOMBRE.json
// y lo guarda en images/esquemas/NOMBRE.webp (para la página «Mis skills de IA»).
//
// Uso, desde la raíz del repositorio:
//   node _sync/esquema_plugin.js NOMBRE
//
// Formato de la ficha JSON: ver _sync/esquemas/LEEME.md.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const REPO = path.dirname(__dirname);
const nombre = process.argv[2];
if (!nombre) { console.error("Uso: node _sync/esquema_plugin.js NOMBRE"); process.exit(1); }
const fichaRuta = path.join(REPO, "_sync", "esquemas", nombre + ".json");
if (!fs.existsSync(fichaRuta)) { console.error("ERROR: falta " + fichaRuta); process.exit(1); }
const F = JSON.parse(fs.readFileSync(fichaRuta, "utf8"));
const salida = path.join(REPO, "images", "esquemas", nombre + ".webp");

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fuente = (fam, f, peso) => `@font-face{font-family:"${fam}";src:url("file://${path.join(REPO, "_sync", "fuentes", f)}") format("woff2");font-weight:${peso};font-display:block}`;

const flecha = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h12M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const flechaAbajo = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v13M6 12l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const rombo = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5 18.5 10 10 18.5 1.5 10z" fill="currentColor"/><path d="M6.6 10.2l2.2 2.2 4.6-4.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const check = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M5.8 10.3l2.8 2.8 5.6-6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let n = 0;
const paso = p => {
  n++;
  return `<div class="paso${p.opcional ? " opc" : ""}">
    <div class="pcab"><span class="num">${n}</span><b>${esc(p.agente)}</b>${p.opcional ? `<span class="tag">Si hace falta</span>` : ""}</div>
    <p>${esc(p.texto)}</p>
    ${p.decide ? `<div class="decide">${rombo}<span><b>Decides tú:</b> ${esc(p.decide)}</span></div>` : ""}
  </div>`;
};
const fases = F.fases.map((f, i) => `<section class="fase${f.opcional ? " opc" : ""}">
    <div class="fcab"><span class="fnum">${String.fromCharCode(65 + i)}</span><div><h3>${esc(f.titulo)}</h3><small>${esc(f.sub)}</small></div></div>
    <div class="pasos">${f.pasos.map(paso).join(`<div class="baja">${flechaAbajo}</div>`)}</div>
    ${i < F.fases.length - 1 ? `<div class="sigue">${flecha}</div>` : ""}
  </section>`).join("");
const lista = (bloque, icono, clase) => `<div class="caja ${clase}"><h4>${esc(bloque.titulo)}</h4><ul>${bloque.items.map(t => `<li>${icono}<span>${esc(t)}</span></li>`).join("")}</ul></div>`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
${fuente("Bricolage Grotesque", "bricolage-grotesque-latin-700-normal.woff2", 700)}
${fuente("Bricolage Grotesque", "bricolage-grotesque-latin-800-normal.woff2", 800)}
${fuente("IBM Plex Sans", "ibm-plex-sans-latin-400-normal.woff2", 400)}
${fuente("IBM Plex Sans", "ibm-plex-sans-latin-500-normal.woff2", 500)}
${fuente("IBM Plex Sans", "ibm-plex-sans-latin-600-normal.woff2", 600)}
${fuente("IBM Plex Mono", "ibm-plex-mono-latin-500-normal.woff2", 500)}
:root{--bg:#f2f5f4;--card:#fff;--ink:#14262a;--muted:#4d6662;--line:#d5e0dd;--band:#10282b;--band2:#183539;--bink:#eef6f4;--bmut:#b9cfcb;--eye:#8fd9cc;
 --teal:#1f9e8c;--tealI:#0f6e63;--coral:#e8664a;--coralI:#b8432a;--indigo:#5b63d6;--indigoI:#3e45b0;--gold:#d99a1c;--goldI:#8a5d00;
 --d:"Bricolage Grotesque",sans-serif;--b:"IBM Plex Sans",sans-serif;--m:"IBM Plex Mono",monospace}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);font:16px/1.45 var(--b);color:var(--ink);width:1600px}
#lienzo{width:1600px;background:var(--bg)}
svg{display:block}
header{background:var(--band);color:var(--bink);padding:44px 56px 40px;display:grid;grid-template-columns:1fr auto;gap:12px 40px;align-items:end}
.eye{grid-column:1/-1;font:500 14px/1 var(--m);letter-spacing:.12em;text-transform:uppercase;color:var(--eye)}
h1{font:800 54px/1.02 var(--d);letter-spacing:-.02em}
.lema{grid-column:1;font-size:19px;color:var(--bmut);max-width:70ch}
.datos{grid-column:2;grid-row:2/4;display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.datos span{background:var(--band2);border-left:4px solid var(--teal);padding:8px 14px;border-radius:8px;font:500 15px var(--b);color:var(--bink)}
main{padding:34px 56px 40px;display:grid;gap:0}
.arriba{display:grid;grid-template-columns:330px 112px 1fr;align-items:stretch}
.tu{background:var(--card);border:2px solid var(--coral);border-radius:16px;padding:18px 22px;display:grid;gap:6px;align-content:start}
.tu h2,.coord h2{font:800 25px/1.1 var(--d)}
.tu h2{color:var(--coralI)}
.tu p{font-size:15px;color:var(--muted)}
.ida{display:grid;align-content:center;justify-items:center;gap:2px;color:var(--muted);font:500 11px var(--m);text-transform:uppercase;letter-spacing:.06em}
.ida svg{width:40px;height:40px;color:var(--coral)}
.ida svg.v{transform:scaleX(-1);color:var(--teal)}
.coord{background:var(--tealI);color:#fff;border-radius:16px;padding:18px 24px;display:grid;grid-template-columns:auto 1fr;gap:4px 18px;align-items:center}
.coord .ico{grid-row:1/3;width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.16);display:grid;place-items:center}
.coord .ico svg{width:32px;height:32px}
.coord p{font-size:16px;color:#d8f1ec}
.reparte{display:grid;grid-template-columns:repeat(${F.fases.length},1fr);gap:44px;height:34px}
.reparte span{border-left:2px dashed var(--teal);margin-left:50%;height:100%}
.reparte span:first-child{visibility:hidden}
.fases{display:grid;grid-template-columns:repeat(${F.fases.length},1fr);gap:44px;align-items:stretch}
.fase{position:relative;background:#e6eeec;border-radius:18px;padding:16px 14px 18px;display:grid;grid-template-rows:auto 1fr;gap:14px}
.fase.opc{background:transparent;border:2px dashed #b4c7c3}
.fcab{display:flex;gap:12px;align-items:center;padding:2px 4px}
.fnum{flex:none;width:38px;height:38px;border-radius:10px;background:var(--band);color:var(--eye);display:grid;place-items:center;font:800 19px var(--d)}
.fcab h3{font:800 22px/1.1 var(--d)}
.fcab small{display:block;font-size:14px;line-height:1.3;color:var(--muted)}
.pasos{display:flex;flex-direction:column;justify-content:flex-start}
.paso{background:var(--card);border:1px solid var(--line);border-top:5px solid var(--teal);border-radius:12px;padding:12px 14px 13px;display:grid;gap:6px;box-shadow:0 3px 10px rgba(16,40,43,.06)}
.paso.opc{border-style:dashed;border-top-style:solid;border-top-color:#8aa9a3}
.pcab{display:flex;align-items:center;gap:9px}
.num{flex:none;width:26px;height:26px;border-radius:50%;background:var(--teal);color:#fff;display:grid;place-items:center;font:700 13px var(--m)}
.paso.opc .num{background:#8aa9a3}
.pcab b{font:700 18px/1.15 var(--d)}
.tag{margin-left:auto;font:500 11px var(--m);text-transform:uppercase;letter-spacing:.05em;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:3px 8px;white-space:nowrap}
.paso p{font-size:14.5px;color:var(--muted)}
.decide{display:flex;gap:8px;align-items:flex-start;background:#fdeee9;border-radius:9px;padding:8px 10px;font-size:14px;color:#6d2615}
.decide svg{flex:none;width:19px;height:19px;color:var(--coral);margin-top:1px}
.decide b{color:var(--coralI)}
.baja{display:grid;place-items:center;height:26px;color:#8aa9a3}
.baja svg{width:22px;height:22px}
.sigue{position:absolute;right:-41px;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:50%;background:var(--band);color:var(--eye);display:grid;place-items:center;z-index:2}
.sigue svg{width:22px;height:22px}
.leen{display:grid;grid-template-columns:repeat(${F.fases.length},1fr);gap:44px;height:30px}
.leen span{border-left:2px dashed var(--indigo);margin-left:50%;height:100%}
.exp{background:var(--indigoI);color:#fff;border-radius:16px;padding:18px 24px;display:grid;grid-template-columns:auto 1fr;gap:4px 18px;align-items:center}
.exp .ico{grid-row:1/3;width:52px;height:52px;border-radius:12px;background:rgba(255,255,255,.16);display:grid;place-items:center}
.exp .ico svg{width:28px;height:28px}
.exp h2{font:800 23px/1.1 var(--d)}
.exp p{font-size:16px;color:#e1e3ff;max-width:110ch}
.abajo{margin-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:22px}
.caja{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 24px;display:grid;gap:10px;align-content:start}
.caja h4{font:800 21px/1.1 var(--d)}
.caja ul{list-style:none;padding:0;display:grid;gap:8px}
.caja li{display:flex;gap:10px;align-items:flex-start;font-size:15.5px}
.caja li svg{flex:none;width:20px;height:20px;margin-top:2px}
.lleva{border-top:6px solid var(--gold)} .lleva li svg{color:var(--gold)}
.reglas{border-top:6px solid var(--coral)} .reglas li svg{color:var(--coral)}
.leyenda{margin-top:22px;display:flex;flex-wrap:wrap;gap:10px 26px;align-items:center;font-size:14px;color:var(--muted)}
.leyenda i{display:inline-block;vertical-align:-3px;margin-right:7px}
.l1{width:16px;height:16px;border-radius:50%;background:var(--teal)}
.l2{width:16px;height:16px;transform:rotate(45deg);background:var(--coral);border-radius:2px}
.l3{width:24px;height:16px;border:2px dashed #8aa9a3;border-radius:4px}
.firma{margin-left:auto;font:500 13px var(--m);color:var(--muted)}
</style></head><body><div id="lienzo">
<header>
  <div class="eye">Esquema de funcionamiento · Plugin</div>
  <h1>${esc(F.titulo)}</h1>
  <p class="lema">${esc(F.lema)}</p>
  <div class="datos">${(F.datos || []).map(d => `<span>${esc(d)}</span>`).join("")}</div>
</header>
<main>
  <div class="arriba">
    <div class="tu"><h2>${esc(F.docente.titulo)}</h2><p>${esc(F.docente.texto)}</p></div>
    <div class="ida">${flecha}<span>encargo</span><svg class="v" viewBox="0 0 24 24"><path d="M5 12h12M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>propuestas</span></div>
    <div class="coord"><div class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><circle cx="4.5" cy="5" r="2"/><circle cx="19.5" cy="5" r="2"/><circle cx="4.5" cy="19" r="2"/><circle cx="19.5" cy="19" r="2"/><path d="M6 6.4l3.7 3.4M18 6.4l-3.7 3.4M6 17.6l3.7-3.4M18 17.6l-3.7-3.4"/></svg></div><h2>${esc(F.coordinador.titulo)}</h2><p>${esc(F.coordinador.texto)}</p></div>
  </div>
  <div class="reparte">${F.fases.map(() => "<span></span>").join("")}</div>
  <div class="fases">${fases}</div>
  <div class="leen">${F.fases.map(() => "<span></span>").join("")}</div>
  <div class="exp"><div class="ico"><svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10l2 2.5h6.5A1.5 1.5 0 0 1 20 8v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M8 12.5h8M8 16h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg></div><h2>${esc(F.expediente.titulo)}</h2><p>${esc(F.expediente.texto)}</p></div>
  <div class="abajo">${lista(F.salida, check, "lleva")}${lista(F.reglas, rombo, "reglas")}</div>
  <div class="leyenda"><span><i class="l1"></i>Agente especialista, en orden</span><span><i class="l2"></i>El coordinador se detiene y decides tú</span><span><i class="l3"></i>Solo si hace falta</span><span class="firma">eboixader-del.github.io/mi-web · Mis skills de IA</span></div>
</main>
</div></body></html>`;

(async () => {
  const tmp = path.join(os.tmpdir(), "esquema-" + nombre + ".html");
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await p.goto("file://" + tmp);
  await p.evaluate(() => document.fonts.ready);
  const faltan = await p.evaluate(() => [...document.fonts].filter(f => f.status === "error").map(f => f.family + " " + f.weight));
  if (faltan.length) console.warn("AVISO: fuentes sin cargar:", faltan.join(", "));
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  const png = path.join(os.tmpdir(), "esquema-" + nombre + ".png");
  await (await p.$("#lienzo")).screenshot({ path: png });
  await b.close();
  // WebP: pesa mucho menos que el PNG y se ve igual de nítido.
  execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],'WEBP',quality=90,method=6)", png, salida]);
  console.log("OK: " + path.relative(REPO, salida) + " (" + Math.round(fs.statSync(salida).size / 1024) + " KB)");
})();
