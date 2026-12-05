/**
 * Acces au DOM : raccourcis de selection et references aux elements de la page.
 *
 * Tous les modules partagent l'espace de noms global `App`. Ce fichier est
 * charge en premier : les autres modules lisent App.$, App.$$ et App.els.
 */
(function (App) {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);

  App.$ = $;
  App.$$ = $$;

  App.els = {
    btnBack: $("btn-back"),
    appTitle: $("app-title"),
    screenHome: $("screen-home"),
    screenGame: $("screen-game"),
    screenReference: $("screen-reference"),
    screenStats: $("screen-stats"),
    difficulty: $("difficulty"),
    cardEcoute: $("card-ecoute"),
    ecouteWarning: $("ecoute-warning"),
    cardExpertPronounce: $("card-expert-pronounce"),
    expertPronounceWarning: $("expert-pronounce-warning"),
    cardExpertEcoute: $("card-expert-ecoute"),
    expertEcouteWarning: $("expert-ecoute-warning"),
    btnReference: $("btn-reference"),
    btnStats: $("btn-stats"),
    gameModeLabel: $("game-mode-label"),
    gameDifficultyLabel: $("game-difficulty-label"),
    scoreDisplay: $("score-display"),
    streakDisplay: $("streak-display"),
    progressFill: $("progress-fill"),
    questionZone: $("question-zone"),
    questionChar: $("question-char"),
    questionText: $("question-text"),
    btnListenQuestion: $("btn-listen-question"),
    answerInputZone: $("answer-input-zone"),
    answerInput: $("answer-input"),
    btnValidate: $("btn-validate"),
    answerQcmZone: $("answer-qcm-zone"),
    qcmGrid: $("qcm-grid"),
    answerSpeechZone: $("answer-speech-zone"),
    btnMic: $("btn-mic"),
    speechStatus: $("speech-status"),
    speechResult: $("speech-result"),
    answerHangulZone: $("answer-hangul-zone"),
    hangulInput: $("hangul-input"),
    hangulKeyboard: $("hangul-keyboard"),
    btnValidateHangul: $("btn-validate-hangul"),
    feedback: $("feedback"),
    feedbackIcon: $("feedback-icon"),
    feedbackText: $("feedback-text"),
    btnFeedbackListen: $("btn-feedback-listen"),
    btnNext: $("btn-next"),
    btnRetry: $("btn-retry"),
    roundEnd: $("round-end"),
    roundScore: $("round-score"),
    btnReplay: $("btn-replay"),
    btnHomeFromGame: $("btn-home-from-game"),
    refGrid: $("ref-grid"),
    statTotal: $("stat-total"),
    statAccuracy: $("stat-accuracy"),
    statBestStreak: $("stat-best-streak"),
    charStatsGrid: $("char-stats-grid"),
    btnResetStats: $("btn-reset-stats"),
  };
})(window.App = window.App || {});
