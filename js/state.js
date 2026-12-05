/**
 * Etat de la manche en cours, partage entre les modules (jeu, micro, clavier).
 */
(function (App) {
  "use strict";

  App.state = {
    currentMode: null, // "hangul-to-fr" | "fr-to-hangul" | "ecoute" | "expert-pronounce" | "expert-fr-to-hangul" | "expert-ecoute"
    currentDifficulty: "debutant",
    pool: [],
    questions: [],
    currentQuestionIndex: 0,
    score: 0,
    streak: 0,
    answered: false,
    lastCorrectChar: null,
    // Memorises pour pouvoir annuler une reponse fausse (bouton "Reessayer")
    lastAnswerCorrect: false,
    streakBeforeAnswer: 0,
    feedbackSpeakTimer: null,
  };
})(window.App = window.App || {});
