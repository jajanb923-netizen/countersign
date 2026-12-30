# AGENTS.md

CounterSign — two-way service counter for Deaf customers, Sign-Speak IRIS 5.

## Run / test

```bash
python3 -m http.server 8765   # open http://localhost:8765 (demo mode default)
node --test tests/core.test.js
```

## Rules for agents working here

- API v1 only: `https://api.sign-speak.com/v1/sign/translations` +
  `/sign/generations` (async 202 + poll). Legacy unversioned paths reject
  portal keys with 401 — never "fix" a 401 by asking for a re-copied key.
- Never commit any API key. Browser/judge key must be publishable (`s8k_pk_`)
  with a per-key quota cap set in the portal first; secret keys never ship.
- Demo mode is simulated and must stay labelled as such; never present mock
  turns as live recognition.
- Below the confidence gate, staff must not act — keep the repair flow intact.
