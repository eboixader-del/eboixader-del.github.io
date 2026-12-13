/* Buscador de toda la web: recursos, apps, skills, GPTs, artículos y páginas.
   El índice (js/buscador-indice.json) se genera con _sync/indice_buscador.py
   y solo se descarga la primera vez que se abre el buscador. */
(() => {
  const script = document.currentScript;
  const ROOT = new URL("../", script ? script.src : location.href);
  const VERSION = (script && new URL(script.src).searchParams.get("v")) || "1";
  const GRUPOS = {
    recurso: "Recursos de aula",
    app: "Apps",
    articulo: "Artículos",
    skill: "Skills de IA",
    gpt: "GPTs y Gems",
    pagina: "Páginas",
  };
  const ICONOS = { recurso: "📚", app: "🎮", articulo: "✍️", skill: "🧠", gpt: "🤖", pagina: "📄" };
  const SUGERENCIAS = ["mol", "célula", "cinemática", "breakout", "evaluación", "DUA", "situación de aprendizaje", "cómic"];
  const POR_GRUPO = 5;
  // A igualdad de coincidencia, primero lo que más se usa en el aula
  const PRIORIDAD = { recurso: 2, app: 2, articulo: 2, gpt: 1 };

  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // Para comparar: sin acentos y con la puntuación convertida en espacios
  const plano = (s) => " " + norm(s).replace(/[^a-z0-9ñ]+/g, " ") + " ";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let indice = null;
  let cargando = null;
  let dialog, input, lista, estado;
  const abiertos = new Set();

  function cargar() {
    cargando ||= fetch(new URL("js/buscador-indice.json?v=" + VERSION, ROOT))
      .then((r) => r.json())
      .then((datos) => {
        indice = datos.map((e) => ({
          ...e,
          nt: plano(e.t),
          nc: plano(e.c),
          nd: plano(e.d),
          nx: plano(e.x || ""),
          href: /^https?:/.test(e.u) ? e.u : new URL(e.u, ROOT).href,
          externo: /^https?:/.test(e.u) && !e.u.startsWith(ROOT.origin),
        }));
      });
    return cargando;
  }

  function crear() {
    dialog = document.createElement("dialog");
    dialog.className = "search-dialog";
    dialog.setAttribute("aria-label", "Buscar en la web");
    dialog.innerHTML = `
      <div class="search-box">
        <div class="search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
          <input type="search" id="search-input" placeholder="Busca recursos, apps, skills, artículos…" autocomplete="off" spellcheck="false" aria-describedby="search-status" />
          <button type="button" class="search-close" >Cerrar</button>
        </div>
        <p class="search-status" id="search-status" role="status"></p>
        <div class="search-results" id="search-results"></div>
        <p class="search-foot"><span><kbd>↑</kbd><kbd>↓</kbd> moverte</span><span><kbd>Intro</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></p>
      </div>`;
    document.body.appendChild(dialog);
    input = dialog.querySelector("input");
    lista = dialog.querySelector("#search-results");
    estado = dialog.querySelector("#search-status");

    input.addEventListener("input", () => {
      abiertos.clear();
      pintar();
    });
    dialog.querySelector(".search-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
      const sug = e.target.closest("[data-sugerencia]");
      if (sug) {
        input.value = sug.dataset.sugerencia;
        pintar();
        input.focus();
      }
      const mas = e.target.closest("[data-mas]");
      if (mas) {
        abiertos.add(mas.dataset.mas);
        pintar();
        const primero = lista.querySelector(`[data-grupo="${mas.dataset.mas}"] li:nth-child(${POR_GRUPO + 1}) a`);
        if (primero) primero.focus();
      }
    });
    dialog.addEventListener("keydown", teclas);
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("search-open");
    });
  }

  // Cada palabra tiene que aparecer al principio de alguna palabra del resultado
  // (o, si tiene 4 letras o más, dentro del título).
  function puntuar(e, palabras, frase) {
    let total = 0;
    for (const w of palabras) {
      const ini = " " + w;
      let p = 0;
      if (e.nt.includes(ini)) p = 12;
      else if (w.length >= 4 && e.nt.includes(w)) p = 7;
      else if (e.nc.includes(ini)) p = 4;
      else if (e.nd.includes(ini)) p = 3;
      else if (e.nx.includes(ini)) p = 1;
      if (!p) return 0;
      total += p;
    }
    if (palabras.length > 1 && e.nt.includes(" " + frase)) total += 10;
    return total + (PRIORIDAD[e.k] || 0);
  }

  function resaltar(texto, palabras) {
    const n = norm(texto);
    const marcas = new Array(texto.length).fill(false);
    palabras.forEach((w) => {
      let i = n.indexOf(w);
      while (i > -1 && w) {
        for (let k = i; k < i + w.length; k++) marcas[k] = true;
        i = n.indexOf(w, i + 1);
      }
    });
    let out = "";
    let abierto = false;
    [...texto].forEach((ch, i) => {
      if (marcas[i] !== abierto) {
        out += abierto ? "</mark>" : "<mark>";
        abierto = marcas[i];
      }
      out += esc(ch);
    });
    return out + (abierto ? "</mark>" : "");
  }

  function pintar() {
    const q = norm(input.value.trim());
    if (!q) {
      estado.textContent = indice ? `${indice.length} cosas para buscar en la web` : "";
      lista.innerHTML = `<div class="search-empty"><p>Prueba con:</p><div class="search-suggestions">${SUGERENCIAS.map(
        (s) => `<button type="button" data-sugerencia="${esc(s)}">${esc(s)}</button>`
      ).join("")}</div></div>`;
      return;
    }
    if (!indice) {
      estado.textContent = "Cargando…";
      cargar().then(pintar);
      return;
    }
    const palabras = q.replace(/[^a-z0-9ñ]+/g, " ").split(" ").filter(Boolean);
    const hits = [];
    for (const e of indice) {
      const p = puntuar(e, palabras, palabras.join(" "));
      if (p) hits.push([p, e]);
    }
    hits.sort((a, b) => b[0] - a[0]);
    if (!hits.length) {
      estado.textContent = "Sin resultados";
      lista.innerHTML = `<div class="search-empty"><p>No hay nada con «${esc(input.value.trim())}». Prueba con otra palabra o con menos palabras.</p></div>`;
      return;
    }
    // Agrupar por tipo, con los grupos ordenados por su mejor resultado
    const grupos = new Map();
    hits.forEach(([p, e]) => {
      if (!grupos.has(e.k)) grupos.set(e.k, []);
      grupos.get(e.k).push(e);
    });
    estado.textContent = `${hits.length} resultado${hits.length === 1 ? "" : "s"}`;
    lista.innerHTML = [...grupos]
      .map(([k, items]) => {
        const visibles = abiertos.has(k) ? items : items.slice(0, POR_GRUPO);
        return `<section class="search-group" data-grupo="${k}">
          <h3>${GRUPOS[k] || k} <small>${items.length}</small></h3>
          <ul>${visibles
            .map(
              (e) => `<li><a href="${esc(e.href)}"${e.externo ? ' target="_blank" rel="noopener"' : ""}>
                <span class="search-icon" aria-hidden="true">${e.i || ICONOS[e.k] || "•"}</span>
                <span class="search-text"><strong>${resaltar(e.t, palabras)}</strong>
                <span class="search-context">${esc(e.c)}</span>
                ${e.d ? `<span class="search-desc">${resaltar(e.d, palabras)}</span>` : ""}</span>
                ${e.externo ? '<span class="search-ext" aria-hidden="true">↗</span><span class="visually-hidden"> (se abre en otra pestaña)</span>' : ""}
              </a></li>`
            )
            .join("")}</ul>
          ${items.length > visibles.length ? `<button type="button" class="search-more" data-mas="${k}">Ver los ${items.length}</button>` : ""}
        </section>`;
      })
      .join("");
  }

  function teclas(e) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const enlaces = [...lista.querySelectorAll("a, .search-more")];
    if (!enlaces.length) return;
    e.preventDefault();
    const i = enlaces.indexOf(document.activeElement);
    if (e.key === "ArrowDown") (enlaces[i + 1] || enlaces[0]).focus();
    else if (i <= 0) input.focus();
    else enlaces[i - 1].focus();
  }

  function abrir(texto) {
    if (!dialog) crear();
    if (typeof texto === "string") input.value = texto;
    document.documentElement.classList.add("search-open");
    dialog.showModal();
    input.focus();
    input.select();
    cargar().then(pintar);
    pintar();
  }

  window.abrirBuscador = abrir;

  // Atajos: Ctrl/Cmd + K, o «/» cuando no se está escribiendo
  document.addEventListener("keydown", (e) => {
    const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !escribiendo)) {
      e.preventDefault();
      if (!dialog || !dialog.open) abrir();
    }
  });

  // Enlace directo: cualquier página con ?buscar=palabra abre el buscador
  const pedido = new URLSearchParams(location.search).get("buscar");
  if (pedido) abrir(pedido);
})();
