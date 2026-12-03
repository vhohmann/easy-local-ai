import assert from "node:assert/strict";
import { once } from "node:events";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createApplication } from "../server/app.js";
import { applyPullEvent, createSetup } from "../server/setup.js";

test("missing models are pulled, installed models are skipped, and percent comes from layer bytes", async () => {
  const model = { name: "qwen2.5:7b", phase: "", percent: 0, error: "" };
  const layers = new Map();
  applyPullEvent(model, layers, {
    status: "downloading",
    digest: "a",
    total: 100,
    completed: 50,
  });
  applyPullEvent(model, layers, {
    status: "downloading",
    digest: "b",
    total: 100,
    completed: 0,
  });
  assert.equal(model.percent, 25);

  const pulls = [];
  const setup = createSetup({
    models: ["qwen2.5:7b", "bge-m3"],
    ollama: {
      async ensureRunning() {
        return "ready";
      },
      async listModels() {
        return ["bge-m3:latest"];
      },
      async pull(name, onEvent) {
        pulls.push(name);
        onEvent({
          status: "downloading",
          digest: "layer-a",
          total: 100,
          completed: 40,
        });
        onEvent({
          status: "downloading",
          digest: "layer-b",
          total: 100,
          completed: 60,
        });
        assert.equal(setup.snapshot().models[0].percent, 50);
        onEvent({ status: "success" });
      },
    },
  });

  const started = await setup.start();
  assert.equal(started.status, "started");
  assert.deepEqual(started.models, ["qwen2.5:7b"]);
  assert.deepEqual(pulls, ["qwen2.5:7b"]);
  await setup.whenFinished();
  const done = setup.snapshot();
  assert.equal(done.status, "done");
  assert.equal(done.models[0].name, "qwen2.5:7b");
  assert.equal(done.models[0].percent, 100);
});

test("a model name in the POST body is ignored", async () => {
  const pulls = [];
  const { server } = createApplication({
    models: ["qwen2.5:7b"],
    staticDir: path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "static"),
    ollama: {
      async ensureRunning() {
        return "ready";
      },
      async listModels() {
        return [];
      },
      async pull(name, onEvent) {
        pulls.push(name);
        onEvent({ status: "success" });
      },
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/setup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "stolen", models: ["other"] }),
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.models, ["qwen2.5:7b"]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.deepEqual(pulls, ["qwen2.5:7b"]);
  } finally {
    server.close();
  }
});
