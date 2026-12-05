/**
 * Tableau de reference : tous les caracteres avec leur prononciation,
 * filtrables par categorie et ecoutables.
 */
(function (App) {
  "use strict";

  const { $$, els } = App;

  function getAllItems() {
    const d = HANGUL_DATA;
    return [...d.consonnes, ...d.voyelles, ...d.consonnesDoubles, ...d.voyellesComposees, ...d.syllabes];
  }

  function build(filter) {
    const all = getAllItems();
    const filtered = filter && filter !== "all"
      ? all.filter((it) => it.category === filter)
      : all;

    els.refGrid.innerHTML = filtered
      .map((it) => {
        const listenBtn = App.Speech.isAvailable()
          ? '<button class="ref-listen" data-char="' + it.char + '" aria-label="Ecouter">&#x1f50a;</button>'
          : "";
        return '<div class="ref-card">' +
          '<span class="ref-char">' + it.char + '</span>' +
          '<span class="ref-pron">' + it.pronFR + '</span>' +
          '<span class="ref-cat">' + it.category + '</span>' +
          listenBtn +
          '</div>';
      })
      .join("");

    // Listen buttons
    els.refGrid.querySelectorAll(".ref-listen").forEach((btn) => {
      btn.addEventListener("click", () => App.Speech.speak(btn.dataset.char));
    });
  }

  function init() {
    // Filtres par categorie
    $$(".btn-filter").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".btn-filter").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        build(btn.dataset.filter);
      });
    });
  }

  App.Reference = { init, build };
})(window.App = window.App || {});
