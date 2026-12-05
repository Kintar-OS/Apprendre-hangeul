/**
 * Application "Apprendre le Hangeul" — point d'entree.
 * Initialise chaque module une fois le DOM pret.
 */
(function (App) {
  "use strict";

  function init() {
    App.Speech.init();
    App.Voice.init();
    App.Keyboard.init();
    App.Stats.init();
    App.Reference.init();
    App.Navigation.init();
    App.Game.init();
    App.Navigation.show("home");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window.App = window.App || {});
