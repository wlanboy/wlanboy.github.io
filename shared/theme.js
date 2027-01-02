// Helles und dunkles Design für alle Seiten: Auswahl liegt in localStorage, Vorgabe ist dunkel.
// Direkt nach <body> einbinden, damit die Seite nicht erst im falschen Design erscheint.
// Die Stylesheets wählen die Farben per light-dark(), dieses Skript schaltet das Farbschema um.
(function () {
  "use strict";

  const style = document.createElement("style");
  style.textContent = `
    :root { color-scheme: dark; }
    :root:has(body.light), body.light { color-scheme: light; }
    /* Im Skript gezeichnete Diagramme haben feste dunkle Farben: Helligkeit umkehren, Farbton behalten. */
    body.light .diagram svg, body.light .diag svg, body.light [data-invert-light] {
      filter: invert(1) hue-rotate(180deg);
    }
    /* Vollflächige Themenkarten: die ganze Seite umkehren. */
    :root:has(body.light.invert-light), body.light.invert-light { color-scheme: dark; }
    html:has(body.light.invert-light) { filter: invert(1) hue-rotate(180deg); background: #000; }
    .theme-toggle {
      position: fixed; right: 1rem; bottom: 1rem; z-index: 1000;
      width: 2.6rem; height: 2.6rem; border-radius: 50%; cursor: pointer;
      font-size: 1.1rem; line-height: 1;
      background: light-dark(#ffffff, #1c1c28); color: light-dark(#0f172a, #f1f5f9);
      border: 1px solid light-dark(rgba(0,0,0,.18), rgba(255,255,255,.18));
      box-shadow: 0 2px 10px rgba(0,0,0,.25);
    }
    @media print { .theme-toggle { display: none; } }
  `;
  document.head.appendChild(style);

  const stored = () => localStorage.getItem("theme") === "light";
  const apply = () => document.body.classList.toggle("light", stored());

  function wire() {
    let button = document.getElementById("toggleTheme");
    if (!button && window.top === window) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "theme-toggle";
      button.textContent = "◐";
      button.title = "Theme wechseln";
      button.setAttribute("aria-label", "Theme wechseln");
      document.body.appendChild(button);
    }
    button?.addEventListener("click", () => {
      localStorage.setItem("theme", stored() ? "dark" : "light");
      apply();
    });
  }

  apply();
  window.addEventListener("storage", apply);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
