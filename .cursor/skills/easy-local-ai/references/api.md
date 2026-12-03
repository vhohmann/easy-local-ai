# easy-local-ai HTTP API

Base URL when running standalone: `http://127.0.0.1:8787`

All JSON responses use `cache-control: no-store`.

## GET /api/health

Returns whether Ollama is reachable and configured models are installed.

**Top-level `status`**

| Value | Meaning |
|-------|---------|
| `ready` | Ollama up; every name in `models.json` is installed |
| `needs_download` | Ollama up; at least one configured model missing |
| `ollama_missing` | Ollama not reachable (install or start Ollama) |

**`models`**: array of `{ name, installed }` for each entry in `models.json`.

## POST /api/setup

Starts pulling **only** missing models from `models.json`. Request body is drained and **not** used for model selection.

**403** when `rejectOrigin` fails (cross-site / hostile `Origin`).

**Response `status`**

| Value | Meaning |
|-------|---------|
| `started` | Pull job running (or already running) |
| `already_ready` | Nothing to pull |
| `ollama_missing` | Cannot reach Ollama |

May include `models`: string array of names being pulled.

## GET /api/setup

Snapshot of the current or last job.

**Top-level `status`**: `idle` | `running` | `done` | `error`

**`models`**: `{ name, phase, percent, error }`

- `percent` is 0–100 from Ollama layer events (`applyPullEvent` in `server/setup.js`).
- `phase` includes pull stream statuses and `success` / `error`.

## Static UI

`GET /` serves `static/index.html` (PT/EN). Same origin as the API so the built-in button can POST safely.

## Example poll sequence

```text
1. GET /api/health → needs_download
2. POST /api/setup → { "status": "started", "models": ["qwen2.5:7b"] }
3. GET /api/setup → { "status": "running", "models": [{ "name": "...", "percent": 42, ... }] }
4. repeat step 3 until status is "done" or "error"
5. GET /api/health → ready
```

Host apps on another port should call these URLs from **server-side** code or proxy through the same origin—do not expose unauthenticated cross-origin POST from arbitrary websites.