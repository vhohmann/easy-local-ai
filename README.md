# Easy Local AI

One button downloads local AI models onto this computer. The first download is large and needs the internet. After that, the models stay on this machine.

## If you do not use a terminal

1. Double-click `start.bat`.
2. If a window says Node.js is missing, install it from the page that opens, then double-click `start.bat` again.
3. A browser page opens. Click **Baixar agora**.
4. Wait until the page says it is done. Leave the black window open while it downloads. Closing that window stops the page.

If a program is still missing, the button opens the official install page. Install it, come back, and click the button again.

The page can switch between Portuguese and English.

## If you are adding this to your own project

In Cursor, the agent skill in `.cursor/skills/easy-local-ai/` describes how to embed this downloader (sidecar, vendor, or UI bridge). Read `SKILL.md` there first.

Edit `models.json`. That file is the only list of models. The names are Ollama model names. The defaults are `qwen2.5:7b` (answers) and `bge-m3` (meaning).

```json
{
  "models": ["qwen2.5:7b", "bge-m3"]
}
```

Start the page with `node server/index.js`, or `npm start`. It listens only on `http://127.0.0.1:8787`.

From another program on this computer:

- `GET /api/health` returns `ready`, `needs_download`, or `ollama_missing`, plus each configured model and whether it is installed.
- `POST /api/setup` with `{}` starts the download. Any model names in the body are ignored. The server pulls only the names in `models.json`, and only the ones that are not installed yet.
- `GET /api/setup` returns `idle`, `running`, `done`, or `error`, and for each model a `name`, `phase`, `percent`, and `error`.

A browser page on another site cannot start a download. Programs on this computer can call the API directly.

Node.js 18 or newer is required. There are no packages to install.

```text
npm test
```
