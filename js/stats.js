/**
 * Statistiques : enregistrement des reponses dans le LocalStorage et ecran
 * de precision par caractere.
 */
(function (App) {
  "use strict";

  const { els } = App;
  const STORAGE_KEY = "hangul_stats";

  // ===== STOCKAGE =====
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return { chars: {}, bestStreak: 0 };
  }

  function save(stats) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch (e) { /* ignore */ }
  }

  // Enregistre une reponse ; `streak` est la serie en cours apres cette reponse
  function recordAnswer(char, correct, streak) {
    const stats = load();
    if (!stats.chars[char]) {
      stats.chars[char] = { correct: 0, total: 0 };
    }
    stats.chars[char].total++;
    if (correct) stats.chars[char].correct++;
    if (streak > stats.bestStreak) stats.bestStreak = streak;
    save(stats);
  }

  // Retire des statistiques une reponse fausse enregistree (essai annule).
  function cancelWrongAnswer(char) {
    const stats = load();
    const c = stats.chars[char];
    if (!c) return;
    c.total = Math.max(0, c.total - 1);
    if (c.total === 0) delete stats.chars[char];
    save(stats);
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY);
  }

  // ===== ECRAN STATISTIQUES =====
  function render() {
    const stats = load();
    const allChars = stats.chars;
    const entries = Object.entries(allChars);
    let totalQ = 0, totalCorrect = 0;

    entries.forEach(([, data]) => {
      totalQ += data.total;
      totalCorrect += data.correct;
    });

    els.statTotal.textContent = totalQ;
    els.statAccuracy.textContent = totalQ > 0
      ? Math.round((totalCorrect / totalQ) * 100) + "%"
      : "0%";
    els.statBestStreak.textContent = stats.bestStreak || 0;

    // Per-character stats
    if (entries.length === 0) {
      els.charStatsGrid.innerHTML = '<p style="color:#888;grid-column:1/-1;text-align:center;">Aucune donnee pour le moment. Jouez pour voir vos statistiques !</p>';
      return;
    }

    // Sort: worst accuracy first
    const sorted = entries.sort((a, b) => {
      const pctA = a[1].total > 0 ? a[1].correct / a[1].total : 0;
      const pctB = b[1].total > 0 ? b[1].correct / b[1].total : 0;
      return pctA - pctB;
    });

    els.charStatsGrid.innerHTML = sorted
      .map(([char, data]) => {
        const pct = data.total > 0 ? Math.round((data.correct / data.total) * 100) : 0;
        let cls = "bad";
        if (pct >= 80) cls = "good";
        else if (pct >= 50) cls = "medium";
        return '<div class="char-stat-card ' + cls + '">' +
          '<div class="char-stat-char">' + char + '</div>' +
          '<div class="char-stat-pct">' + pct + '%</div>' +
          '<div class="char-stat-count">' + data.correct + '/' + data.total + '</div>' +
          '</div>';
      })
      .join("");
  }

  function init() {
    els.btnResetStats.addEventListener("click", () => {
      if (confirm("Reinitialiser toutes les statistiques ?")) {
        reset();
        render();
      }
    });
  }

  App.Stats = { init, recordAnswer, cancelWrongAnswer, render };
})(window.App = window.App || {});
