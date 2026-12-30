// CounterSign core logic — pure functions, shared by the UI and node tests.
// Works in browser (window.CounterSignCore) and Node (module.exports).
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CounterSignCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Sign-Speak returns log base-e confidence; docs: recover 0-1 via EXP(confidence).
  function confidence01(logConfidence) {
    if (typeof logConfidence !== "number" || Number.isNaN(logConfidence)) return null;
    if (logConfidence > 0) return Math.min(1, logConfidence); // already 0-1, be lenient
    return Math.exp(logConfidence);
  }

  function gateDecision(conf01, gate) {
    if (conf01 === null || conf01 === undefined) return "unknown";
    return conf01 >= gate ? "accept" : "repair";
  }

  // Normalise a completed v1 sign.translation body into turns.
  // Verified live 2026-12-16: { id, status:"completed", text, confidence (0-1,
  // one score per request, no per-segment scores), segments:[{id,start,end,text}],
  // usage:{input_seconds} }. Legacy prediction[] shape kept as fallback.
  function normaliseRecognition(body) {
    if (!body || typeof body !== "object") return [];
    if (Array.isArray(body.segments)) {
      const conf01 = typeof body.confidence === "number" ? body.confidence : null;
      const turns = body.segments
        .map((s) => ({ text: String(s.text || "").trim(), conf01,
                       startSec: typeof s.start === "number" ? s.start : null,
                       endSec: typeof s.end === "number" ? s.end : null,
                       feedbackId: s.id || body.id || null }))
        .filter((t) => t.text.length > 0);
      if (!turns.length && body.text) {
        return [{ text: String(body.text).trim(), conf01, startSec: null, endSec: null, feedbackId: body.id || null }];
      }
      return turns;
    }
    const raw = Array.isArray(body.prediction) ? body.prediction : [];
    return raw
      .map((r) => {
        if (typeof r === "string") return { text: r, conf01: null, startSec: null, endSec: null };
        const logConf =
          typeof r.confidence === "number" ? r.confidence
          : typeof r.log_confidence === "number" ? r.log_confidence
          : typeof r.score === "number" ? r.score
          : null;
        return {
          text: String(r.prediction || r.text || "").trim(),
          conf01: confidence01(logConf),
          startSec: typeof r.timestamp_start_sec === "number" ? r.timestamp_start_sec : null,
          endSec: typeof r.timestamp_end_sec === "number" ? r.timestamp_end_sec : null,
          feedbackId: r.feedback_id || body.feedback_id || null,
        };
      })
      .filter((t) => t.text.length > 0);
  }

  // v1 payloads (verified live 2026-12-16). Async: POST -> 202 queued, poll GET /{id}.
  function buildRecognizePayload({ base64Video, mimeType, model, hint }) {
    return {
      model: model || "iris.5.glance",
      input: { data: base64Video, mime_type: mimeType || "video/mp4" },
      ...(hint ? { hint } : {}),
    };
  }

  function buildProducePayload({ english, avatarModel, avatar }) {
    return {
      model: avatarModel || "slg.3.md",
      avatar: avatar || "v2-subject-1",
      input: { text: english },
    };
  }

  function scenarioHint(scenario) {
    const hints = {
      pharmacy: "Conversation at a pharmacy counter about a prescription refill, dosage, allergies, and pickup time.",
      clinic: "Conversation at a clinic front desk about an appointment, insurance card, symptoms in general terms, and check-in.",
      bank: "Conversation at a bank service counter about an account, a card, a deposit, and opening hours.",
      school: "Conversation at a school office about enrollment, a child's class, forms, and meeting times.",
    };
    return hints[scenario] || "Conversation at a public service counter.";
  }

  // A session is an ordered list of turns: {role:'signer'|'staff', text, conf01?, status}
  function summariseSession(turns, scenarioLabel) {
    const lines = [`CounterSign session summary — ${scenarioLabel}`, ""];
    turns.forEach((t, i) => {
      const who = t.role === "signer" ? "Signer (ASL → English)" : "Staff (English → ASL avatar)";
      const conf = typeof t.conf01 === "number" ? ` [confidence ${Math.round(t.conf01 * 100)}%]` : "";
      const flag = t.status === "repaired" ? " [confirmed after repair]" : "";
      lines.push(`${i + 1}. ${who}: ${t.text}${conf}${flag}`);
    });
    lines.push("", "Generated locally in the browser. No video was stored by CounterSign.");
    return lines.join("\n");
  }

  function formatClock(sec) {
    if (typeof sec !== "number") return "";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  return {
    confidence01, gateDecision, normaliseRecognition,
    buildRecognizePayload, buildProducePayload, scenarioHint,
    summariseSession, formatClock,
  };
});
