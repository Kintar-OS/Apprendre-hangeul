/**
 * Synthese vocale : lecture des caracteres avec la voix coreenne native du
 * navigateur (Web Speech Synthesis). Sans voix coreenne, les modes ecoute
 * sont desactives.
 */
(function (App) {
  "use strict";

  const { els } = App;
  const SPEECH_RATE = 0.8;

  let koreanVoice = null;
  let speechAvailable = false;

  function enableListening() {
    speechAvailable = true;
    els.cardEcoute.classList.remove("disabled");
    els.ecouteWarning.classList.add("hidden");
    els.cardExpertEcoute.classList.remove("disabled");
    els.expertEcouteWarning.classList.add("hidden");
  }

  function init() {
    if ("speechSynthesis" in window) {
      // Les voix arrivent parfois apres le chargement : on reessaie a chaque changement
      const findKoreanVoice = () => {
        const voices = speechSynthesis.getVoices();
        koreanVoice = voices.find((v) => v.lang.startsWith("ko"));
        if (koreanVoice) enableListening();
      };

      speechSynthesis.onvoiceschanged = findKoreanVoice;
      findKoreanVoice();
    }
  }

  function speak(text) {
    if (!speechAvailable || !koreanVoice) return;
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = koreanVoice;
    utter.lang = "ko-KR";
    utter.rate = SPEECH_RATE;
    speechSynthesis.speak(utter);
  }

  // Interrompt la lecture en cours
  function cancel() {
    if (speechAvailable) speechSynthesis.cancel();
  }

  App.Speech = {
    init,
    speak,
    cancel,
    isAvailable: () => speechAvailable,
  };
})(window.App = window.App || {});
