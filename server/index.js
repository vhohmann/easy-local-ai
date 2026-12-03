import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createApplication } from "./app.js";
import { OllamaClient } from "./ollama.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const host = "127.0.0.1";
const port = 8787;

const major = Number(process.versions.node.split(".")[0]);
if (major < 18) {
  console.error("Instale o Node.js 18 ou mais novo em https://nodejs.org/");
  process.exit(1);
}

function loadModels() {
  const file = path.join(rootDir, "models.json");
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    console.error("Não foi possível ler models.json.");
    process.exit(1);
  }
  const models = Array.isArray(parsed.models)
    ? parsed.models.map((name) => String(name || "").trim()).filter(Boolean)
    : [];
  if (!models.length || parsed.models.some((name) => typeof name !== "string")) {
    console.error("models.json precisa de uma lista de nomes de modelo.");
    process.exit(1);
  }
  return [...new Set(models)];
}

function openBrowser(url) {
  if (process.env.EASY_LOCAL_AI_OPEN !== "1") return;
  const command =
    process.platform === "win32"
      ? spawn("cmd", ["/c", "start", "", url], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        })
      : process.platform === "darwin"
        ? spawn("open", [url], { detached: true, stdio: "ignore" })
        : spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
  command.unref?.();
}

const { server } = createApplication({
  models: loadModels(),
  ollama: new OllamaClient(),
  staticDir: path.join(rootDir, "static"),
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error("O programa já está aberto. Use a janela do navegador.");
    console.error("The program is already open. Use the browser window.");
    process.exit(1);
  }
  throw error;
});

server.listen(port, host, () => {
  const url = `http://${host}:${port}`;
  console.log(url);
  console.log("Deixe esta janela aberta. Fechar ela encerra o programa.");
  console.log("Leave this window open. Closing it stops the program.");
  openBrowser(url);
});
