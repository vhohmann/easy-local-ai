import { spawn, spawnSync } from "node:child_process";

export class OllamaError extends Error {}

export function modelIsInstalled(model, installed) {
  return (
    installed.includes(model) ||
    (!model.includes(":") && installed.includes(`${model}:latest`))
  );
}

export async function readPullStream(body, onEvent) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const emit = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      throw new OllamaError("Ollama enviou um progresso inválido.");
    }
    onEvent(event);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        emit(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    emit(buffer);
  } finally {
    reader.releaseLock?.();
  }
}

function commandExists(name) {
  const finder = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(finder, [name], {
    windowsHide: true,
    stdio: "ignore",
  });
  return result.status === 0;
}

export class OllamaClient {
  constructor({
    url = "http://127.0.0.1:11434",
    fetchImpl = globalThis.fetch,
    commandExistsImpl = commandExists,
    spawnImpl = spawn,
  } = {}) {
    this.url = url.replace(/\/$/, "");
    this.fetchImpl = fetchImpl;
    this.commandExistsImpl = commandExistsImpl;
    this.spawnImpl = spawnImpl;
    this.starting = null;
  }

  async listModels() {
    let response;
    try {
      response = await this.fetchImpl(`${this.url}/api/tags`, {
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error) {
      throw new OllamaError(
        `Não foi possível conectar ao Ollama: ${error.message}`
      );
    }
    if (!response.ok) {
      throw new OllamaError(`Ollama recusou a solicitação (${response.status}).`);
    }
    const payload = await response.json();
    return (payload?.models || []).map((model) => model.name).filter(Boolean);
  }

  async ping() {
    try {
      await this.listModels();
      return true;
    } catch {
      return false;
    }
  }

  startServer() {
    const child = this.spawnImpl("ollama", ["serve"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref?.();
  }

  async ensureRunning() {
    if (await this.ping()) return "ready";
    if (!this.commandExistsImpl("ollama")) return "missing";
    if (!this.starting) {
      this.startServer();
      this.starting = this.waitUntilReady().finally(() => {
        this.starting = null;
      });
    }
    return (await this.starting) ? "ready" : "missing";
  }

  async waitUntilReady() {
    const started = Date.now();
    while (Date.now() - started < 8_000) {
      if (await this.ping()) return true;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    return false;
  }

  async pull(model, onEvent) {
    let response;
    try {
      // No timeout: a model download can outlast a normal request, and aborting it looks like a failure.
      response = await this.fetchImpl(`${this.url}/api/pull`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, stream: true }),
      });
    } catch (error) {
      throw new OllamaError(
        `Não foi possível conectar ao Ollama: ${error.message}`
      );
    }
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new OllamaError(
        `Ollama recusou a solicitação (${response.status}): ${detail}`
      );
    }
    if (!response.body) {
      throw new OllamaError("Ollama não enviou o progresso do download.");
    }
    await readPullStream(response.body, onEvent);
  }
}
