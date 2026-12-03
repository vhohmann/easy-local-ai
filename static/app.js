const COPY = {
  pt: {
    title: "Baixar a inteligência neste computador",
    lede: "Um clique baixa o que ainda não está aqui. A primeira vez é grande e precisa de internet. Depois, fica neste computador.",
    download: "Baixar agora",
    busy: "Baixando…",
    checking: "Olhando se este computador já tem o que precisa.",
    missing:
      "Falta um programa neste computador. Clique no botão para abrir a página oficial e instalar.",
    opened:
      "Abrimos a página oficial. Quando a instalação terminar, volte aqui e clique de novo.",
    ready: "Pronto. Já está neste computador.",
    started: "O download começou. Deixe esta janela aberta.",
    failed: "O download parou. Clique de novo para tentar outra vez.",
    already: "Já está tudo neste computador.",
    phase: {
      "": "Começando",
      "pulling manifest": "Preparando",
      downloading: "Baixando",
      verifying: "Conferindo",
      success: "Pronto",
      error: "Parou",
    },
    lang: "EN",
    pageTitle: "Baixar a inteligência neste computador",
  },
  en: {
    title: "Download the intelligence on this computer",
    lede: "One click downloads whatever is still missing. The first time is large and needs the internet. After that, it stays on this computer.",
    download: "Download now",
    busy: "Downloading…",
    checking: "Checking whether this computer already has what it needs.",
    missing:
      "A program is missing on this computer. Click the button to open the official page and install it.",
    opened:
      "We opened the official page. When the installation finishes, come back and click again.",
    ready: "Done. It is already on this computer.",
    started: "The download has started. Leave this window open.",
    failed: "The download stopped. Click again to try once more.",
    already: "Everything is already on this computer.",
    phase: {
      "": "Starting",
      "pulling manifest": "Preparing",
      downloading: "Downloading",
      verifying: "Checking",
      success: "Done",
      error: "Stopped",
    },
    lang: "PT",
    pageTitle: "Download the intelligence on this computer",
  },
};

const OLLAMA_DOWNLOAD = "https://ollama.com/download";
const state = {
  lang: "pt",
  polling: false,
};

const dom = {
  title: document.querySelector("#title"),
  lede: document.querySelector("#lede"),
  note: document.querySelector("#note"),
  download: document.querySelector("#download"),
  bars: document.querySelector("#bars"),
  lang: document.querySelector("#lang"),
};

function text(key) {
  return COPY[state.lang][key];
}

function phaseLabel(phase, percent) {
  const table = COPY[state.lang].phase;
  if (table[phase]) return table[phase];
  if (percent > 0) return table.downloading;
  return table[""];
}

function applyLanguage() {
  document.documentElement.lang = state.lang === "en" ? "en" : "pt-BR";
  document.title = text("pageTitle");
  dom.title.textContent = text("title");
  dom.lede.textContent = text("lede");
  dom.lang.textContent = text("lang");
  dom.lang.setAttribute(
    "aria-label",
    state.lang === "en" ? "Mudar para português" : "Switch to English"
  );
  if (dom.download.disabled && state.polling) dom.download.textContent = text("busy");
  else if (!dom.download.disabled) dom.download.textContent = text("download");
  try {
    localStorage.setItem("easy-local-ai-lang", state.lang);
  } catch {
    /* storage unavailable */
  }
}

function setNote(key) {
  dom.note.textContent = key ? text(key) : "";
}

function renderBars(models) {
  dom.bars.replaceChildren();
  if (!Array.isArray(models) || !models.length) return;
  for (const model of models) {
    const percent = Math.max(
      0,
      Math.min(100, Math.round(Number(model.percent) || 0))
    );
    const phase = model.error
      ? `${phaseLabel("error", percent)}. ${model.error}`
      : `${phaseLabel(model.phase, percent)} ${percent}%`;
    const fill = document.createElement("span");
    fill.style.width = `${percent}%`;
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(percent));
    bar.setAttribute("aria-label", model.name);
    bar.append(fill);
    const name = document.createElement("p");
    name.className = "model-name";
    name.textContent = model.name;
    const line = document.createElement("p");
    line.className = "model-phase";
    line.textContent = phase;
    const block = document.createElement("div");
    block.append(name, line, bar);
    dom.bars.append(block);
  }
}

async function readJson(response) {
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function refreshSetup() {
  const progress = await readJson(await fetch("/api/setup"));
  renderBars(progress.models);
  if (progress.status === "idle") {
    state.polling = false;
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    setNote("failed");
    return;
  }
  if (progress.status === "running") {
    setNote("started");
    if (!state.polling) return;
    window.setTimeout(() => {
      refreshSetup().catch(() => {
        if (state.polling) window.setTimeout(refreshSetup, 1000);
      });
    }, 1000);
    return;
  }
  state.polling = false;
  dom.download.disabled = false;
  dom.download.textContent = text("download");
  if (progress.status === "done") setNote("ready");
  else if (progress.status === "error") setNote("failed");
}

async function download() {
  dom.download.disabled = true;
  dom.download.textContent = text("busy");
  setNote("checking");
  const health = await readJson(await fetch("/api/health"));
  if (health.status === "ollama_missing") {
    window.open(OLLAMA_DOWNLOAD, "_blank", "noopener,noreferrer");
    setNote("opened");
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    return;
  }
  if (health.status === "ready") {
    setNote("ready");
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    return;
  }
  const result = await readJson(
    await fetch("/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
  );
  if (result.status === "ollama_missing") {
    window.open(OLLAMA_DOWNLOAD, "_blank", "noopener,noreferrer");
    setNote("opened");
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    return;
  }
  if (result.status === "already_ready") {
    setNote("already");
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    return;
  }
  state.polling = true;
  setNote("started");
  await refreshSetup();
}

async function load() {
  try {
    state.lang = localStorage.getItem("easy-local-ai-lang") === "en" ? "en" : "pt";
  } catch {
    state.lang = "pt";
  }
  applyLanguage();
  setNote("checking");
  dom.download.disabled = true;
  try {
    const health = await readJson(await fetch("/api/health"));
    if (health.status === "ready") setNote("ready");
    else if (health.status === "ollama_missing") setNote("missing");
    else setNote("");
  } catch {
    setNote("failed");
  }
  dom.download.disabled = false;
  dom.download.textContent = text("download");
}

dom.lang.addEventListener("click", () => {
  state.lang = state.lang === "en" ? "pt" : "en";
  applyLanguage();
});

dom.download.addEventListener("click", () => {
  download().catch(() => {
    state.polling = false;
    dom.download.disabled = false;
    dom.download.textContent = text("download");
    setNote("failed");
  });
});

load();
