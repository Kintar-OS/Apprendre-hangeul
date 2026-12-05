/**
 * Composition hangeul : assemble des jamo en syllabes coreennes (algorithme
 * Unicode standard) et decompose une syllabe en jamo.
 */
(function (App) {
  "use strict";

  App.HangulComposer = (function () {
    const CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
    const JUNG = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"];
    const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

    const JUNG_COMBINE = { "ㅗㅏ": "ㅘ", "ㅗㅐ": "ㅙ", "ㅗㅣ": "ㅚ", "ㅜㅓ": "ㅝ", "ㅜㅔ": "ㅞ", "ㅜㅣ": "ㅟ", "ㅡㅣ": "ㅢ" };
    const JUNG_SPLIT = { "ㅘ": "ㅗ", "ㅙ": "ㅗ", "ㅚ": "ㅗ", "ㅝ": "ㅜ", "ㅞ": "ㅜ", "ㅟ": "ㅜ", "ㅢ": "ㅡ" };
    const JONG_COMBINE = { "ㄱㅅ": "ㄳ", "ㄴㅈ": "ㄵ", "ㄴㅎ": "ㄶ", "ㄹㄱ": "ㄺ", "ㄹㅁ": "ㄻ", "ㄹㅂ": "ㄼ", "ㄹㅅ": "ㄽ", "ㄹㅌ": "ㄾ", "ㄹㅍ": "ㄿ", "ㄹㅎ": "ㅀ", "ㅂㅅ": "ㅄ" };
    const JONG_SPLIT = { "ㄳ": ["ㄱ", "ㅅ"], "ㄵ": ["ㄴ", "ㅈ"], "ㄶ": ["ㄴ", "ㅎ"], "ㄺ": ["ㄹ", "ㄱ"], "ㄻ": ["ㄹ", "ㅁ"], "ㄼ": ["ㄹ", "ㅂ"], "ㄽ": ["ㄹ", "ㅅ"], "ㄾ": ["ㄹ", "ㅌ"], "ㄿ": ["ㄹ", "ㅍ"], "ㅀ": ["ㄹ", "ㅎ"], "ㅄ": ["ㅂ", "ㅅ"] };

    let committed = "";
    let block = null; // { cho, jung, jong } indices (null si absent)

    function blockToChar(b) {
      if (!b) return "";
      if (b.cho != null && b.jung != null) {
        return String.fromCharCode(0xAC00 + (b.cho * 21 + b.jung) * 28 + (b.jong || 0));
      }
      if (b.cho != null) return CHO[b.cho];
      if (b.jung != null) return JUNG[b.jung];
      return "";
    }

    function inputVowel(v) {
      if (!block) { block = { cho: null, jung: v, jong: null }; return; }
      if (block.cho != null && block.jung == null) { block.jung = v; return; }
      if (block.jung != null && block.jong == null) {
        const combo = JUNG_COMBINE[JUNG[block.jung] + JUNG[v]];
        if (combo) { block.jung = JUNG.indexOf(combo); return; }
        committed += blockToChar(block);
        block = { cho: null, jung: v, jong: null };
        return;
      }
      // block complet avec final : le final devient l'initiale de la syllabe suivante
      const jongChar = JONG[block.jong];
      const split = JONG_SPLIT[jongChar];
      if (split) {
        block.jong = JONG.indexOf(split[0]);
        committed += blockToChar(block);
        block = { cho: CHO.indexOf(split[1]), jung: v, jong: null };
      } else {
        block.jong = null;
        committed += blockToChar(block);
        block = { cho: CHO.indexOf(jongChar), jung: v, jong: null };
      }
    }

    function inputConsonant(c) {
      if (!block) { block = { cho: c, jung: null, jong: null }; return; }
      if (block.cho != null && block.jung == null) {
        committed += blockToChar(block);
        block = { cho: c, jung: null, jong: null };
        return;
      }
      if (block.jung != null && block.jong == null) {
        if (block.cho == null) {
          // voyelle nue + consonne : on valide la voyelle puis on commence une consonne
          committed += blockToChar(block);
          block = { cho: c, jung: null, jong: null };
          return;
        }
        const jongIdx = JONG.indexOf(CHO[c]);
        if (jongIdx > 0) { block.jong = jongIdx; return; }
        committed += blockToChar(block);
        block = { cho: c, jung: null, jong: null };
        return;
      }
      // deja un final : tenter un final compose
      const combo = JONG_COMBINE[JONG[block.jong] + CHO[c]];
      if (combo) { block.jong = JONG.indexOf(combo); return; }
      committed += blockToChar(block);
      block = { cho: c, jung: null, jong: null };
    }

    return {
      reset: function () { committed = ""; block = null; },
      value: function () { return committed + blockToChar(block); },
      input: function (ch) {
        const vi = JUNG.indexOf(ch);
        if (vi >= 0) { inputVowel(vi); return; }
        const ci = CHO.indexOf(ch);
        if (ci >= 0) { inputConsonant(ci); }
      },
      backspace: function () {
        if (block) {
          if (block.jong != null) {
            const split = JONG_SPLIT[JONG[block.jong]];
            block.jong = split ? JONG.indexOf(split[0]) : null;
            if (block.jong === 0) block.jong = null;
            return;
          }
          if (block.jung != null) {
            const split = JUNG_SPLIT[JUNG[block.jung]];
            if (split) { block.jung = JUNG.indexOf(split); }
            else { block.jung = null; if (block.cho == null) block = null; }
            return;
          }
          if (block.cho != null) { block = null; return; }
        }
        committed = committed.slice(0, -1);
      },
      // Decompose une syllabe hangeul en jamo ; null si ce n'est pas une syllabe.
      decompose: function (ch) {
        const code = ch.charCodeAt(0) - 0xAC00;
        if (code < 0 || code > 11171) return null;
        return {
          cho: CHO[Math.floor(code / 588)],
          jung: JUNG[Math.floor((code % 588) / 28)],
          jong: JONG[code % 28] || null,
        };
      },
      // Jamo proposes par le clavier virtuel
      KEYS_CONSONANTS: CHO,
      KEYS_VOWELS: JUNG,
    };
  })();
})(window.App = window.App || {});
