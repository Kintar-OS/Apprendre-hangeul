/**
 * Utilitaires generiques (sans dependance au DOM).
 */
(function (App) {
  "use strict";

  // Copie melangee d'un tableau (Fisher-Yates)
  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Minuscules, sans accents ni espaces autour
  function normalize(str) {
    return str
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
  }

  App.utils = { shuffle, normalize };
})(window.App = window.App || {});
