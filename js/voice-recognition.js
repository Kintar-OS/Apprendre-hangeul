/**
 * Reconnaissance vocale (mode expert "Prononcer") : enregistrement au micro
 * et transcription par Whisper via Transformers.js.
 *
 * Whisper s'execute entierement dans le navigateur, charge a la demande depuis
 * le CDN Hugging Face : pas de cle API, pas de serveur, fonctionne sur
 * Brave/Firefox/Chrome en HTTPS.
 */
(function (App) {
  "use strict";

  const { els } = App;
  const state = App.state;

  // PC : large-v3-turbo (bien plus precis en coreen) si WebGPU, sinon small en WASM.
  // Mobile : base, bien plus leger, pour une analyse rapide.
  const WHISPER_LARGE = "onnx-community/whisper-large-v3-turbo";
  const WHISPER_SMALL = "Xenova/whisper-small";
  const WHISPER_MOBILE = "Xenova/whisper-base";
  // Une reponse fait au plus quelques syllabes (ex : 쌍기역). Limiter les jetons
  // coupe court aux phrases inventees par Whisper sur un son bref ou un silence.
  const WHISPER_MAX_TOKENS = 20;
  const WHISPER_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";

  // Enregistrement de reference (discours de JFK, domaine public) pour verifier
  // qu'un modele tourne correctement sur le GPU de l'appareil.
  const GPU_TEST_AUDIO = "https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/jfk.wav";
  const GPU_TEST_EXPECTED = /fellow|americans|country/i;
  const GPU_CHECK_KEY = "hangul_whisper_gpu_check";

  // En dessous de ce niveau (pic du signal, 1 = saturation), le micro n'a
  // capte que du silence : inutile de lancer Whisper.
  const SILENCE_PEAK = 0.01;

  let voiceAvailable = false;
  let whisperPipeline = null;
  let whisperModelName = "";
  let whisperLoading = false;
  let listening = false;
  let mediaStream = null;
  let mediaRecorder = null;
  let recordedChunks = [];

  function init() {
    const hasMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    if (!window.isSecureContext || !hasMic) {
      voiceAvailable = false;
      els.cardExpertPronounce.classList.add("disabled");
      els.expertPronounceWarning.textContent = window.isSecureContext
        ? "Micro non disponible sur cet appareil"
        : "Disponible uniquement en HTTPS (ex : GitHub Pages)";
      els.expertPronounceWarning.classList.remove("hidden");
    } else {
      voiceAvailable = true;
      els.cardExpertPronounce.classList.remove("disabled");
      els.expertPronounceWarning.classList.add("hidden");
    }

    // Bouton micro : un appui demarre l'enregistrement, le suivant le valide
    els.btnMic.addEventListener("click", () => {
      if (state.answered) return;
      if (listening) stopRecording();
      else startRecording();
    });
  }

  // ===== CHOIX ET CHARGEMENT DU MODELE =====

  // Telephone ou tablette ? userAgentData (Chrome/Edge sur Android), sinon le
  // user-agent. Les iPad recents se declarent "Macintosh" : on les repere a
  // leur ecran tactile.
  function isMobileDevice() {
    if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
    const ua = navigator.userAgent || "";
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  }

  // Configurations Whisper a essayer selon l'appareil, de la preferee a la
  // plus sure (la derniere, en WASM, fonctionne partout).
  async function whisperCandidates() {
    let adapter = null;
    try {
      adapter = navigator.gpu ? await navigator.gpu.requestAdapter() : null;
    } catch (e) { /* WebGPU indisponible */ }
    const f16 = !!adapter && adapter.features.has("shader-f16");

    if (isMobileDevice()) {
      // Mobile : modele base (~8x plus leger que large-v3-turbo). Sur le GPU
      // si possible : le WASM tourne sur un seul coeur sur GitHub Pages.
      const list = [];
      if (adapter) {
        list.push({
          model: WHISPER_MOBILE,
          device: "webgpu",
          // Encodeur en q4f16 (et non fp16) : en fp16, certains GPU mobiles
          // renvoient une transcription vide (Pixel). C'est la combinaison
          // qui y fonctionnait deja avec large-v3-turbo.
          dtype: f16
            ? { encoder_model: "q4f16", decoder_model_merged: "fp16" }
            : { encoder_model: "fp32", decoder_model_merged: "fp32" },
        });
      }
      list.push({ model: WHISPER_MOBILE, device: "wasm" });
      return withoutBrokenGpu(list);
    }

    // PC : le gros modele exige WebGPU avec support fp16 (sinon trop lourd/lent)
    const list = [];
    if (f16) {
      list.push({
        model: WHISPER_LARGE,
        device: "webgpu",
        // Encodeur en q4f16 (370 Mo) : en fp16 il pese 1,27 Go et fait
        // planter l'onglet (Out of Memory) au chargement sur les PC modestes.
        // Decodeur en fp16 : en q4 il tronque les syllabes coreennes (→ "�").
        dtype: { encoder_model: "q4f16", decoder_model_merged: "fp16" },
      });
    }
    list.push({ model: WHISPER_SMALL, device: "wasm" });
    return withoutBrokenGpu(list);
  }

  // ===== VERIFICATION DU GPU =====
  // Certains GPU (mobiles surtout) executent le modele sans erreur mais
  // renvoient une transcription vide ou fausse. Au premier chargement sur un
  // GPU, on transcrit donc un enregistrement de reference ; en cas d'echec on
  // passe au WASM (plus lent mais fiable) et on s'en souvient.

  function configId(c) {
    return c.model + "|" + c.device + "|" + JSON.stringify(c.dtype || "");
  }

  // Verdicts memorises par configuration : "ok" ou "broken"
  function loadGpuChecks() {
    try {
      return JSON.parse(localStorage.getItem(GPU_CHECK_KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function saveGpuCheck(c, verdict) {
    try {
      const checks = loadGpuChecks();
      checks[configId(c)] = verdict;
      localStorage.setItem(GPU_CHECK_KEY, JSON.stringify(checks));
    } catch (e) { /* stockage indisponible : on refera le test */ }
  }

  function withoutBrokenGpu(list) {
    const checks = loadGpuChecks();
    return list.filter((c) => c.device !== "webgpu" || checks[configId(c)] !== "broken");
  }

  async function gpuTranscribesCorrectly(pipe, c) {
    if (loadGpuChecks()[configId(c)] === "ok") return true;
    els.speechStatus.textContent = "Verification du modele vocal sur cet appareil...";

    let audio;
    try {
      const res = await fetch(GPU_TEST_AUDIO);
      if (!res.ok) throw new Error("HTTP " + res.status);
      audio = await blobToFloat32(await res.blob());
    } catch (e) {
      // Test impossible (reseau...) : on garde le GPU, sans memoriser de verdict
      console.warn("[whisper] test GPU impossible, GPU conserve :", e);
      return true;
    }

    let text = "";
    try {
      const out = await pipe(audio, { language: "english", task: "transcribe", max_new_tokens: 32 });
      text = (out && out.text) || "";
    } catch (e) {
      console.warn("[whisper] test GPU en erreur :", e);
    }
    const ok = GPU_TEST_EXPECTED.test(text);
    console.info("[whisper] test GPU " + (ok ? "reussi" : "rate") + " (" + configId(c) + ") :", JSON.stringify(text));
    saveGpuCheck(c, ok ? "ok" : "broken");
    if (!ok && pipe.dispose) {
      try { await pipe.dispose(); } catch (e) { /* ignore */ }
    }
    return ok;
  }

  // Nom court affiche a l'utilisateur, ex : "base, GPU"
  function shortLabel(c) {
    return c.model.split("/").pop().replace("whisper-", "") + (c.device === "webgpu" ? ", GPU" : ", processeur");
  }

  // Charge le modele Whisper a la demande (une seule fois).
  async function ensureWhisper() {
    if (whisperPipeline) return whisperPipeline;
    if (whisperLoading) return null;
    whisperLoading = true;
    els.btnMic.disabled = true;
    els.speechStatus.textContent = "Telechargement du modele vocal (une seule fois)...";

    // Progression cumulee sur tous les fichiers du modele (encodeur, decodeur...)
    const files = {};
    const progress = (p) => {
      if (!p || p.status !== "progress" || !p.total) return;
      files[p.file] = { loaded: p.loaded, total: p.total };
      let loaded = 0, total = 0;
      Object.values(files).forEach((f) => { loaded += f.loaded; total += f.total; });
      els.speechStatus.textContent = "Telechargement du modele vocal : " + Math.round((loaded / total) * 100) + "% (" + Math.round(total / 1e6) + " Mo)";
    };

    try {
      const tf = await import(WHISPER_CDN);
      const candidates = await whisperCandidates();
      // Essaie chaque configuration, de la preferee a la plus sure
      let label = "";
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        for (const k in files) delete files[k];
        try {
          whisperModelName = c.model + " (" + c.device + ")";
          const pipe = await tf.pipeline("automatic-speech-recognition", c.model, {
            device: c.device,
            dtype: c.dtype,
            progress_callback: progress,
          });
          if (c.device === "webgpu" && !(await gpuTranscribesCorrectly(pipe, c))) {
            throw new Error("transcription de test incorrecte sur le GPU");
          }
          whisperPipeline = pipe;
          label = shortLabel(c);
          break;
        } catch (loadErr) {
          if (i === candidates.length - 1) throw loadErr;
          console.warn("[whisper] echec de " + whisperModelName + ", repli :", loadErr);
        }
      }
      console.info("[whisper] modele charge :", whisperModelName);
      els.speechStatus.textContent = "Modele pret (" + label + "). Appuyez sur le micro et prononcez le caractere.";
    } catch (err) {
      whisperPipeline = null;
      els.speechStatus.textContent = "Echec du chargement du modele vocal. Verifiez votre connexion.";
    } finally {
      whisperLoading = false;
      if (!state.answered) els.btnMic.disabled = false;
    }
    return whisperPipeline;
  }

  // ===== ENREGISTREMENT ET ANALYSE =====

  function stopListeningUI() {
    listening = false;
    els.btnMic.classList.remove("recording");
  }

  async function startRecording() {
    if (!voiceAvailable || listening || state.answered) return;
    const ready = whisperPipeline || (await ensureWhisper());
    if (!ready || state.answered) return;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      els.speechStatus.textContent = "Acces au micro refuse. Autorisez le micro.";
      return;
    }
    recordedChunks = [];
    mediaRecorder = new MediaRecorder(mediaStream);
    mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = onRecordingStop;
    mediaRecorder.start();
    listening = true;
    els.btnMic.classList.add("recording");
    els.speechResult.classList.add("hidden");
    els.speechStatus.textContent = "Enregistrement... reappuyez pour valider.";
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    stopListeningUI();
  }

  async function onRecordingStop() {
    if (state.answered) return;
    if (!recordedChunks.length) {
      els.speechStatus.textContent = "Rien entendu. Reappuyez et reessayez.";
      return;
    }
    els.speechStatus.textContent = "Analyse en cours...";
    try {
      const blob = new Blob(recordedChunks, { type: recordedChunks[0].type || "audio/webm" });
      const audio = await blobToFloat32(blob);
      const peak = peakLevel(audio);
      if (peak < SILENCE_PEAK) {
        console.debug("[whisper] silence, pic =", peak);
        els.speechStatus.textContent = "Aucun son capte. Rapprochez-vous du micro et parlez une fois l'enregistrement lance.";
        return;
      }
      const out = await whisperPipeline(audio, {
        language: "korean",
        task: "transcribe",
        max_new_tokens: WHISPER_MAX_TOKENS,
      });
      // Retire les octets UTF-8 orphelins (syllabe tronquee par le decodeur)
      const text = (out && out.text ? out.text : "").replace(/�/g, "").trim();
      console.debug("[whisper]", whisperModelName, "pic =", peak.toFixed(3), JSON.stringify(out && out.text));
      els.speechResult.textContent = "Entendu : " + (text || "(rien)");
      els.speechResult.classList.remove("hidden");
      if (!text) {
        // Rien de comprehensible : ce n'est pas une mauvaise reponse, on laisse reessayer
        els.speechStatus.textContent = "Je n'ai rien compris. Reappuyez et prononcez distinctement.";
        return;
      }
      const q = App.Game.currentQuestion();
      const isCorrect = App.AnswerCheck.checkSpeech(text, q.char, q.pronFR);
      els.speechStatus.textContent = "Appuyez sur le micro et prononcez le caractere.";
      App.Game.handleAnswer(isCorrect, q);
    } catch (err) {
      console.warn("[whisper] erreur d'analyse :", err);
      const detail = String((err && err.message) || err).slice(0, 80);
      els.speechStatus.textContent = "Erreur d'analyse audio (" + detail + "). Reessayez.";
    }
  }

  // Niveau maximal du signal (0 = silence, 1 = saturation)
  function peakLevel(audio) {
    let peak = 0;
    for (let i = 0; i < audio.length; i++) {
      const v = Math.abs(audio[i]);
      if (v > peak) peak = v;
    }
    return peak;
  }

  // Decode un Blob audio en Float32Array mono 16 kHz (format attendu par Whisper).
  async function blobToFloat32(blob) {
    const arrayBuf = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    ctx.close();
    const length = Math.max(1, Math.ceil(decoded.duration * 16000));
    const offline = new OfflineAudioContext(1, length, 16000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  }

  // ===== PILOTAGE PAR LE MOTEUR DE JEU =====

  // Nouvelle question : remet la zone micro a zero et precharge le modele
  // des l'entree dans le mode (telechargement unique).
  function prepareQuestion() {
    els.speechResult.textContent = "";
    els.speechResult.classList.add("hidden");
    els.btnMic.disabled = false;
    stopListeningUI();
    if (!whisperPipeline) {
      ensureWhisper();
    } else {
      els.speechStatus.textContent = "Appuyez sur le micro et prononcez le caractere.";
    }
  }

  // Reponse donnee : bloque le micro
  function lock() {
    els.btnMic.disabled = true;
    stopListeningUI();
  }

  // Nouvel essai apres une erreur : reactive le micro
  function unlockForRetry() {
    els.btnMic.disabled = false;
    els.speechStatus.textContent = "Nouvel essai : appuyez sur le micro et prononcez le caractere.";
  }

  App.Voice = {
    init,
    isAvailable: () => voiceAvailable,
    prepareQuestion,
    lock,
    unlockForRetry,
  };
})(window.App = window.App || {});
