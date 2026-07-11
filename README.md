# ICARVS

Awwwards-bar art/manifesto scroll experience: a photorealistic Icarus transforms down an
abstraction ladder — photo → marble → facet → wire → point — as ONE persistent
colored-particle material. Special Elite lowercase voice, cream / ink / one red, flat red
sun as the continuity anchor. Ends in a Gavika mark.

- Port: **5130** (strict — if taken, it's already running; never reassign)
- Stack: Vite + three.js (vanilla)
- Design law: `ObsidianPKM\claude-refs\memory\feedback_ui_design.md` (2026-07-10 north star)

## Pipeline

1. **Foundry (offline, needs `OPENAI_API_KEY`):** `npm run foundry`
   Generates `public/plates/00-photo.png`, then EDITS the same plate down the ladder
   (`01-marble.png`; `-- --full` adds `02-facet` + `03-wire`). Editing the master —
   never regenerating — is what keeps the composition locked. Key stays in env; nothing
   ships to the client. `FOUNDRY_QUALITY=high` for final plates.
2. **Runtime:** `npm run dev` → http://localhost:5130
   The browser samples the plates into ~130k colored particles and morphs them in a
   vertex shader, scrubbed by scroll.

## Gate 0 (current state)

The spike Ian judges before anything else is built: photo-dust dissolving into
marble-dust on scroll. If plate consistency or the photo-particle look doesn't hit,
the concept dies here for pennies.
