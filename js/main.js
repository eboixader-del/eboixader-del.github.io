// Menú móvil
const navToggle = document.querySelector(".nav-toggle");
const nav = document.querySelector(".nav");

if (navToggle && nav) {
  navToggle.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });

  // En móvil, tocar un elemento con submenú lo despliega en vez de navegar
  document.querySelectorAll(".nav-item").forEach((item) => {
    const link = item.querySelector(":scope > .nav-link");
    const submenu = item.querySelector(".submenu");
    if (!submenu || !link) return;

    link.addEventListener("click", (e) => {
      if (window.matchMedia("(max-width: 860px)").matches) {
        e.preventDefault();
        item.classList.toggle("is-open");
      }
    });
  });
}

// Año automático en el footer
const yearEl = document.getElementById("year");
if (yearEl) {
  yearEl.textContent = new Date().getFullYear();
}

// Formulario de contacto: como el sitio es estático, se abre el cliente de correo
// con los datos ya rellenados en lugar de enviarlos a un servidor.
const contactForm = document.getElementById("contact-form");
if (contactForm) {
  contactForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = contactForm.name.value.trim();
    const email = contactForm.email.value.trim();
    const message = contactForm.message.value.trim();
    const status = document.getElementById("form-status");

    const subject = encodeURIComponent(`Contacto desde la web — ${name || "Sin nombre"}`);
    const body = encodeURIComponent(`${message}\n\n—\n${name}\n${email}`);

    window.location.href = `mailto:ernesto@fundacionflors.es?subject=${subject}&body=${body}`;

    if (status) {
      status.textContent = "Abriendo tu programa de correo…";
    }
  });
}

// Buscador de toda la web: botón en la cabecera (la lógica está en js/buscador.js)
(() => {
  const header = document.querySelector(".site-header .container");
  const me = document.currentScript;
  if (!header || !me) return;
  const root = new URL("../", me.src);
  const V = "1";

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("css/buscador.css?v=" + V, root).href;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "search-toggle";
  btn.hidden = true;
  btn.setAttribute("aria-label", "Buscar en la web (Ctrl+K)");
  btn.title = "Buscar en la web (Ctrl+K)";
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg><span class="search-toggle-text">Buscar</span>';
  css.onload = () => (btn.hidden = false);
  document.head.appendChild(css);
  header.insertBefore(btn, header.querySelector(".nav-toggle"));

  const js = document.createElement("script");
  js.src = new URL("js/buscador.js?v=" + V, root).href;
  document.body.appendChild(js);

  btn.addEventListener("click", () => {
    if (window.abrirBuscador) window.abrirBuscador();
    else js.addEventListener("load", () => window.abrirBuscador());
  });
})();
