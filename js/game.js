/**
 * Moteur de jeu : tirage des questions, affichage selon le mode, traitement
 * des reponses, score et fin de manche.
 */
(function (App) {
  "use strict";

  const { $$, els } = App;
  const { shuffle } = App.utils;
  const state = App.state;
  const QUESTIONS_PER_ROUND = 10;

  // Caracteres proposes selon la difficulte
  function getPool(difficulty) {
    const d = HANGUL_DATA;
    let items = [];
    if (difficulty === "debutant") {
      items = [...d.consonnes, ...d.voyelles];
    } else if (difficulty === "intermediaire") {
      items = [...d.consonnes, ...d.voyelles, ...d.consonnesDoubles, ...d.voyellesComposees];
    } else {
      items = [...d.consonnes, ...d.voyelles, ...d.consonnesDoubles, ...d.voyellesComposees, ...d.syllabes];
    }
    return items;
  }

  function currentQuestion() {
    return state.questions[state.currentQuestionIndex];
  }

  // ===== DEROULEMENT DE LA MANCHE =====
  function startGame(mode) {
    state.currentMode = mode;
    state.currentDifficulty = els.difficulty.value;
    const pool = getPool(state.currentDifficulty);
    state.pool = pool;

    // Generate questions
    const shuffled = shuffle(pool);
    state.questions = shuffled.slice(0, Math.min(QUESTIONS_PER_ROUND, shuffled.length));
    // If pool is smaller than QUESTIONS_PER_ROUND, pad with random repeats
    while (state.questions.length < QUESTIONS_PER_ROUND && pool.length > 0) {
      state.questions.push(pool[Math.floor(Math.random() * pool.length)]);
    }

    state.currentQuestionIndex = 0;
    state.score = 0;
    state.streak = 0;
    state.answered = false;

    // UI labels
    const modeLabels = {
      "hangul-to-fr": "Hangeul → Prononciation",
      "fr-to-hangul": "Prononciation → Hangeul",
      "ecoute": "Mode ecoute",
      "expert-pronounce": "Expert : Prononcer",
      "expert-fr-to-hangul": "Expert : Ecrire (pron.)",
      "expert-ecoute": "Expert : Ecrire (ecoute)",
    };
    const diffLabels = {
      debutant: "Debutant",
      intermediaire: "Intermediaire",
      avance: "Avance",
    };
    els.gameModeLabel.textContent = modeLabels[mode];
    els.gameDifficultyLabel.textContent = diffLabels[state.currentDifficulty];
    els.scoreDisplay.textContent = "0 / 0";
    els.streakDisplay.textContent = "🔥 0";

    // Hide round end
    els.roundEnd.classList.add("hidden");
    els.questionZone.classList.remove("hidden");

    App.Navigation.show("game");
    showQuestion();
  }

  function showQuestion() {
    state.answered = false;
    const q = currentQuestion();
    const mode = state.currentMode;

    // Progress
    els.progressFill.style.width = (state.currentQuestionIndex / QUESTIONS_PER_ROUND * 100) + "%";

    // Reset feedback & next button
    els.feedback.classList.add("hidden");
    els.feedback.classList.remove("correct", "incorrect");
    els.btnFeedbackListen.classList.add("hidden");
    els.btnNext.classList.add("hidden");
    els.btnRetry.classList.add("hidden");

    // Reset QCM buttons
    $$(".btn-qcm").forEach((btn) => {
      btn.classList.remove("correct", "wrong");
      btn.disabled = false;
    });

    hideAllAnswerZones();

    if (mode === "hangul-to-fr") {
      // Show character, user types pronunciation
      els.questionChar.textContent = q.char;
      els.questionChar.classList.remove("hidden");
      els.questionText.classList.add("hidden");
      els.btnListenQuestion.classList.add("hidden");
      els.answerInputZone.classList.remove("hidden");
      els.answerInput.value = "";
      els.answerInput.disabled = false;
      els.answerInput.focus();
    } else if (mode === "fr-to-hangul") {
      // Show pronunciation, user picks Hangul from QCM
      els.questionChar.classList.add("hidden");
      els.questionText.textContent = q.pronFR;
      els.questionText.classList.remove("hidden");
      els.btnListenQuestion.classList.add("hidden");
      els.answerQcmZone.classList.remove("hidden");
      setupQCM(q);
    } else if (mode === "ecoute") {
      // Speak character, user picks Hangul from QCM
      els.questionChar.textContent = "?";
      els.questionChar.classList.remove("hidden");
      els.questionText.classList.add("hidden");
      els.btnListenQuestion.classList.remove("hidden");
      els.answerQcmZone.classList.remove("hidden");
      setupQCM(q);
      // Auto-play
      setTimeout(() => App.Speech.speak(q.char), 300);
    } else if (mode === "expert-pronounce") {
      // Show character, user pronounces it (voice recognition)
      els.questionChar.textContent = q.char;
      els.questionChar.classList.remove("hidden");
      els.questionText.classList.add("hidden");
      els.btnListenQuestion.classList.add("hidden");
      els.answerSpeechZone.classList.remove("hidden");
      App.Voice.prepareQuestion();
    } else if (mode === "expert-fr-to-hangul") {
      // Show pronunciation, user writes the Hangul character
      els.questionChar.classList.add("hidden");
      els.questionText.textContent = q.pronFR;
      els.questionText.classList.remove("hidden");
      els.btnListenQuestion.classList.add("hidden");
      els.answerHangulZone.classList.remove("hidden");
      App.Keyboard.reset();
    } else if (mode === "expert-ecoute") {
      // Speak character, user writes the Hangul character
      els.questionChar.textContent = "?";
      els.questionChar.classList.remove("hidden");
      els.questionText.classList.add("hidden");
      els.btnListenQuestion.classList.remove("hidden");
      els.answerHangulZone.classList.remove("hidden");
      App.Keyboard.reset();
      setTimeout(() => App.Speech.speak(q.char), 300);
    }
  }

  function hideAllAnswerZones() {
    els.answerInputZone.classList.add("hidden");
    els.answerQcmZone.classList.add("hidden");
    els.answerSpeechZone.classList.add("hidden");
    els.answerHangulZone.classList.add("hidden");
  }

  function setupQCM(correctItem) {
    // Get 3 distractors from the same category
    const sameCategory = state.pool.filter((it) => it.char !== correctItem.char);
    const distractors = shuffle(sameCategory).slice(0, 3);

    // Build 4 options, shuffle
    const options = shuffle([correctItem, ...distractors]);

    $$(".btn-qcm").forEach((btn, i) => {
      if (i < options.length) {
        btn.textContent = options[i].char;
        btn.dataset.char = options[i].char;
        btn.classList.remove("hidden");
      } else {
        btn.classList.add("hidden");
      }
    });
  }

  // ===== REPONSES =====
  function handleAnswer(isCorrect, correctItem) {
    if (state.answered) return;
    state.answered = true;

    state.lastCorrectChar = correctItem.char;
    state.lastAnswerCorrect = isCorrect;
    state.streakBeforeAnswer = state.streak;

    if (isCorrect) {
      state.score++;
      state.streak++;
      els.feedbackIcon.textContent = "✅";
      els.feedbackText.textContent = "Correct !";
      els.feedback.className = "feedback correct";
      els.btnFeedbackListen.classList.add("hidden");
    } else {
      state.streak = 0;
      els.feedbackIcon.textContent = "❌";
      els.feedbackText.textContent = "Incorrect. Reponse : " + correctItem.char + " = " + correctItem.pronFR;
      els.feedback.className = "feedback incorrect";
      // Permet d'ecouter la bonne reponse, et la joue automatiquement
      if (App.Speech.isAvailable()) {
        els.btnFeedbackListen.classList.remove("hidden");
        state.feedbackSpeakTimer = setTimeout(() => App.Speech.speak(correctItem.char), 400);
      }
    }

    els.feedback.classList.remove("hidden");
    els.scoreDisplay.textContent = state.score + " / " + (state.currentQuestionIndex + 1);
    els.streakDisplay.textContent = "🔥 " + state.streak;

    App.Stats.recordAnswer(correctItem.char, isCorrect, state.streak);

    // Disable input
    const mode = state.currentMode;
    if (mode === "hangul-to-fr") {
      els.answerInput.disabled = true;
    } else if (mode === "expert-pronounce") {
      App.Voice.lock();
    } else if (mode === "expert-fr-to-hangul" || mode === "expert-ecoute") {
      App.Keyboard.disable();
    }

    // Mode prononciation : la reconnaissance vocale se trompe parfois, on
    // propose donc de retenter la question apres une erreur.
    const canRetry = !isCorrect && mode === "expert-pronounce";
    if (canRetry) els.btnRetry.classList.remove("hidden");

    // Check if round is over (sauf si un nouvel essai reste possible)
    const isLast = state.currentQuestionIndex >= QUESTIONS_PER_ROUND - 1;
    if (isLast && !canRetry) {
      setTimeout(showRoundEnd, 1200);
    } else {
      els.btnNext.textContent = isLast ? "Voir le resultat" : "Question suivante";
      els.btnNext.classList.remove("hidden");
    }
  }

  // Annule une reponse vocale fausse et repropose la meme question :
  // l'essai rate ne compte ni dans le score, ni dans la serie, ni dans les stats.
  function retryQuestion() {
    if (!state.answered || state.lastAnswerCorrect || state.currentMode !== "expert-pronounce") return;
    App.Stats.cancelWrongAnswer(state.lastCorrectChar);
    state.streak = state.streakBeforeAnswer;
    state.answered = false;

    // Coupe la lecture de la bonne reponse pour que le micro ne la capte pas
    clearTimeout(state.feedbackSpeakTimer);
    App.Speech.cancel();

    els.scoreDisplay.textContent = state.score + " / " + state.currentQuestionIndex;
    els.streakDisplay.textContent = "🔥 " + state.streak;
    els.feedback.classList.add("hidden");
    els.btnFeedbackListen.classList.add("hidden");
    els.btnNext.classList.add("hidden");
    els.btnRetry.classList.add("hidden");
    App.Voice.unlockForRetry();
  }

  function showRoundEnd() {
    els.questionZone.classList.add("hidden");
    hideAllAnswerZones();
    els.feedback.classList.add("hidden");
    els.btnNext.classList.add("hidden");
    els.progressFill.style.width = "100%";

    els.roundScore.textContent = state.score + " / " + QUESTIONS_PER_ROUND + " (" + Math.round(state.score / QUESTIONS_PER_ROUND * 100) + "%)";
    els.roundEnd.classList.remove("hidden");
  }

  function nextQuestion() {
    state.currentQuestionIndex++;
    if (state.currentQuestionIndex < QUESTIONS_PER_ROUND) {
      showQuestion();
    } else {
      showRoundEnd();
    }
  }

  // ===== EVENEMENTS =====
  function init() {
    // Choix du mode sur l'accueil
    $$(".card-mode").forEach((card) => {
      card.addEventListener("click", () => {
        const mode = card.dataset.mode;
        if ((mode === "ecoute" || mode === "expert-ecoute") && !App.Speech.isAvailable()) return;
        if (mode === "expert-pronounce" && !App.Voice.isAvailable()) return;
        startGame(mode);
      });
    });

    // Fin de manche
    els.btnHomeFromGame.addEventListener("click", () => App.Navigation.show("home"));
    els.btnReplay.addEventListener("click", () => startGame(state.currentMode));

    // Validate text input
    els.btnValidate.addEventListener("click", () => {
      if (state.answered) return;
      const q = currentQuestion();
      const isCorrect = App.AnswerCheck.checkAnswer(els.answerInput.value, q.pronFR);
      handleAnswer(isCorrect, q);
    });

    els.answerInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        if (state.answered) {
          nextQuestion();
        } else {
          els.btnValidate.click();
        }
      }
    });

    // Expert : validation du clavier hangeul
    els.btnValidateHangul.addEventListener("click", () => {
      if (state.answered) return;
      const q = currentQuestion();
      const isCorrect = App.Keyboard.value().trim() === q.char;
      handleAnswer(isCorrect, q);
    });

    // QCM buttons
    $$(".btn-qcm").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.answered) return;
        const q = currentQuestion();
        const isCorrect = btn.dataset.char === q.char;

        if (isCorrect) {
          btn.classList.add("correct");
        } else {
          btn.classList.add("wrong");
          // Highlight correct
          $$(".btn-qcm").forEach((b) => {
            if (b.dataset.char === q.char) b.classList.add("correct");
          });
        }
        $$(".btn-qcm").forEach((b) => (b.disabled = true));

        handleAnswer(isCorrect, q);
      });
    });

    // Next question
    els.btnNext.addEventListener("click", nextQuestion);

    // Nouvel essai apres une erreur (mode prononciation)
    els.btnRetry.addEventListener("click", retryQuestion);

    // Listen button in game
    els.btnListenQuestion.addEventListener("click", () => {
      App.Speech.speak(currentQuestion().char);
    });

    // Ecouter la bonne reponse apres une erreur
    els.btnFeedbackListen.addEventListener("click", () => {
      if (state.lastCorrectChar) App.Speech.speak(state.lastCorrectChar);
    });

    // Difficulty change
    els.difficulty.addEventListener("change", () => {
      state.currentDifficulty = els.difficulty.value;
    });
  }

  App.Game = { init, currentQuestion, handleAnswer, nextQuestion };
})(window.App = window.App || {});
