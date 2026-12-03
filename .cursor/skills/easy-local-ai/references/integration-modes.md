# Integration modes

## Sidecar

**When:** Parent repo is large; you want minimal diffs; devs can run two processes.

**Steps**

1. Add `easy-local-ai/` as a subfolder or git submodule (this repository).
2. Edit `easy-local-ai/models.json` for the host’s Ollama tags.
3. Document: `cd easy-local-ai && npm start` (or `start.bat` on Windows).
4. Host server calls `http://127.0.0.1:8787/api/health` and `/api/setup` (Node `fetch` or `http.request`).
5. Optional: reverse-proxy `/downloader/` → `127.0.0.1:8787` so one browser origin can use the static UI.

**Pros:** No merge conflicts in host `server/`. **Cons:** Second port and process.

## Vendor

**When:** Single command, single port, one deployment unit.

**Copy or merge**

- `server/app.js` — export `createApplication({ models, ollama, staticDir })`
- `server/setup.js`, `server/ollama.js`
- `static/`
- `models.json`

**Steps**

1. Instantiate `OllamaClient` (or inject a test double).
2. Load models the same way as `server/index.js` (`loadModels()` pattern).
3. Mount `createApplication(...).server` on the host port **or** forward `/api/health` and `/api/setup` to the same handlers.
4. Keep POST origin checks and `models.json`-only pulls.

**Pros:** One process. **Cons:** You own merges when easy-local-ai upstream changes.

## UI bridge

**When:** Host already has health/settings UI (e.g. Memory Boy).

**Steps**

1. Map UI “download models” to `POST /api/setup` with `{}`.
2. Poll `GET /api/setup` on an interval; render per-model `percent` / `error`.
3. On `ollama_missing`, link to `https://ollama.com/download`.
4. If downloader is sidecar-only, host backend proxies setup calls to 8787 instead of reimplementing pull logic.

Reference client pattern: Memory Boy `static/app.js` (search `api("/api/setup"`).

## Export surface

```js
import { createApplication } from "./server/app.js";
import { OllamaClient } from "./server/ollama.js";

const { server, setup } = createApplication({
  models: ["qwen2.5:7b", "bge-m3"],
  ollama: new OllamaClient(),
  staticDir: path.join(root, "static"),
});
```

`setup.whenFinished()` exists for tests; HTTP clients should use GET `/api/setup`.

## Anti-patterns

| Avoid | Why |
|-------|-----|
| Client-chosen model list in POST body | Breaks security and config contract; tests expect ignore |
| Public `POST /api/setup` without origin guard | Anyone could trigger large downloads on the user’s machine |
| Bundling Ollama binary in repo | Use official installer; `ensureRunning` may spawn `ollama serve` |
| CORS `*` + browser POST from random sites | Use server-side calls or same-origin proxy |

## Port and env

Default bind: `127.0.0.1:8787` (`server/index.js`). Change `port` if the host already uses 8787.

`EASY_LOCAL_AI_OPEN=1` — `start.bat` sets this so the browser opens after listen.