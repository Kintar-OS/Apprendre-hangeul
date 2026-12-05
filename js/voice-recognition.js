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
          dtype: f16
            ? { encoder_model: "fp16", decoder_model_merged: "fp16" }
            : { encoder_model: "fp32", decoder_model_merged: "fp32" },
        });
      }
      list.push({ model: WHISPER_MOBILE, device: "wasm" });
      return list;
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
    return list;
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
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        for (const k in files) delete files[k];
        try {
          whisperModelName = c.model + " (" + c.device + ")";
          whisperPipeline = await tf.pipeline("automatic-speech-recognition", c.model, {
            device: c.device,
            dtype: c.dtype,
            progress_callback: progress,
          });
          break;
        } catch (loadErr) {
          if (i === candidates.length - 1) throw loadErr;
          console.warn("[whisper] echec de " + whisperModelName + ", repli :", loadErr);
        }
      }
      console.info("[whisper] modele charge :", whisperModelName);
      els.speechStatus.textContent = "Modele pret. Appuyez sur le micro et prononcez le caractere.";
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
      const out = await whisperPipeline(audio, {
        language: "korean",
        task: "transcribe",
        max_new_tokens: WHISPER_MAX_TOKENS,
      });
      // Retire les octets UTF-8 orphelins (syllabe tronquee par le decodeur)
      const text = (out && out.text ? out.text : "").replace(/�/g, "").trim();
      console.debug("[whisper]", whisperModelName, JSON.stringify(out && out.text));
      const q = App.Game.currentQuestion();
      const isCorrect = App.AnswerCheck.checkSpeech(text, q.char, q.pronFR);
      els.speechResult.textContent = "Entendu : " + (text || "(rien)");
      els.speechResult.classList.remove("hidden");
      els.speechStatus.textContent = "Appuyez sur le micro et prononcez le caractere.";
      App.Game.handleAnswer(isCorrect, q);
    } catch (err) {
      els.speechStatus.textContent = "Erreur d'analyse audio. Reessayez.";
    }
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
