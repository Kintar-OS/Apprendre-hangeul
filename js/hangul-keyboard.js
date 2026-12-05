/**
 * Saisie en hangeul (modes experts d'ecriture) : clavier virtuel a l'ecran et
 * clavier physique en disposition coreenne standard (2-beolsik).
 */
(function (App) {
  "use strict";

  const { els } = App;
  const state = App.state;
  const HangulComposer = App.HangulComposer;

  // Disposition coreenne standard (2-beolsik) : touche physique -> jamo.
  // On utilise e.code (position physique) pour etre independant de l'agencement
  // (AZERTY/QWERTY) et coller au comportement d'un vrai clavier/IME coreen.
  const KEYBOARD_JAMO = {
    KeyQ: "ㅂ", KeyW: "ㅈ", KeyE: "ㄷ", KeyR: "ㄱ", KeyT: "ㅅ", KeyY: "ㅛ", KeyU: "ㅕ", KeyI: "ㅑ", KeyO: "ㅐ", KeyP: "ㅔ",
    KeyA: "ㅁ", KeyS: "ㄴ", KeyD: "ㅇ", KeyF: "ㄹ", KeyG: "ㅎ", KeyH: "ㅗ", KeyJ: "ㅓ", KeyK: "ㅏ", KeyL: "ㅣ",
    KeyZ: "ㅋ", KeyX: "ㅌ", KeyC: "ㅊ", KeyV: "ㅍ", KeyB: "ㅠ", KeyN: "ㅜ", KeyM: "ㅡ",
  };
  const KEYBOARD_JAMO_SHIFT = {
    KeyQ: "ㅃ", KeyW: "ㅉ", KeyE: "ㄸ", KeyR: "ㄲ", KeyT: "ㅆ", KeyO: "ㅒ", KeyP: "ㅖ",
  };

  function jamoFromKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    if (e.shiftKey && KEYBOARD_JAMO_SHIFT[e.code]) return KEYBOARD_JAMO_SHIFT[e.code];
    if (KEYBOARD_JAMO[e.code]) return KEYBOARD_JAMO[e.code];
    // Jamo tape directement (clavier coreen physique ou IME en mode jamo)
    const k = e.key;
    if (k && k.length === 1 &&
        (HangulComposer.KEYS_CONSONANTS.indexOf(k) !== -1 || HangulComposer.KEYS_VOWELS.indexOf(k) !== -1)) {
      return k;
    }
    return null;
  }

  function refresh() {
    els.hangulInput.value = HangulComposer.value();
  }

  // Nouvelle question : vide la saisie et reactive le clavier
  function reset() {
    HangulComposer.reset();
    els.hangulInput.value = "";
    els.btnValidateHangul.disabled = false;
    els.hangulKeyboard.querySelectorAll(".key").forEach((k) => (k.disabled = false));
  }

  // Reponse donnee : bloque la saisie
  function disable() {
    els.btnValidateHangul.disabled = true;
    els.hangulKeyboard.querySelectorAll(".key").forEach((k) => (k.disabled = true));
  }

  function value() {
    return HangulComposer.value();
  }

  // Clavier virtuel : une touche par jamo + effacement
  function build() {
    const makeKey = (ch, extraClass) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key" + (extraClass ? " " + extraClass : "");
      btn.textContent = ch;
      btn.dataset.jamo = ch;
      return btn;
    };

    const frag = document.createDocumentFragment();
    HangulComposer.KEYS_CONSONANTS.forEach((ch) => frag.appendChild(makeKey(ch, "key-cons")));
    HangulComposer.KEYS_VOWELS.forEach((ch) => frag.appendChild(makeKey(ch, "key-vow")));

    const back = document.createElement("button");
    back.type = "button";
    back.className = "key key-back";
    back.textContent = "⌫";
    back.dataset.action = "backspace";
    frag.appendChild(back);

    els.hangulKeyboard.appendChild(frag);

    els.hangulKeyboard.addEventListener("click", (e) => {
      const key = e.target.closest(".key");
      if (!key || key.disabled || state.answered) return;
      if (key.dataset.action === "backspace") {
        HangulComposer.backspace();
      } else if (key.dataset.jamo) {
        HangulComposer.input(key.dataset.jamo);
      }
      refresh();
    });
  }

  // Clavier physique, actif uniquement dans les modes experts d'ecriture
  function onPhysicalKey(e) {
    if (App.Navigation.current() !== "game") return;
    if (state.currentMode !== "expert-fr-to-hangul" && state.currentMode !== "expert-ecoute") return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (state.answered) App.Game.nextQuestion();
      else els.btnValidateHangul.click();
      return;
    }
    if (e.key === "Backspace" && !state.answered) {
      e.preventDefault();
      HangulComposer.backspace();
      refresh();
      return;
    }
    if (state.answered) return;
    const jamo = jamoFromKey(e);
    if (jamo) {
      e.preventDefault();
      HangulComposer.input(jamo);
      refresh();
    }
  }

  function init() {
    build();
    document.addEventListener("keydown", onPhysicalKey);
  }

  App.Keyboard = { init, reset, disable, value };
})(window.App = window.App || {});
