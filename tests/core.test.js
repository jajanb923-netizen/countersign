const test = require("node:test");
const assert = require("node:assert");
const Core = require("../core.js");

test("confidence01 converts log base-e per docs", () => {
  assert.ok(Math.abs(Core.confidence01(Math.log(0.9)) - 0.9) < 1e-9);
  assert.strictEqual(Core.confidence01(0), 1);
  assert.strictEqual(Core.confidence01(null), null);
  assert.strictEqual(Core.confidence01("x"), null);
});

test("gateDecision routes low confidence to repair", () => {
  assert.strictEqual(Core.gateDecision(0.91, 0.55), "accept");
  assert.strictEqual(Core.gateDecision(0.42, 0.55), "repair");
  assert.strictEqual(Core.gateDecision(null, 0.55), "unknown");
});

test("normaliseRecognition handles documented region shape", () => {
  const body = {
    feedback_id: "fb1",
    prediction: [
      { prediction: "I need a refill.", confidence: Math.log(0.91), timestamp_start_sec: 0.5, timestamp_end_sec: 3.2, finished: true },
      { prediction: "  ", confidence: Math.log(0.5) },
      { prediction: "Thank you.", log_confidence: Math.log(0.4) },
    ],
  };
  const turns = Core.normaliseRecognition(body);
  assert.strictEqual(turns.length, 2);
  assert.strictEqual(turns[0].text, "I need a refill.");
  assert.ok(Math.abs(turns[0].conf01 - 0.91) < 1e-9);
  assert.ok(Math.abs(turns[1].conf01 - 0.4) < 1e-9);
  assert.deepStrictEqual(Core.normaliseRecognition(null), []);
  assert.deepStrictEqual(Core.normaliseRecognition({}), []);
});

test("payload builders match v1 fields (verified live 2026-12-16)", () => {
  const rec = Core.buildRecognizePayload({ base64Video: "AAAA", mimeType: "video/webm", model: "iris.5.gaze", hint: "pharmacy" });
  assert.deepStrictEqual(rec, {
    model: "iris.5.gaze",
    input: { data: "AAAA", mime_type: "video/webm" },
    hint: "pharmacy",
  });
  const prod = Core.buildProducePayload({ english: "Hello" });
  assert.deepStrictEqual(prod, { model: "slg.3.md", avatar: "v2-subject-1", input: { text: "Hello" } });
});

test("normaliseRecognition handles verified v1 translation shape", () => {
  const body = {
    id: "slrtx_x", status: "completed", text: "Your refill.",
    confidence: 0.968070222042302,
    segments: [{ id: "seg_1", start: 0.3, end: 1.067, text: "Your refill." }],
    usage: { input_seconds: 1.6 },
  };
  const turns = Core.normaliseRecognition(body);
  assert.strictEqual(turns.length, 1);
  assert.strictEqual(turns[0].text, "Your refill.");
  assert.ok(Math.abs(turns[0].conf01 - 0.968070222042302) < 1e-12);
  assert.strictEqual(Core.gateDecision(turns[0].conf01, 0.55), "accept");
});

test("scenarioHint + summary", () => {
  assert.match(Core.scenarioHint("pharmacy"), /pharmacy/);
  const s = Core.summariseSession(
    [{ role: "signer", text: "Hi", conf01: 0.9 }, { role: "staff", text: "Hello", status: "repaired" }],
    "Pharmacy counter"
  );
  assert.match(s, /Signer \(ASL → English\): Hi \[confidence 90%\]/);
  assert.match(s, /Staff/);
});

test("mock script: every scenario has a repair-triggering turn", () => {
  global.window = {};
  require("../mock.js");
  const mock = global.window.COUNTERSIGN_MOCK;
  for (const [key, sc] of Object.entries(mock)) {
    assert.ok(sc.signerTurns.some((t) => t.conf01 < 0.55), `${key} needs a low-confidence turn`);
    assert.ok(sc.signerTurns.some((t) => t.conf01 >= 0.55), `${key} needs an accepted turn`);
    assert.ok(sc.staffQuickReplies.length >= 3, `${key} quick replies`);
  }
});
