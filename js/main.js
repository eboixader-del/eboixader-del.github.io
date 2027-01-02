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

// Formulario de contacto: envía el mensaje con Web3Forms (servicio gratuito para
// webs estáticas) y lo entrega en el correo con el que se creó la clave, sin salir de la página.
// Si falta la clave o el envío falla, ofrece abrir el programa de correo (mailto).
const WEB3FORMS_KEY = "fe6b3fd6-5812-476f-9e88-1a942300bd90"; // «Access Key» de Web3Forms (es pública por diseño)
const CONTACT_EMAIL = "ernesto@fundacionflors.es";
const contactForm = document.getElementById("contact-form");
if (contactForm) {
  const status = document.getElementById("form-status");
  const button = contactForm.querySelector('button[type="submit"]');
  const buttonText = button ? button.textContent : "";

  // Trampa antispam (honeypot): una casilla invisible que solo marcan los robots.
  const trap = document.createElement("div");
  trap.className = "field-trap";
  trap.setAttribute("aria-hidden", "true");
  trap.innerHTML =
    '<label>No marcar <input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label>';
  contactForm.appendChild(trap);

  const setStatus = (html, kind) => {
    if (!status) return;
    status.innerHTML = html;
    status.className = "form-status" + (kind ? " form-status--" + kind : "");
  };

  const mailtoHref = (name, email, message) => {
    const subject = encodeURIComponent(`Contacto desde la web — ${name || "Sin nombre"}`);
    const body = encodeURIComponent(`${message}\n\n—\n${name}\n${email}`);
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  };

  contactForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = contactForm.name.value.trim();
    const email = contactForm.email.value.trim();
    const message = contactForm.message.value.trim();
    const mailto = mailtoHref(name, email, message);

    // Sin clave todavía: se mantiene el comportamiento anterior (abrir el correo).
    if (!WEB3FORMS_KEY) {
      window.location.href = mailto;
      setStatus("Abriendo tu programa de correo…");
      return;
    }

    // Un robot ha marcado la trampa: se finge éxito y no se envía nada.
    if (contactForm.botcheck && contactForm.botcheck.checked) {
      contactForm.reset();
      setStatus("¡Gracias! Tu mensaje se ha enviado.", "ok");
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = "Enviando…";
    }
    setStatus("");

    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject: `Contacto desde la web — ${name || "Sin nombre"}`,
          from_name: "Web Eboixader",
          name: name || "(sin nombre)",
          email,
          replyto: email,
          message,
          pagina: location.href,
          botcheck: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || res.status);
      contactForm.reset();
      setStatus(
        "¡Gracias! Tu mensaje se ha enviado. Te contestaré lo antes posible.",
        "ok"
      );
    } catch (err) {
      setStatus(
        `No se ha podido enviar el mensaje. <a href="${mailto}">Envíalo desde tu correo</a> ` +
          `(se abrirá ya rellenado) o escribe a ${CONTACT_EMAIL}.`,
        "error"
      );
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = buttonText;
      }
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

// Contador: apunta en GoatCounter cada app de eboixader.github.io que se abre
// desde la web (esas apps están en otra cuenta y no llevan contador propio)
(() => {
  // Estas apps ya se publican en esta web, pero se siguen contando igual
  const APPS = ["eboixader.github.io/", "eboixader-del.github.io/tiroparabolico/", "eboixader-del.github.io/visualizadormol/", "eboixader-del.github.io/tressegundosantes/"]
    .map((u) => `a[href^="https://${u}"]`).join(",");
  const contar = (e) => {
    if (e.type === "auxclick" && e.button !== 1) return; // solo clic central
    const enlace = e.target.closest && e.target.closest(APPS);
    if (!enlace || !window.goatcounter || !window.goatcounter.count) return;
    const app = new URL(enlace.href).pathname.split("/")[1];
    if (!app) return;
    const ficha = enlace.closest(".app-card");
    const nombre = (ficha && ficha.querySelector("h3")) || document.getElementById("qr-title");
    const texto = ficha || enlace.id === "qr-open" ? nombre : enlace.querySelector("strong") || enlace;
    window.goatcounter.count({
      event: true,
      path: "app-" + app,
      title: "App: " + ((texto && texto.textContent.trim()) || app),
    });
  };
  document.addEventListener("click", contar, true);
  document.addEventListener("auxclick", contar, true);
})();
