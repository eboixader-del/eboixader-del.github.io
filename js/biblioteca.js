// Biblioteca de recursos: abrir libros (temas), buscar y filtrar capítulos (recursos)
(() => {
  const shelf = document.querySelector(".bookshelf");
  if (!shelf) return;

  const books = [...shelf.querySelectorAll(".book")];
  const search = document.getElementById("library-search");
  const status = document.getElementById("library-status");
  const chips = [...document.querySelectorAll(".chip")];
  let activeType = "";
  let lastBook = null;

  const norm = (txt) =>
    txt.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  // Guardamos el texto de cada capítulo una sola vez
  document.querySelectorAll(".chapter").forEach((ch) => {
    ch.dataset.text = norm(ch.textContent);
  });

  const dialogFor = (book) => document.getElementById(`libro-${book.dataset.book}`);

  // ---------- Abrir y cerrar libros ----------
  function openBook(book) {
    const dialog = dialogFor(book);
    if (!dialog || dialog.open) return;
    lastBook = book;
    dialog.showModal();
    dialog.querySelector(".book-pages").scrollTop = 0;
    history.replaceState(null, "", `#libro-${book.dataset.book}`);
  }

  books.forEach((book) => book.addEventListener("click", () => openBook(book)));

  document.querySelectorAll(".book-dialog").forEach((dialog) => {
    dialog.querySelector(".book-close").addEventListener("click", () => dialog.close());
    // Cerrar al pulsar fuera del libro
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      history.replaceState(null, "", location.pathname + location.search);
      if (lastBook) lastBook.focus();
    });
  });

  // ---------- Buscar y filtrar ----------
  function applyFilters() {
    const q = norm(search.value.trim());
    const filtering = q !== "" || activeType !== "";
    let total = 0;
    let booksWithHits = 0;

    books.forEach((book) => {
      const dialog = dialogFor(book);
      let hits = 0;

      dialog.querySelectorAll(".book-part").forEach((part) => {
        let partHits = 0;
        part.querySelectorAll(".chapter").forEach((ch) => {
          const okType = !activeType || ch.dataset.type === activeType;
          const okText = !q || ch.dataset.text.includes(q);
          const ok = okType && okText;
          ch.classList.toggle("is-hidden", filtering && !ok);
          ch.classList.toggle("is-hit", q !== "" && ok);
          if (ok) partHits++;
        });
        part.classList.toggle("is-hidden", filtering && partHits === 0);
        hits += partHits;
      });

      let badge = book.querySelector(".match-badge");
      if (filtering && hits > 0) {
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "match-badge";
          badge.setAttribute("aria-hidden", "true");
          book.appendChild(badge);
        }
        badge.textContent = hits;
      } else if (badge) {
        badge.remove();
      }

      book.classList.toggle("is-dim", filtering && hits === 0);
      book.classList.toggle("is-match", filtering && hits > 0);
      book.disabled = filtering && hits === 0;
      total += hits;
      if (hits) booksWithHits++;
    });

    if (!filtering) {
      status.textContent = "";
    } else if (total === 0) {
      status.textContent = "No hay ningún recurso que coincida. Prueba con otra palabra.";
    } else {
      status.textContent = `${total} ${total === 1 ? "recurso" : "recursos"} en ${booksWithHits} ${
        booksWithHits === 1 ? "libro" : "libros"
      }. Abre un libro resaltado para verlos.`;
    }
  }

  search.addEventListener("input", applyFilters);

  function setType(type) {
    activeType = type;
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.filter === type)));
    applyFilters();
  }

  chips.forEach((chip) => chip.addEventListener("click", () => setType(chip.dataset.filter)));

  // ---------- Enlaces directos ----------
  // #libro-genetica abre ese libro; las anclas antiguas (#apps, #comics…) activan el filtro
  const legacy = {
    breakouts: "breakout",
    pruebas: "prueba",
    otras: "actividad",
    "otras-fisica": "actividad",
    "otras-quimica": "actividad",
    comics: "comic",
    apps: "app",
  };
  const hash = location.hash.slice(1);
  if (hash.startsWith("libro-")) {
    const book = books.find((b) => `libro-${b.dataset.book}` === hash);
    if (book) openBook(book);
  } else if (legacy[hash]) {
    setType(legacy[hash]);
    document.getElementById("biblioteca").scrollIntoView();
  }
})();
