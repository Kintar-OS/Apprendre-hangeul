/**
 * Verification des reponses : prononciation tapee au clavier (mode
 * "Hangeul -> Prononciation") et transcription vocale de Whisper (mode
 * expert "Prononcer").
 */
(function (App) {
  "use strict";

  const { normalize } = App.utils;
  const HangulComposer = App.HangulComposer;

  // Reponse tapee : accepte n'importe quelle variante de la prononciation
  function checkAnswer(userAnswer, correctPron) {
    const norm = normalize(userAnswer);
    if (!norm) return false;
    // Split on "/" to accept any variant
    const variants = correctPron.split("/").map((v) => normalize(v.trim()));
    // Also check without spaces
    return variants.some((v) => {
      const nv = v.replace(/\s+/g, "");
      return norm === nv || norm === v;
    });
  }

  // Noms / sons coreens acceptes pour chaque jamo : Whisper (en coreen) renvoie
  // souvent le nom de la lettre (기역) ou sa forme syllabique (그) plutot que le
  // jamo isole. Tout alias present dans la transcription valide la reponse.
  const SPEECH_ALIASES = {
    "ㄱ": ["기역", "그"], "ㄴ": ["니은", "느"], "ㄷ": ["디귿", "드"], "ㄹ": ["리을", "르"],
    "ㅁ": ["미음", "므"], "ㅂ": ["비읍", "브"], "ㅅ": ["시옷", "스"], "ㅇ": ["이응", "응"],
    "ㅈ": ["지읒", "즈"], "ㅊ": ["치읓", "츠"], "ㅋ": ["키읔", "크"], "ㅌ": ["티읕", "트"],
    "ㅍ": ["피읖", "프"], "ㅎ": ["히읗", "흐"],
    "ㄲ": ["쌍기역", "끄"], "ㄸ": ["쌍디귿", "뜨"], "ㅃ": ["쌍비읍", "쁘"], "ㅆ": ["쌍시옷", "쓰"], "ㅉ": ["쌍지읒", "쯔"],
    "ㅏ": ["아"], "ㅑ": ["야"], "ㅓ": ["어"], "ㅕ": ["여"], "ㅗ": ["오"], "ㅛ": ["요"],
    "ㅜ": ["우"], "ㅠ": ["유"], "ㅡ": ["으"], "ㅣ": ["이"],
    "ㅐ": ["애"], "ㅒ": ["얘"], "ㅔ": ["에"], "ㅖ": ["예"], "ㅘ": ["와"], "ㅙ": ["왜"],
    "ㅚ": ["외"], "ㅝ": ["워"], "ㅞ": ["웨"], "ㅟ": ["위"], "ㅢ": ["의"],
  };

  // Whisper normalise les nombres coreens en chiffres (il -> "1", i -> "2",
  // o -> "5"...). Or plusieurs sons de jamo coincident avec ces numeraux : on
  // retraduit donc les chiffres en syllabes avant la comparaison.
  const DIGIT_TO_KOREAN = {
    "0": "영공", "1": "일", "2": "이", "3": "삼", "4": "사",
    "5": "오", "6": "육", "7": "칠", "8": "팔", "9": "구",
  };

  // Verifie une reponse vocale (mode expert "prononciation").
  // Whisper transcrit en coreen : on accepte si le caractere cible (ou un de
  // ses alias parles) apparait dans la transcription.
  function checkSpeech(transcript, char, pronFR) {
    if (!transcript) return false;
    const cleaned = transcript.replace(/[\s.,!?~"'·]/g, "");
    if (!cleaned) return false;
    // Chiffres -> lecture coreenne (un chiffre ambigu donne ses deux lectures)
    const t = Array.from(cleaned).map((c) => DIGIT_TO_KOREAN[c] || c).join("");

    // Correspondance directe (syllabe cible, ou jamo transcrit tel quel)
    if (t.indexOf(char) !== -1) return true;

    // Noms de lettres (기역, 쌍기역...)
    const aliases = SPEECH_ALIASES[char];
    if (aliases && aliases.some((a) => t.indexOf(a) !== -1)) return true;

    // Un jamo isole est rarement transcrit seul : Whisper ecrit une syllabe
    // (ㄴ -> 네, 느, 나...). On decompose chaque syllabe entendue et on
    // compare le jamo plutot que d'enumerer toutes les variantes possibles.
    const isConsonant = HangulComposer.KEYS_CONSONANTS.indexOf(char) !== -1;
    const isVowel = HangulComposer.KEYS_VOWELS.indexOf(char) !== -1;
    if (!isConsonant && !isVowel) return false;

    const jamoMatch = Array.from(t).some((syl) => {
      const d = HangulComposer.decompose(syl);
      if (!d) return false;
      if (isConsonant) {
        // Consonne entendue comme initiale (네, 느...) ou comme finale
        // sur une initiale muette (은, 음...) : les deux sont valides.
        return d.cho === char || (d.cho === "ㅇ" && d.jong === char);
      }
      // Voyelle : la syllabe doit etre la voyelle seule (initiale muette ㅇ)
      return d.jung === char && d.cho === "ㅇ";
    });
    if (jamoMatch) return true;

    // Dernier recours : sur un son trop court, Whisper abandonne le coreen et
    // ecrit un mot latin ("But" pour ㅂ). On compare alors le debut du mot a la
    // romanisation du jamo (pronFR), qui est justement ce que l'on enseigne.
    return matchesRomanization(cleaned, pronFR);
  }

  function matchesRomanization(transcript, pronFR) {
    if (!pronFR) return false;
    const latin = normalize(transcript).replace(/[^a-z]+/g, " ").trim();
    if (!latin) return false;
    // "eo/o ouvert" -> ["eo", "o"] : on ne garde que le 1er mot de chaque variante
    const onsets = pronFR.split("/")
      .map((v) => normalize(v.trim()).split(/\s+/)[0])
      .filter((v) => v.length > 0);
    return latin.split(" ").some((tok) => onsets.some((o) => tok.indexOf(o) === 0));
  }

  App.AnswerCheck = { checkAnswer, checkSpeech };
})(window.App = window.App || {});
