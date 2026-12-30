"use strict";
(function () {
  const CFG = window.COUNTERSIGN_CONFIG;
  const Core = window.CounterSignCore;
  const MOCK = window.COUNTERSIGN_MOCK;
  const $ = (id) => document.getElementById(id);

  const state = {
    mode: "demo", // 'demo' | 'live'
    scenario: "pharmacy",
    turns: [],
    mockIndex: 0,
    pendingRepair: null, // {text, conf01}
    stream: null,
    recorder: null,
    recChunks: [],
    recStartedAt: 0,
    recTimerId: null,
  };

  // ---------- helpers ----------
  function setStatus(msg) { $("statusLine").textContent = msg; }
  function confBadge(conf01) {
    if (typeof conf01 !== "number") return '<span class="conf-badge conf-unknown">confidence n/a</span>';
    const pct = Math.round(conf01 * 100);
    const cls = conf01 >= CFG.confidenceGate ? "conf-ok" : "conf-low";
    return `<span class="conf-badge ${cls}">${pct}% confident</span>`;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderTurns() {
    const list = $("turns");
    list.innerHTML = state.turns.map((t) => `
      <li class="turn ${t.role === "signer" ? "turn-signer" : "turn-staff"}">
        <div class="turn-who">${t.role === "signer" ? "Signer · ASL → English" : "Staff · English → ASL + text"}</div>
        <p class="turn-text">${escapeHtml(t.text)}</p>
        ${t.role === "signer" ? confBadge(t.conf01) : ""}
        ${t.status === "repaired" ? ' <span class="conf-badge conf-unknown">confirmed after repair</span>' : ""}
      </li>`).join("");
    $("emptyState").hidden = state.turns.length > 0;
    const has = state.turns.length > 0;
    $("btnSummary").disabled = !has;
    $("btnPrint").disabled = !has;
  }

  function renderQuickReplies() {
    const replies = MOCK[state.scenario].staffQuickReplies;
    $("quickReplies").innerHTML = replies
      .map((r, i) => `<button type="button" data-i="${i}">${escapeHtml(r)}</button>`).join("");
    $("quickReplies").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => { $("staffText").value = replies[Number(b.dataset.i)]; });
    });
  }

  // ---------- signer turns ----------
  function acceptSignerTurn(text, conf01, status) {
    state.turns.push({ role: "signer", text, conf01, status: status || "accepted" });
    state.pendingRepair = null;
    $("repairBox").hidden = true;
    renderTurns();
    setStatus("Signed turn understood. Staff can reply now.");
  }

  function handleRecognised(text, conf01) {
    if (Core.gateDecision(conf01, CFG.confidenceGate) === "repair") {
      state.pendingRepair = { text, conf01 };
      $("repairText").textContent = `“${text}”`;
      $("repairConf").textContent = `${Math.round(conf01 * 100)}% confident`;
      $("repairBox").hidden = false;
      $("repairType").value = "";
      setStatus("Low confidence — asking the signer to confirm before staff act on it.");
      $("btnRepairConfirm").focus();
      return;
    }
    acceptSignerTurn(text, conf01);
  }

  function simulateTurn() {
    const script = MOCK[state.scenario].signerTurns;
    if (state.mockIndex >= script.length) {
      setStatus("Demo script finished for this counter. Start over, pick another counter, or switch to Live API mode.");
      return;
    }
    const t = script[state.mockIndex++];
    handleRecognised(t.text, t.conf01);
  }

  // ---------- staff replies ----------
  async function sendStaffReply() {
    const text = $("staffText").value.trim();
    if (!text) { setStatus("Type a staff reply first."); return; }
    if (state.mode === "demo") {
      $("avatarPlaceholder").hidden = true;
      $("avatarVideo").hidden = true;
      $("avatarSim").hidden = false;
      $("avatarSimText").textContent = `Signing: “${text}”`;
      state.turns.push({ role: "staff", text });
      renderTurns();
      $("staffText").value = "";
      setStatus("Reply sent (simulated avatar + large text).");
      return;
    }
    // Live v1: POST /sign/generations -> 202 queued -> poll -> output.url (mp4).
    const key = getApiKey();
    if (!key) { setStatus("Paste a PUBLISHABLE API key in Live API settings first."); return; }
    setStatus("Asking Sign-Speak avatar to sign the reply\u2026");
    try {
      const res = await fetch(CFG.apiBase + CFG.producePath, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(Core.buildProducePayload({ english: text, avatarModel: CFG.avatarModel, avatar: CFG.avatar })),
      });
      if (!res.ok && res.status !== 202) throw new Error(`sign/generations HTTP ${res.status}`);
      let job = await res.json();
      if (job.status !== "completed") job = await pollJob(CFG.producePath, job.id, key);
      if (job.status !== "completed" || !job.output || !job.output.url) {
        throw new Error(`avatar job ${job.status || "unknown"}`);
      }
      const video = $("avatarVideo");
      video.src = job.output.url;
      video.hidden = false;
      $("avatarPlaceholder").hidden = true;
      $("avatarSim").hidden = true;
      video.play().catch(() => {});
      state.turns.push({ role: "staff", text });
      renderTurns();
      $("staffText").value = "";
      setStatus("Reply sent in ASL + large text.");
    } catch (err) {
      // Text must never be held hostage by the avatar call.
      state.turns.push({ role: "staff", text });
      renderTurns();
      setStatus(`Avatar call failed (${err.message}); large-text reply was still delivered.`);
    }
  }

  // ---------- live recognition ----------
  function getApiKey() {
    return ($("apiKey").value || sessionStorage.getItem("countersign_key") || "").trim();
  }
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1]);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  async function pollJob(path, id, key) {
    const deadline = Date.now() + CFG.pollTimeoutMs;
    while (Date.now() < deadline) {
      const res = await fetch(`${CFG.apiBase}${path}/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!res.ok) throw new Error(`poll HTTP ${res.status}`);
      const job = await res.json();
      if (["completed", "failed", "cancelled"].includes(job.status)) return job;
      await new Promise((r) => setTimeout(r, CFG.pollIntervalMs));
    }
    throw new Error("polling timed out");
  }

  async function recogniseBlob(blob) {
    const key = getApiKey();
    if (!key) { setStatus("Paste a PUBLISHABLE API key in Live API settings first."); return; }
    setStatus("Sending signed turn to IRIS 5\u2026");
    const base64Video = await blobToBase64(blob);
    const payload = Core.buildRecognizePayload({
      base64Video,
      mimeType: (blob.type || "video/mp4").split(";")[0],
      model: $("modelSelect").value || CFG.defaultModel,
      hint: Core.scenarioHint(state.scenario),
    });
    const res = await fetch(CFG.apiBase + CFG.recognizePath, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok && res.status !== 202) throw new Error(`sign/translations HTTP ${res.status}`);
    let job = await res.json();
    if (job.status !== "completed") {
      setStatus("Recognition queued, polling\u2026");
      job = await pollJob(CFG.recognizePath, job.id, key);
    }
    if (job.status !== "completed") throw new Error(`recognition job ${job.status || "unknown"}`);
    const turns = Core.normaliseRecognition(job);
    if (!turns.length) { setStatus("IRIS 5 returned no readable turn. Try again, framed head-to-waist."); return; }
    turns.forEach((t) => handleRecognised(t.text, t.conf01));
  }

  async function toggleCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
      $("cameraPreview").srcObject = null;
      $("videoPlaceholder").hidden = false;
      $("btnCamera").textContent = "Turn camera on";
      $("btnRecord").disabled = true;
      return;
    }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
      });
      $("cameraPreview").srcObject = state.stream;
      $("videoPlaceholder").hidden = true;
      $("btnCamera").textContent = "Turn camera off";
      $("btnRecord").disabled = false;
      setStatus("Camera on. Frame head, torso and both hands, then record.");
    } catch (err) {
      setStatus(`Camera unavailable (${err.name}). You can still upload an ASL video.`);
    }
  }

  function toggleRecord() {
    if (state.recorder && state.recorder.state === "recording") {
      state.recorder.stop();
      return;
    }
    state.recChunks = [];
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    state.recorder = new MediaRecorder(state.stream, { mimeType: mime });
    state.recorder.ondataavailable = (e) => { if (e.data.size) state.recChunks.push(e.data); };
    state.recorder.onstop = async () => {
      clearInterval(state.recTimerId);
      $("recIndicator").hidden = true;
      $("btnRecord").textContent = "Record signed turn";
      const blob = new Blob(state.recChunks, { type: mime });
      try { await recogniseBlob(blob); }
      catch (err) { setStatus(`Recognition failed: ${err.message}`); }
    };
    state.recorder.start();
    state.recStartedAt = Date.now();
    $("recIndicator").hidden = false;
    $("btnRecord").textContent = "Stop & recognise";
    state.recTimerId = setInterval(() => {
      const sec = Math.floor((Date.now() - state.recStartedAt) / 1000);
      $("recTimer").textContent = Core.formatClock(sec);
      if (sec >= CFG.maxClipSeconds) toggleRecord();
    }, 250);
  }

  // ---------- mode / wiring ----------
  function setMode(mode) {
    state.mode = mode;
    const live = mode === "live";
    $("modeDemo").classList.toggle("is-active", !live);
    $("modeLive").classList.toggle("is-active", live);
    $("modeDemo").setAttribute("aria-pressed", String(!live));
    $("modeLive").setAttribute("aria-pressed", String(live));
    document.querySelectorAll(".live-only").forEach((el) => { el.hidden = !live; });
    $("btnSimulate").parentElement.hidden = live;
    const banner = $("modeBanner");
    banner.className = "banner " + (live ? "banner-live" : "banner-demo");
    banner.innerHTML = live
      ? "<strong>Live API mode.</strong> Real IRIS 5 recognition + real ASL avatar. Paste a PUBLIC key in Live API settings (staff panel). Clips are sent to Sign-Speak; CounterSign stores nothing."
      : "<strong>Demo mode — simulated.</strong> No camera, no API key, no credits used. Press “Simulate next signed turn” to walk the full conversation, including the low-confidence repair step.";
    setStatus(live ? "Live mode. Add a public key, turn the camera on, sign a turn." : "Demo mode ready.");
  }

  function reset() {
    state.turns = [];
    state.mockIndex = 0;
    state.pendingRepair = null;
    $("repairBox").hidden = true;
    $("summaryOut").hidden = true;
    $("avatarSim").hidden = true;
    $("avatarPlaceholder").hidden = false;
    renderTurns();
    setStatus("New session. The signer goes first.");
  }

  function init() {
    const sel = $("modelSelect");
    sel.innerHTML = CFG.models.map((m) => `<option value="${m}"${m === CFG.defaultModel ? " selected" : ""}>${m}</option>`).join("");
    const saved = sessionStorage.getItem("countersign_key");
    if (saved) $("apiKey").value = saved;
    $("apiKey").addEventListener("change", () => sessionStorage.setItem("countersign_key", $("apiKey").value.trim()));

    $("modeDemo").addEventListener("click", () => setMode("demo"));
    $("modeLive").addEventListener("click", () => setMode("live"));
    $("scenario").addEventListener("change", (e) => { state.scenario = e.target.value; reset(); renderQuickReplies(); });
    $("btnSimulate").addEventListener("click", simulateTurn);
    $("btnSendStaff").addEventListener("click", sendStaffReply);
    $("btnCamera").addEventListener("click", toggleCamera);
    $("btnRecord").addEventListener("click", toggleRecord);
    $("fileUpload").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { await recogniseBlob(f); } catch (err) { setStatus(`Recognition failed: ${err.message}`); }
      e.target.value = "";
    });
    $("btnRepairConfirm").addEventListener("click", () => {
      if (state.pendingRepair) acceptSignerTurn(state.pendingRepair.text, state.pendingRepair.conf01, "repaired");
    });
    $("btnRepairResign").addEventListener("click", () => {
      state.pendingRepair = null;
      $("repairBox").hidden = true;
      setStatus(state.mode === "demo" ? "Re-signing simulated: press “Simulate next signed turn”." : "Sign it again — record a new turn.");
    });
    $("btnRepairTyped").addEventListener("click", () => {
      const typed = $("repairType").value.trim();
      if (!typed) { setStatus("Type the corrected sentence first."); return; }
      acceptSignerTurn(typed, state.pendingRepair ? state.pendingRepair.conf01 : null, "repaired");
    });
    $("btnSummary").addEventListener("click", async () => {
      const text = Core.summariseSession(state.turns, MOCK[state.scenario].label);
      $("summaryOut").textContent = text;
      $("summaryOut").hidden = false;
      try { await navigator.clipboard.writeText(text); setStatus("Summary copied and shown below."); }
      catch { setStatus("Summary shown below (clipboard unavailable)."); }
    });
    $("btnPrint").addEventListener("click", () => {
      $("summaryOut").textContent = Core.summariseSession(state.turns, MOCK[state.scenario].label);
      $("summaryOut").hidden = false;
      window.print();
    });
    $("btnReset").addEventListener("click", reset);

    renderQuickReplies();
    renderTurns();
    setMode("demo");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
