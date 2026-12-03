import { modelIsInstalled } from "./ollama.js";

export function missingNames(configured, installed) {
  const missing = [];
  for (const name of configured) {
    const model = String(name || "").trim();
    if (!model || missing.includes(model)) continue;
    if (!modelIsInstalled(model, installed)) missing.push(model);
  }
  return missing;
}

function blankPull(name) {
  return { name, phase: "", percent: 0, error: "" };
}

export function applyPullEvent(model, layers, event) {
  if (!event || typeof event !== "object") return;
  if (event.error || event.status === "error") {
    model.error = String(event.error || "erro");
    model.phase = "error";
    return;
  }
  const phase = String(event.status || "");
  if (phase) model.phase = phase;
  const total = Number(event.total);
  const completed = Number(event.completed);
  if (event.digest && Number.isFinite(total) && total > 0) {
    layers.set(String(event.digest), {
      completed: Number.isFinite(completed) && completed > 0 ? completed : 0,
      total,
    });
    let received = 0;
    let announced = 0;
    for (const layer of layers.values()) {
      received += layer.completed;
      announced += layer.total;
    }
    if (announced > 0) {
      model.percent = Math.min(100, Math.round((received / announced) * 100));
    }
  }
  if (phase === "success") {
    model.phase = "success";
    model.percent = 100;
    model.error = "";
  }
}

async function pullOllamaModels(job, ollama) {
  await Promise.all(
    job.models.map(async (model) => {
      const layers = new Map();
      try {
        await ollama.pull(model.name, (event) =>
          applyPullEvent(model, layers, event)
        );
        if (!model.error && model.phase !== "success") {
          model.phase = "success";
          model.percent = 100;
        }
      } catch (error) {
        model.error = error.message || "erro";
        model.phase = "error";
      }
    })
  );
}

export function createSetup({ models, ollama }) {
  let job = null;
  let finished = Promise.resolve();

  function snapshot() {
    if (!job) return { status: "idle", models: [] };
    return {
      status: job.status,
      models: job.models.map((model) => ({
        name: model.name,
        phase: model.phase,
        percent: model.percent,
        error: model.error,
      })),
    };
  }

  async function start() {
    if (job?.status === "running") {
      return {
        status: "started",
        models: job.models.map((model) => model.name),
      };
    }
    const reach = await ollama.ensureRunning();
    if (reach !== "ready") return { status: "ollama_missing" };
    if (job?.status === "running") {
      return {
        status: "started",
        models: job.models.map((model) => model.name),
      };
    }
    let installed;
    try {
      installed = await ollama.listModels();
    } catch {
      return { status: "ollama_missing" };
    }
    const names = missingNames(models, installed);
    if (!names.length) return { status: "already_ready" };
    job = { status: "running", models: names.map(blankPull) };
    finished = pullOllamaModels(job, ollama).then(() => {
      job.status = job.models.some((model) => model.error) ? "error" : "done";
    });
    return { status: "started", models: names };
  }

  return { snapshot, start, whenFinished: () => finished };
}
