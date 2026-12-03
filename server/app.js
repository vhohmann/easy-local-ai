import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { modelIsInstalled } from "./ollama.js";
import { createSetup } from "./setup.js";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

function sendJson(response, status, body) {
  const payload = body == null ? "" : JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

function rejectOrigin(request) {
  const fetchSite = String(request.headers["sec-fetch-site"] || "").toLowerCase();
  if (fetchSite === "cross-site") return true;
  const origin = request.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host.toLowerCase() !==
      String(request.headers.host || "").toLowerCase();
  } catch {
    return true;
  }
}

async function drain(request) {
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_000_000) break;
  }
}

function staticFile(staticDir, pathname) {
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (!rel || rel.includes("\0")) return null;
  const root = path.resolve(staticDir);
  const file = path.resolve(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (!TYPES[path.extname(file)]) return null;
  return file;
}

export function createApplication({ models, ollama, staticDir }) {
  const setup = createSetup({ models, ollama });

  async function health() {
    const reach = await ollama.ensureRunning();
    if (reach !== "ready") {
      return {
        status: "ollama_missing",
        models: models.map((name) => ({ name, installed: false })),
      };
    }
    let installed = [];
    try {
      installed = await ollama.listModels();
    } catch {
      return {
        status: "ollama_missing",
        models: models.map((name) => ({ name, installed: false })),
      };
    }
    const rows = models.map((name) => ({
      name,
      installed: modelIsInstalled(name, installed),
    }));
    return {
      status: rows.every((row) => row.installed) ? "ready" : "needs_download",
      models: rows,
    };
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    const { pathname } = url;
    const method = request.method || "GET";
    try {
      if (pathname === "/api/health" && method === "GET") {
        return sendJson(response, 200, await health());
      }
      if (pathname === "/api/setup" && method === "GET") {
        return sendJson(response, 200, setup.snapshot());
      }
      if (pathname === "/api/setup" && method === "POST") {
        if (rejectOrigin(request)) {
          return sendJson(response, 403, {
            detail: "Origem não permitida.",
          });
        }
        await drain(request);
        return sendJson(response, 200, await setup.start());
      }
      if (method !== "GET" && method !== "HEAD") {
        return sendJson(response, 404, { detail: "Não encontrado." });
      }
      const file = staticFile(staticDir, pathname);
      if (!file) return sendJson(response, 404, { detail: "Não encontrado." });
      const info = await stat(file);
      if (!info.isFile()) {
        return sendJson(response, 404, { detail: "Não encontrado." });
      }
      response.writeHead(200, {
        "content-type": TYPES[path.extname(file)],
        "cache-control": "no-store",
        "content-length": info.size,
      });
      if (method === "HEAD") return response.end();
      createReadStream(file).pipe(response);
    } catch (error) {
      if (!response.headersSent) {
        sendJson(response, 500, {
          detail: error.message || "Erro interno.",
        });
      } else {
        response.destroy();
      }
    }
  });

  return { server, setup };
}
