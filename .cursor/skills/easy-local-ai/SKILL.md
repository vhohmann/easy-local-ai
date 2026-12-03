---
name: easy-local-ai
description: Embeds, copies, or sidecars the easy-local-ai one-click Ollama model downloader into larger Node or full-stack apps. Use whenever the user wants local model bootstrap, models.json pull lists, /api/health or /api/setup, Ollama pull progress UI, 127.0.0.1:8787 downloader, Windows double-click start.bat flows, or Memory Boy-style setup—even if they do not name easy-local-ai or Ollama explicitly.
---

# easy-local-ai integration

Teach the host project how to get missing Ollama models with one action, using this repo as the source of truth.

## Read first

| Need | File |
|------|------|
| HTTP contract | [references/api.md](references/api.md) |
| Sidecar vs vendor vs bridge | [references/integration-modes.md](references/integration-modes.md) |
| Implementation | `server/app.js`, `server/setup.js`, `server/ollama.js` |
| Tests / invariants | `test/setup.test.js` |
| End-user docs | `README.md` |

## Pick a mode

1. **Sidecar** — Host changes little; run `npm start` in an `easy-local-ai/` subfolder on port **8787**. Host code calls `http://127.0.0.1:8787/api/*` from the server (not from a browser on another origin).
2. **Vendor** — One Node process: copy `server/`, `static/`, `models.json`, merge routes into the host HTTP server via `createApplication` from `server/app.js`.
3. **UI bridge** — Host already has a setup panel: poll the same endpoints; see Memory Boy `static/app.js` (`POST` then poll `GET /api/setup`). Prefer sidecar or vendor for new projects; do not rewrite Memory Boy downloader unless asked.

Default for new work: **sidecar** if the host is large; **vendor** if you need a single port and one `node` command.

## Non-negotiable behaviors

Do not “simplify” these away:

1. **Model list** — Only `models.json`. `POST /api/setup` drains the body and **ignores** client model names.
2. **POST security** — `rejectOrigin` in `server/app.js` blocks cross-site/cross-origin browser POSTs. Local tools without a hostile `Origin` still work.
3. **Ollama missing** — Health and setup return `ollama_missing`; UI should send users to `https://ollama.com/download`.
4. **Progress** — `GET /api/setup` exposes per-model `name`, `phase`, `percent`, `error`; job `status` is `idle` | `running` | `done` | `error`.
5. **Dependencies** — Node ≥ 18, zero npm runtime dependencies for the downloader.
6. **Casual Windows users** — Keep or document `start.bat` and `EASY_LOCAL_AI_OPEN=1` when the parent app targets non-developers.

## Integration checklist

Copy and track in the task:

```
- [ ] Mode: sidecar | vendor | bridge
- [ ] models.json lists Ollama tags for chat + embed models the host needs
- [ ] Host gates features on GET /api/health (ready vs needs_download vs ollama_missing)
- [ ] One-click flow: POST /api/setup {}, then poll GET /api/setup until done or error
- [ ] Port 8787 free or changed in server/index.js (document for the host README)
- [ ] npm test in easy-local-ai (or adapted tests if vendored logic diverges)
- [ ] Host README: how to start downloader + link to references/api.md
- [ ] No secrets, no machine-specific paths in commits
```

## Typical host flow

```text
GET /api/health
  → ollama_missing     → open ollama.com/download, stop
  → ready              → enable local AI features
  → needs_download     → show setup button

POST /api/setup  (body {})
  → started | already_ready | ollama_missing

loop: GET /api/setup until status is done | error | idle (with care)
```

Poll interval: ~500ms–1s is enough; backoff on errors.

## Memory Boy

Memory Boy embeds the monolith pattern (`server/app.js`, `test/api.test.js`). Treat those tests as the contract when editing Memory Boy. For other repos, use this package rather than duplicating pull logic by hand.

## Anti-patterns

- Letting the browser POST setup from a public site without same-origin protection
- Accepting model names from the client body
- Adding npm deps for HTTP/Ollama when this repo already uses Node built-ins
- Shipping Ollama inside the repo (install is user-local)

## After integration

Run `npm test` in easy-local-ai. Manually smoke: health → setup → progress → ready with Ollama installed.