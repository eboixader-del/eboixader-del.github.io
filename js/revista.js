/* Reflexiones docentes: filtro por tema (enlazable con ?tema=ia) */
(() => {
  const grid = document.getElementById("revista-grid");
  const filtros = document.getElementById("revista-filtros");
  if (!grid || !filtros) return;
  const cards = [...grid.querySelectorAll(".revista-card")];
  const chips = [...filtros.querySelectorAll(".chip")];
  const status = document.getElementById("revista-status");
  const vacio = document.getElementById("revista-vacio");
  const nombres = Object.fromEntries(
    chips.map((c) => [c.dataset.tema, c.firstChild.textContent.trim()])
  );
  const temasValidos = chips.map((c) => c.dataset.tema);
  const textoInicial = status.textContent;

  function aplicar(tema, actualizarUrl = true) {
    if (!temasValidos.includes(tema)) tema = "";
    let tarjetas = 0;
    let articulos = 0;
    cards.forEach((card) => {
      const ok = !tema || card.dataset.temas.split(" ").includes(tema);
      card.hidden = !ok;
      if (ok) {
        tarjetas++;
        const partes = [...card.querySelectorAll(".revista-partes li")];
        articulos += partes.length
          ? partes.filter((li) => !tema || li.dataset.temas.split(" ").includes(tema)).length
          : 1;
      }
    });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.tema === tema)));
    grid.classList.toggle("is-filtrada", !!tema);
    status.textContent = tema
      ? `${articulos} ${articulos === 1 ? "artículo" : "artículos"} sobre ${nombres[tema]}`
      : textoInicial;
    vacio.hidden = tarjetas !== 0;
    if (actualizarUrl) {
      const p = new URLSearchParams(location.search);
      if (tema) p.set("tema", tema);
      else p.delete("tema");
      const qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
  }

  chips.forEach((c) => c.addEventListener("click", () => aplicar(c.dataset.tema)));
  filtros.hidden = false;
  aplicar(new URLSearchParams(location.search).get("tema") || "", false);
})();
