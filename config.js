// CounterSign configuration — API v1, verified live 2026-12-16 (see STATUS.md).
//   POST https://api.sign-speak.com/v1/sign/translations  (recognition, async 202 + poll GET /{id})
//   POST https://api.sign-speak.com/v1/sign/generations   (avatar, async 202 + poll GET /{id})
//   Auth: Authorization: Bearer <key> (preferred) or X-API-Key. CORS: any origin.
//   Portal keys are v1 keys; legacy unversioned paths reject them (401).
//   confidence: one 0-1 score per translation request (verified 0.968 on smoke clip).
// NEVER put a SECRET key here. Judge-facing key must be PUBLISHABLE (s8k_pk_)
// with a per-key quota cap set in the portal before embedding.
window.COUNTERSIGN_CONFIG = {
  apiBase: "https://api.sign-speak.com/v1",
  recognizePath: "/sign/translations",
  producePath: "/sign/generations",
  defaultModel: "iris.5.glance",
  models: ["iris.5.glimpse", "iris.5.glance", "iris.5.view", "iris.5.gaze"],
  avatarModel: "slg.3.md",
  avatar: "v2-subject-1",
  // Confidence gate: v1 confidence below this => ask signer to confirm/repair.
  confidenceGate: 0.55,
  maxClipSeconds: 45,
  pollIntervalMs: 2500,
  pollTimeoutMs: 180000,
};
