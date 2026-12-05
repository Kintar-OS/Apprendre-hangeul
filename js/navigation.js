/**
 * Navigation entre les ecrans (accueil, jeu, reference, statistiques).
 */
(function (App) {
  "use strict";

  const { $, els } = App;
  let currentScreen = "home";

  function show(name) {
    ["home", "game", "reference", "stats"].forEach((s) => {
      const el = $("screen-" + s);
      el.classList.remove("active");
    });
    $("screen-" + name).classList.add("active");
    currentScreen = name;

    // Back button
    if (name === "home") {
      els.btnBack.classList.add("hidden");
    } else {
      els.btnBack.classList.remove("hidden");
    }

    // Refresh data for screens
    if (name === "reference") App.Reference.build();
    if (name === "stats") App.Stats.render();

    window.scrollTo(0, 0);
  }

  function init() {
    els.btnBack.addEventListener("click", () => show("home"));
    els.btnReference.addEventListener("click", () => show("reference"));
    els.btnStats.addEventListener("click", () => show("stats"));
  }

  App.Navigation = {
    init,
    show,
    current: () => currentScreen,
  };
})(window.App = window.App || {});
