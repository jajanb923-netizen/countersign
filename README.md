# CounterSign

**A service counter that speaks both languages.** A Deaf customer signs at a
pharmacy, clinic, bank or school counter; Sign-Speak IRIS 5 turns the signing
into English for staff; staff type a reply and the customer gets it back as an
ASL avatar video **and** large text. Uncertain readings are never acted on —
below a confidence gate, CounterSign asks the signer to confirm, re-sign, or
type what they meant.

Built for the Sign-Speak IRIS 5 Hackathon (submit by 31 Dec 2026, 23:59 ET).

## Try it

- **Demo mode (default):** open `index.html` — no camera, no API key, no
  credits. “Simulate next signed turn” walks a full counter conversation,
  including the low-confidence repair step. Clearly labelled simulated.
- **Live API mode:** paste a **publishable** (`s8k_pk_`) Sign-Speak API key in
  *Live API settings*, turn the camera on (or upload an ASL video), record a
  signed turn. Recognition: `POST https://api.sign-speak.com/v1/sign/translations`
  (model `iris.5.glance`, per-counter `hint`, async 202 + polling; verified live
  2026-12-16, including the 0–1 `confidence` score that drives the repair gate).
  Avatar reply: `POST /v1/sign/generations` (model `slg.3.md`, avatar
  `v2-subject-1`).

Never paste a private/root key into a web page. The key stays in this tab's
session storage and is sent only to `api.sign-speak.com`.

## Run locally

```bash
python3 -m http.server 8765   # then open http://localhost:8765
node --test tests/core.test.js            # core logic tests
```

Camera recording needs a secure context (localhost or HTTPS).

## Privacy

CounterSign stores no video and no transcript on a server. In live mode clips
go to Sign-Speak for recognition under their API terms. Only sign, or upload
video of people who have consented.

## Files

- `index.html`, `styles.css`, `app.js` — the counter UI (vanilla, no build step)
- `core.js` — pure logic (confidence gate, response normalising, payloads), unit-tested
- `config.js` — endpoints/models/gate; read the verification notes at the top
- `mock.js` — demo-mode conversation scripts (simulated, labelled as such)
- `tests/core.test.js` — unit tests for the gate/normalising/payload logic
