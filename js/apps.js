/* Galería de apps: buscador, filtros (materia, curso, autoría) y QR para proyectar */
(() => {
  const grid = document.getElementById("apps-grid");
  if (!grid) return;
  const cards = [...grid.querySelectorAll(".app-card")];
  const search = document.getElementById("apps-search");
  const status = document.getElementById("apps-status");
  const empty = document.getElementById("apps-empty");
  const groups = ["m", "c", "own"];
  const state = { m: "", c: "", own: "", q: "" };
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  cards.forEach((c) => (c._text = norm(c.dataset.search)));

  function apply(updateUrl = true) {
    const q = norm(state.q.trim());
    let shown = 0;
    cards.forEach((card) => {
      const ok =
        (!state.m || card.dataset.m === state.m) &&
        (!state.c || card.dataset.c.split(" ").includes(state.c)) &&
        (!state.own || card.dataset.own === state.own) &&
        (!q || q.split(/\s+/).every((w) => card._text.includes(w)));
      card.hidden = !ok;
      if (ok) shown++;
    });
    groups.forEach((g) =>
      document.querySelectorAll(`[data-${g}]`).forEach((b) => {
        if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b.dataset[g] === state[g]));
      })
    );
    const filtered = state.m || state.c || state.own || q;
    status.textContent = filtered
      ? `${shown} de ${cards.length} apps`
      : `${cards.length} apps`;
    empty.hidden = shown !== 0;
    if (updateUrl) {
      const p = new URLSearchParams();
      if (state.m) p.set("materia", state.m);
      if (state.c) p.set("curso", state.c);
      if (state.own) p.set("autoria", state.own === "1" ? "mias" : "otros");
      const qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
  }

  document.querySelectorAll(".apps-filter .chip").forEach((btn) =>
    btn.addEventListener("click", () => {
      const g = groups.find((k) => k in btn.dataset);
      state[g] = btn.dataset[g];
      apply();
    })
  );
  search.addEventListener("input", () => {
    state.q = search.value;
    apply(false);
  });
  document.getElementById("apps-reset").addEventListener("click", () => {
    Object.assign(state, { m: "", c: "", own: "", q: "" });
    search.value = "";
    apply();
  });

  // Enlaces directos: ?materia=qui&curso=34&autoria=mias
  const p = new URLSearchParams(location.search);
  if (p.get("materia")) state.m = p.get("materia");
  if (p.get("curso")) state.c = p.get("curso");
  if (p.get("autoria")) state.own = p.get("autoria") === "otros" ? "0" : "1";
  if (p.get("q")) search.value = state.q = p.get("q");
  apply(false);

  // ---------- QR para proyectar en clase ----------
  const dialog = document.getElementById("qr-dialog");
  const box = document.getElementById("qr-code");
  const title = document.getElementById("qr-title");
  const urlText = document.getElementById("qr-url");
  const openLink = document.getElementById("qr-open");
  const copyBtn = document.getElementById("qr-copy");
  let libReady = null;
  const loadLib = () =>
    (libReady ||= new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = "js/vendor/qrcode.js";
      s.onload = ok;
      s.onerror = ko;
      document.head.appendChild(s);
    }));

  grid.addEventListener("click", async (e) => {
    const btn = e.target.closest(".app-qr");
    if (!btn) return;
    const url = btn.dataset.url;
    title.textContent = btn.dataset.title;
    urlText.textContent = url.replace(/^https?:\/\//, "");
    openLink.href = url;
    copyBtn.textContent = "Copiar enlace";
    box.innerHTML = "";
    dialog.showModal();
    try {
      await loadLib();
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
      box.querySelector("svg").setAttribute("role", "img");
      box.querySelector("svg").setAttribute("aria-label", "Código QR de " + btn.dataset.title);
    } catch {
      box.textContent = "No se ha podido generar el QR. Copia el enlace.";
    }
  });
  dialog.querySelector(".qr-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(openLink.href);
      copyBtn.textContent = "¡Copiado!";
    } catch {
      copyBtn.textContent = "Cópialo de arriba";
    }
  });
})();
