import { cancelTrace, traceImage } from "./inkvec";
import {
  DEFAULT_TRACE,
  FORMATS,
  type Format,
  inkvecOptions,
  load,
  MM_PER_UNIT,
  normalizeOutput,
  normalizeTrace,
  type OutputSettings,
  PNG_SCALES,
  prepareFor,
  save,
  type TraceSettings,
  UNITS,
  type Unit,
} from "./settings";
import { type IconName, iconSvg } from "./ui/icons";

const NODE_WARNING_THRESHOLD = 500;
const CUT_LINE = "1E66FF";
const TRACE_KEY = "vectorfy-trace";
const OUTPUT_KEY = "vectorfy-output";

const SUPPORTED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
];

const PT = document.documentElement.lang.toLowerCase().startsWith("pt");

const T = PT
  ? {
      formats: "PNG, JPG, WEBP, GIF, BMP ou AVIF",
      drop: "Solte aqui uma ou várias imagens (PNG, JPG, WEBP, GIF, BMP ou AVIF)",
      hint: "ou clique para escolher os arquivos",
      choose: "Escolher imagens",
      privacy: "As imagens nunca saem desta aba.",
      original: "Original",
      vector: "Resultado",
      files: "Arquivos",
      remove: (n: string) => `Remover ${n}`,
      clear: "Limpar lista",
      waiting: "na fila",
      tracingItem: "vetorizando…",
      failedItem: "falhou",
      nodes: (n: number) => `${n} nós`,
      traceTitle: "Vetorização",
      style: "Estilo",
      styles: { color: "Cores", cut: "Corte (preto e branco)" },
      cutNote:
        "Tudo que for mais escuro que o limiar vira contorno. As linhas aparecem em azul sobre a imagem.",
      threshold: "Limiar",
      invert: "Inverter (traçar o claro)",
      blur: "Suavizar antes (px)",
      mode: "Motor",
      modes: { quality: "Qualidade", balanced: "Equilibrado", fast: "Rápido" },
      colors: "Cores no máximo",
      detail: "Detalhe",
      detailLow: "menos",
      detailHigh: "mais",
      minArea: "Ignorar manchas até (px²)",
      background: "Remover o fundo",
      mono: "Só preto e branco",
      strokes: "Detectar linhas como traço",
      reset: "Restaurar padrões",
      outputTitle: "Tamanho e corte",
      unit: "Unidade",
      units: { px: "pixels", mm: "milímetros", in: "polegadas" },
      width: "Largura",
      height: (h: string) => `Altura: ${h}`,
      outline: "Só contorno, para corte e gravação",
      dxfMode: "Entidades do DXF",
      dxfModes: {
        primitives: "Círculos, arcos e linhas",
        polylines: "Polilinhas fechadas",
      },
      pngScale: "Escala do PNG",
      pngDpi: "PNG a 300 dpi no tamanho escolhido",
      epsNote:
        "EPS não tem transparência: cores translúcidas viram a cor sobre branco.",
      format: "Formato do arquivo",
      download: (f: string) => `Baixar ${f}`,
      downloadAll: (n: number) => `Baixar os ${n} em .zip`,
      exportFailed: (m: string) => `Não consegui gerar o arquivo (${m}).`,
      reading: "Lendo a imagem…",
      tracing: (i: number, n: number) =>
        n > 1 ? `Vetorizando ${i} de ${n}…` : "Vetorizando…",
      unsupported: (name: string, f: string) =>
        `${name}: esse tipo de arquivo não é aceito. Escolha ${f}.`,
      failed: (m: string, f: string) =>
        `Não consegui abrir essa imagem (${m}). Escolha um arquivo ${f} que o seu navegador consiga ler.`,
      heavy: (n: number) =>
        `Esse resultado tem ${n} nós, então pode ser difícil de editar. Reduza as cores ou o detalhe, ou use uma imagem de origem mais limpa.`,
      details: (n: number, size: string, s: string) =>
        `${n} nós · ${size} · ${s} s`,
      alt: "Original",
      altVector: "Resultado vetorizado",
    }
  : {
      formats: "PNG, JPG, WEBP, GIF, BMP or AVIF",
      drop: "Drop one or more PNG, JPG, WEBP, GIF, BMP or AVIF images here",
      hint: "or click to choose files",
      choose: "Choose images",
      privacy: "Your images never leave this tab.",
      original: "Original",
      vector: "Result",
      files: "Files",
      remove: (n: string) => `Remove ${n}`,
      clear: "Clear list",
      waiting: "queued",
      tracingItem: "vectorizing…",
      failedItem: "failed",
      nodes: (n: number) => `${n} nodes`,
      traceTitle: "Vectorizing",
      style: "Style",
      styles: { color: "Colors", cut: "Cut (black and white)" },
      cutNote:
        "Everything darker than the threshold becomes an outline. The lines show in blue over the image.",
      threshold: "Threshold",
      invert: "Invert (trace the light parts)",
      blur: "Smooth first (px)",
      mode: "Engine",
      modes: { quality: "Quality", balanced: "Balanced", fast: "Fast" },
      colors: "Colors at most",
      detail: "Detail",
      detailLow: "less",
      detailHigh: "more",
      minArea: "Ignore specks up to (px²)",
      background: "Remove the background",
      mono: "Black and white only",
      strokes: "Detect lines as strokes",
      reset: "Restore defaults",
      outputTitle: "Size and cutting",
      unit: "Unit",
      units: { px: "pixels", mm: "millimeters", in: "inches" },
      width: "Width",
      height: (h: string) => `Height: ${h}`,
      outline: "Outline only, for cutting and engraving",
      dxfMode: "DXF entities",
      dxfModes: {
        primitives: "Circles, arcs and lines",
        polylines: "Closed polylines",
      },
      pngScale: "PNG scale",
      pngDpi: "PNG at 300 dpi at the chosen size",
      epsNote:
        "EPS has no transparency: see-through colors become the color over white.",
      format: "File format",
      download: (f: string) => `Download ${f}`,
      downloadAll: (n: number) => `Download all ${n} as .zip`,
      exportFailed: (m: string) => `Could not create the file (${m}).`,
      reading: "Reading image…",
      tracing: (i: number, n: number) =>
        n > 1 ? `Vectorizing ${i} of ${n}…` : "Vectorizing…",
      unsupported: (name: string, f: string) =>
        `${name}: that file type is not supported. Choose ${f}.`,
      failed: (m: string, f: string) =>
        `Could not read this image (${m}). Choose a ${f} file your browser can decode.`,
      heavy: (n: number) =>
        `This result has ${n} nodes, so it may be hard to edit. Lower the colors or the detail, or use a cleaner source image.`,
      details: (n: number, size: string, s: string) =>
        `${n} nodes · ${size} · ${s} s`,
      alt: "Original",
      altVector: "Vectorized result",
    };

const FORMAT_SET = T.formats;

const option = (value: string, label: string) =>
  `<option value="${value}">${label}</option>`;

const MARKUP = `
  <button class="dropzone" id="dropzone" type="button">
    <span class="drop-action">
      <span class="drop-action-icon" data-icon="openImage" aria-hidden="true"></span>
      <span>${T.choose}</span>
    </span>
    <span class="dropzone-title">${T.drop}</span>
    <span class="dropzone-hint">${T.hint}</span>
    <span class="privacy">${T.privacy}</span>
  </button>
  <input
    id="file"
    type="file"
    multiple
    accept="${SUPPORTED_TYPES.join(",")}"
    aria-label="${T.choose}"
    class="visually-hidden"
    tabindex="-1"
  />

  <p class="status" id="status" role="status" aria-live="polite" hidden>
    <span class="status-icon" id="status-icon" data-icon="load" aria-hidden="true" hidden></span>
    <span class="status-text" id="status-text"></span>
  </p>
  <p class="visually-hidden" id="announce" aria-live="polite"></p>

  <section class="result" id="result" hidden>
    <div class="previews">
      <div class="panel">
        <h2>${T.original}</h2>
        <div class="preview">
          <img id="original" alt="${T.alt}" />
        </div>
      </div>
      <div class="panel">
        <h2>${T.vector}</h2>
        <div class="preview">
          <img id="vector-under" alt="" hidden />
          <img id="vector" alt="${T.altVector}" />
        </div>
      </div>
    </div>

    <div class="queue-wrap" id="queue-wrap" hidden>
      <div class="queue-head">
        <h2 id="queue-title">${T.files}</h2>
        <button class="link-button" id="clear" type="button">${T.clear}</button>
      </div>
      <ul class="queue" id="queue" aria-labelledby="queue-title"></ul>
    </div>

    <div class="actions">
      <fieldset class="format" id="format">
        <legend class="visually-hidden">${T.format}</legend>
        ${FORMATS.map(
          (f) =>
            `<label><input type="radio" name="format" id="format-${f}" value="${f}" /><span>${f.toUpperCase()}</span></label>`,
        ).join("")}
      </fieldset>
      <button class="download" id="download" type="button" disabled>
        <span class="download-icon" data-icon="download" aria-hidden="true"></span>
        <span id="download-label">${T.download("SVG")}</span>
      </button>
      <button class="download download-all" id="download-all" type="button" hidden>
        <span class="download-icon" data-icon="download" aria-hidden="true"></span>
        <span id="download-all-label"></span>
      </button>
      <p class="details" id="details"></p>
    </div>

    <p class="warning" id="complexity" role="alert" hidden>
      <span class="warning-icon" data-icon="warning" aria-hidden="true"></span>
      <span id="complexity-text"></span>
    </p>

    <div class="settings">
      <details class="settings-group" open>
        <summary>${T.outputTitle}</summary>
        <div class="fields">
          <label class="field" for="out-unit">
            <span class="field-label">${T.unit}</span>
            <select id="out-unit">${UNITS.map((u) => option(u, T.units[u])).join("")}</select>
          </label>
          <label class="field" for="out-width" id="out-width-field">
            <span class="field-label">${T.width}</span>
            <input id="out-width" type="number" inputmode="decimal" min="0.01" step="any" />
          </label>
          <p class="field-note" id="out-height"></p>
          <label class="check" for="out-outline">
            <input id="out-outline" type="checkbox" />
            <span>${T.outline}</span>
          </label>
          <label class="field" for="out-dxf" id="out-dxf-field">
            <span class="field-label">${T.dxfMode}</span>
            <select id="out-dxf">${(["primitives", "polylines"] as const).map((m) => option(m, T.dxfModes[m])).join("")}</select>
          </label>
          <label class="field" for="out-png" id="out-png-field">
            <span class="field-label">${T.pngScale}</span>
            <select id="out-png">${PNG_SCALES.map((s) => option(String(s), `${s}×`)).join("")}</select>
          </label>
          <p class="field-note" id="out-note"></p>
        </div>
      </details>

      <details class="settings-group" open>
        <summary>${T.traceTitle}</summary>
        <div class="fields">
          <label class="field" for="opt-style">
            <span class="field-label">${T.style}</span>
            <select id="opt-style">${(["color", "cut"] as const).map((s) => option(s, T.styles[s])).join("")}</select>
          </label>
          <p class="field-note" id="opt-cut-note">${T.cutNote}</p>
          <label class="field range" for="opt-threshold" id="opt-threshold-field">
            <span class="field-label">${T.threshold} <output id="opt-threshold-value" for="opt-threshold"></output></span>
            <input id="opt-threshold" type="range" min="1" max="254" step="1" />
          </label>
          <label class="field range" for="opt-blur" id="opt-blur-field">
            <span class="field-label">${T.blur} <output id="opt-blur-value" for="opt-blur"></output></span>
            <input id="opt-blur" type="range" min="0" max="3" step="0.5" />
          </label>
          <label class="check" for="opt-invert" id="opt-invert-field">
            <input id="opt-invert" type="checkbox" />
            <span>${T.invert}</span>
          </label>
          <label class="field" for="opt-mode">
            <span class="field-label">${T.mode}</span>
            <select id="opt-mode">${(["quality", "balanced", "fast"] as const).map((m) => option(m, T.modes[m])).join("")}</select>
          </label>
          <label class="field range" for="opt-colors" id="opt-colors-field">
            <span class="field-label">${T.colors} <output id="opt-colors-value" for="opt-colors"></output></span>
            <input id="opt-colors" type="range" min="2" max="64" step="1" />
          </label>
          <label class="field range" for="opt-detail">
            <span class="field-label">${T.detail} <output id="opt-detail-value" for="opt-detail"></output></span>
            <input id="opt-detail" type="range" min="1" max="5" step="1" />
          </label>
          <label class="field range" for="opt-min-area">
            <span class="field-label">${T.minArea} <output id="opt-min-area-value" for="opt-min-area"></output></span>
            <input id="opt-min-area" type="range" min="1" max="100" step="1" />
          </label>
          <label class="check" for="opt-background" id="opt-background-field">
            <input id="opt-background" type="checkbox" />
            <span>${T.background}</span>
          </label>
          <label class="check" for="opt-mono" id="opt-mono-field">
            <input id="opt-mono" type="checkbox" />
            <span>${T.mono}</span>
          </label>
          <label class="check" for="opt-strokes">
            <input id="opt-strokes" type="checkbox" />
            <span>${T.strokes}</span>
          </label>
          <button class="link-button" id="opt-reset" type="button">${T.reset}</button>
        </div>
      </details>
    </div>
  </section>
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatLength(value: number, unit: Unit): string {
  const digits = unit === "mm" ? 1 : unit === "in" ? 2 : 0;
  return `${value.toFixed(digits)} ${unit}`;
}

function viewBoxSize(svg: string): { width: number; height: number } {
  const match = /viewBox="([^"]+)"/.exec(svg);
  const parts = (match?.[1] ?? "").split(/[\s,]+/).map(Number);
  return { width: parts[2] || 0, height: parts[3] || 0 };
}

type Status = "waiting" | "tracing" | "done" | "error";

interface Entry {
  id: number;
  file: File;
  name: string;
  status: Status;
  originalUrl: string;
  vectorUrl?: string;
  svg?: string;
  nodes?: number;
  seconds?: number;
  error?: string;
}

export function mountConverter(root: HTMLElement): void {
  root.innerHTML = MARKUP;
  for (const placeholder of root.querySelectorAll<HTMLElement>("[data-icon]")) {
    placeholder.append(iconSvg(placeholder.dataset.icon as IconName));
  }

  function element<T extends HTMLElement>(id: string): T {
    const found = root.querySelector<T>(`#${id}`);
    if (!found) throw new Error(`Missing element #${id}`);
    return found;
  }

  const dropzone = element<HTMLButtonElement>("dropzone");
  const input = element<HTMLInputElement>("file");
  const status = element<HTMLParagraphElement>("status");
  const statusIcon = element<HTMLElement>("status-icon");
  const statusText = element<HTMLElement>("status-text");
  const announce = element<HTMLElement>("announce");
  const result = element<HTMLElement>("result");
  const original = element<HTMLImageElement>("original");
  const vector = element<HTMLImageElement>("vector");
  const queueWrap = element<HTMLElement>("queue-wrap");
  const queue = element<HTMLUListElement>("queue");
  const clear = element<HTMLButtonElement>("clear");
  const download = element<HTMLButtonElement>("download");
  const downloadLabel = element<HTMLElement>("download-label");
  const downloadAll = element<HTMLButtonElement>("download-all");
  const downloadAllLabel = element<HTMLElement>("download-all-label");
  const details = element<HTMLParagraphElement>("details");
  const warning = element<HTMLParagraphElement>("complexity");
  const complexityText = element<HTMLElement>("complexity-text");

  const outUnit = element<HTMLSelectElement>("out-unit");
  const outWidth = element<HTMLInputElement>("out-width");
  const outWidthField = element<HTMLElement>("out-width-field");
  const outHeight = element<HTMLElement>("out-height");
  const outOutline = element<HTMLInputElement>("out-outline");
  const outDxf = element<HTMLSelectElement>("out-dxf");
  const outDxfField = element<HTMLElement>("out-dxf-field");
  const outPng = element<HTMLSelectElement>("out-png");
  const outPngField = element<HTMLElement>("out-png-field");
  const outNote = element<HTMLElement>("out-note");

  const optStyle = element<HTMLSelectElement>("opt-style");
  const optThreshold = element<HTMLInputElement>("opt-threshold");
  const optThresholdValue = element<HTMLOutputElement>("opt-threshold-value");
  const optBlur = element<HTMLInputElement>("opt-blur");
  const optBlurValue = element<HTMLOutputElement>("opt-blur-value");
  const optInvert = element<HTMLInputElement>("opt-invert");
  const vectorUnder = element<HTMLImageElement>("vector-under");
  const cutOnly = [
    "opt-cut-note",
    "opt-threshold-field",
    "opt-blur-field",
    "opt-invert-field",
  ].map((id) => element<HTMLElement>(id));
  const colorOnly = [
    "opt-colors-field",
    "opt-background-field",
    "opt-mono-field",
  ].map((id) => element<HTMLElement>(id));
  const optMode = element<HTMLSelectElement>("opt-mode");
  const optColors = element<HTMLInputElement>("opt-colors");
  const optColorsValue = element<HTMLOutputElement>("opt-colors-value");
  const optDetail = element<HTMLInputElement>("opt-detail");
  const optDetailValue = element<HTMLOutputElement>("opt-detail-value");
  const optMinArea = element<HTMLInputElement>("opt-min-area");
  const optMinAreaValue = element<HTMLOutputElement>("opt-min-area-value");
  const optBackground = element<HTMLInputElement>("opt-background");
  const optMono = element<HTMLInputElement>("opt-mono");
  const optStrokes = element<HTMLInputElement>("opt-strokes");
  const optReset = element<HTMLButtonElement>("opt-reset");

  let trace = load(TRACE_KEY, normalizeTrace);
  let output = load(OUTPUT_KEY, normalizeOutput);
  const entries: Entry[] = [];
  let selected: Entry | undefined;
  let nextId = 0;
  let generation = 0;
  let pumping = false;
  let previewToken = 0;

  function setStatus(
    message: string,
    kind: "idle" | "busy" | "error" = "idle",
  ) {
    statusText.textContent = message;
    status.dataset.kind = kind;
    statusIcon.hidden = kind !== "busy";
    status.hidden = message === "";
  }

  function baseName(entry: Entry) {
    return entry.name.replace(/\.[^.]+$/, "") || "logo";
  }

  function showTrace() {
    const cut = trace.style === "cut";
    optStyle.value = trace.style;
    optThreshold.value = String(trace.threshold);
    optThresholdValue.textContent = String(trace.threshold);
    optBlur.value = String(trace.blur);
    optBlurValue.textContent = String(trace.blur);
    optInvert.checked = trace.invert;
    for (const node of cutOnly) node.hidden = !cut;
    for (const node of colorOnly) node.hidden = cut;
    optMode.value = trace.mode;
    optColors.value = String(trace.colors);
    optColorsValue.textContent = String(trace.colors);
    optDetail.value = String(trace.detail);
    optDetailValue.textContent = `${trace.detail}/5`;
    optMinArea.value = String(Math.round(trace.minArea));
    optMinAreaValue.textContent = String(Math.round(trace.minArea));
    optBackground.checked = trace.removeBackground;
    optMono.checked = trace.monochrome;
    optStrokes.checked = trace.strokes;
    const quality = trace.mode === "quality";
    optDetail.disabled = !quality;
    optStrokes.disabled = !quality;
  }

  function showOutput() {
    const radio = root.querySelector<HTMLInputElement>(
      `#format-${output.format}`,
    );
    if (radio) radio.checked = true;
    outUnit.value = output.unit;
    const physical = output.unit !== "px";
    outWidthField.hidden = !physical;
    if (document.activeElement !== outWidth) {
      outWidth.value = String(Math.round(output.width * 1000) / 1000);
    }
    outOutline.checked = output.outline;
    outDxf.value = output.dxfMode;
    outDxfField.hidden = output.format !== "dxf";
    outPng.value = String(output.pngScale);
    outPngField.hidden = output.format !== "png" || physical;
    outNote.textContent =
      output.format === "png" && physical
        ? T.pngDpi
        : output.format === "eps"
          ? T.epsNote
          : "";
    outNote.hidden = outNote.textContent === "";

    const box = selected?.svg ? viewBoxSize(selected.svg) : undefined;
    if (physical && box && box.width > 0) {
      outHeight.textContent = T.height(
        formatLength((output.width * box.height) / box.width, output.unit),
      );
      outHeight.hidden = false;
    } else {
      outHeight.hidden = true;
    }
    updateButtons();
  }

  function updateButtons() {
    const ext = output.format;
    downloadLabel.textContent = T.download(
      selected?.svg ? `${baseName(selected)}.${ext}` : ext.toUpperCase(),
    );
    download.disabled = !selected?.svg;
    const ready = entries.filter((e) => e.svg).length;
    downloadAll.hidden = entries.length < 2;
    downloadAll.disabled = ready === 0;
    downloadAllLabel.textContent = T.downloadAll(ready);
  }

  function renderQueue() {
    queueWrap.hidden = entries.length < 2;
    queue.replaceChildren(
      ...entries.map((entry) => {
        const item = document.createElement("li");
        item.className = "queue-item";
        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "queue-pick";
        pick.setAttribute("aria-pressed", String(entry === selected));
        const name = document.createElement("span");
        name.className = "queue-name";
        name.textContent = entry.name;
        const state = document.createElement("span");
        state.className = "queue-state";
        state.dataset.status = entry.status;
        state.textContent =
          entry.status === "waiting"
            ? T.waiting
            : entry.status === "tracing"
              ? T.tracingItem
              : entry.status === "error"
                ? T.failedItem
                : T.nodes(entry.nodes ?? 0);
        pick.append(name, state);
        pick.addEventListener("click", () => select(entry));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "queue-remove";
        remove.setAttribute("aria-label", T.remove(entry.name));
        remove.textContent = "×";
        remove.addEventListener("click", () => removeEntry(entry));
        item.append(pick, remove);
        return item;
      }),
    );
  }

  async function refreshPreview() {
    const entry = selected;
    const token = ++previewToken;
    if (!entry) return;
    original.src = entry.originalUrl;
    if (!entry.svg) {
      vector.removeAttribute("src");
      details.textContent = "";
      warning.hidden = true;
      return;
    }
    let svg = entry.svg;
    const cut = trace.style === "cut";
    if (output.outline || cut) {
      const { outlineSvg } = await import("./export");
      if (token !== previewToken) return;
      svg = outlineSvg(entry.svg, output, true, cut ? CUT_LINE : undefined);
    }
    vectorUnder.hidden = !cut;
    if (cut) vectorUnder.src = entry.originalUrl;
    else vectorUnder.removeAttribute("src");
    if (entry.vectorUrl) URL.revokeObjectURL(entry.vectorUrl);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    entry.vectorUrl = URL.createObjectURL(blob);
    vector.src = entry.vectorUrl;
    const meta = T.details(
      entry.nodes ?? 0,
      formatBytes(new Blob([entry.svg]).size),
      (entry.seconds ?? 0).toFixed(1),
    );
    details.textContent = meta;
    const nodes = entry.nodes ?? 0;
    warning.hidden = nodes <= NODE_WARNING_THRESHOLD;
    complexityText.textContent =
      nodes > NODE_WARNING_THRESHOLD ? T.heavy(nodes) : "";
    announce.textContent = `${T.altVector}: ${meta}`;
  }

  function select(entry: Entry | undefined) {
    selected = entry;
    renderQueue();
    showOutput();
    void refreshPreview();
  }

  function removeEntry(entry: Entry) {
    const index = entries.indexOf(entry);
    if (index < 0) return;
    entries.splice(index, 1);
    URL.revokeObjectURL(entry.originalUrl);
    if (entry.vectorUrl) URL.revokeObjectURL(entry.vectorUrl);
    if (entry.status === "tracing") {
      generation++;
      cancelTrace();
    }
    if (entries.length === 0) {
      selected = undefined;
      result.hidden = true;
      setStatus("");
      updateButtons();
      return;
    }
    if (selected === entry) {
      select(entries[Math.min(index, entries.length - 1)]);
    } else {
      renderQueue();
      updateButtons();
    }
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      for (;;) {
        const entry = entries.find((e) => e.status === "waiting");
        if (!entry) break;
        const run = generation;
        entry.status = "tracing";
        const position = entries.indexOf(entry) + 1;
        setStatus(T.tracing(position, entries.length), "busy");
        renderQueue();
        try {
          const traced = await traceImage(
            entry.file,
            inkvecOptions(trace),
            prepareFor(trace),
          );
          if (run !== generation || !entries.includes(entry)) continue;
          entry.svg = traced.svg;
          entry.nodes = traced.nodes;
          entry.seconds = traced.milliseconds / 1000;
          entry.status = "done";
          entry.error = undefined;
        } catch (error) {
          if (run !== generation || !entries.includes(entry)) continue;
          entry.status = "error";
          entry.error = error instanceof Error ? error.message : String(error);
        }
        renderQueue();
        if (entry === selected) {
          showOutput();
          void refreshPreview();
        } else {
          updateButtons();
        }
      }
    } finally {
      pumping = false;
    }
    const failed = entries.find((e) => e.status === "error");
    setStatus(
      failed ? T.failed(failed.error ?? "", FORMAT_SET) : "",
      failed ? "error" : "idle",
    );
  }

  function addFiles(files: File[]) {
    const accepted: Entry[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      if (file.type && !SUPPORTED_TYPES.includes(file.type)) {
        rejected.push(file.name);
        continue;
      }
      accepted.push({
        id: ++nextId,
        file,
        name: file.name || "image",
        status: "waiting",
        originalUrl: URL.createObjectURL(file),
      });
    }
    if (rejected.length > 0 && accepted.length === 0) {
      setStatus(T.unsupported(rejected.join(", "), FORMAT_SET), "error");
      return;
    }
    if (accepted.length === 0) return;
    entries.push(...accepted);
    result.hidden = false;
    setStatus(T.reading, "busy");
    select(accepted[0]);
    void pump().then(() => {
      if (rejected.length > 0) {
        setStatus(T.unsupported(rejected.join(", "), FORMAT_SET), "error");
      }
    });
  }

  function retraceAll() {
    save(TRACE_KEY, trace);
    showTrace();
    if (entries.length === 0) return;
    generation++;
    cancelTrace();
    for (const entry of entries) entry.status = "waiting";
    renderQueue();
    void pump();
  }

  let traceTimer: ReturnType<typeof setTimeout> | undefined;
  function changeTrace(patch: Partial<TraceSettings>, delay = 0) {
    trace = normalizeTrace({ ...trace, ...patch });
    showTrace();
    clearTimeout(traceTimer);
    traceTimer = setTimeout(retraceAll, delay);
  }

  function changeOutput(patch: Partial<OutputSettings>) {
    const outlineBefore = output.outline;
    output = normalizeOutput({ ...output, ...patch });
    save(OUTPUT_KEY, output);
    showOutput();
    if (output.outline !== outlineBefore) void refreshPreview();
  }

  function saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  for (const f of FORMATS) {
    element<HTMLInputElement>(`format-${f}`).addEventListener("change", () =>
      changeOutput({ format: f as Format }),
    );
  }

  outUnit.addEventListener("change", () => {
    const unit = outUnit.value as Unit;
    const box = selected?.svg ? viewBoxSize(selected.svg) : undefined;
    const fromWidth =
      output.unit === "px"
        ? (box?.width ?? output.width) * MM_PER_UNIT.px
        : output.width * MM_PER_UNIT[output.unit];
    changeOutput({
      unit,
      width: unit === "px" ? output.width : fromWidth / MM_PER_UNIT[unit],
    });
  });
  outWidth.addEventListener("change", () => {
    const width = Number.parseFloat(outWidth.value.replace(",", "."));
    if (Number.isFinite(width) && width > 0) changeOutput({ width });
    else showOutput();
  });
  outOutline.addEventListener("change", () =>
    changeOutput({ outline: outOutline.checked }),
  );
  outDxf.addEventListener("change", () =>
    changeOutput({ dxfMode: outDxf.value as OutputSettings["dxfMode"] }),
  );
  outPng.addEventListener("change", () =>
    changeOutput({ pngScale: Number(outPng.value) }),
  );

  optMode.addEventListener("change", () =>
    changeTrace({ mode: optMode.value as TraceSettings["mode"] }),
  );
  optColors.addEventListener("input", () =>
    changeTrace({ colors: Number(optColors.value) }, 400),
  );
  optDetail.addEventListener("input", () =>
    changeTrace({ detail: Number(optDetail.value) }, 400),
  );
  optMinArea.addEventListener("input", () =>
    changeTrace({ minArea: Number(optMinArea.value) }, 400),
  );
  optBackground.addEventListener("change", () =>
    changeTrace({ removeBackground: optBackground.checked }),
  );
  optMono.addEventListener("change", () =>
    changeTrace({ monochrome: optMono.checked }),
  );
  optStrokes.addEventListener("change", () =>
    changeTrace({ strokes: optStrokes.checked }),
  );
  optReset.addEventListener("click", () =>
    changeTrace({ ...DEFAULT_TRACE, style: trace.style }),
  );
  optStyle.addEventListener("change", () =>
    changeTrace(
      optStyle.value === "cut" && trace.mode === "quality"
        ? { style: "cut", mode: "balanced" }
        : { style: optStyle.value as TraceSettings["style"] },
    ),
  );
  optThreshold.addEventListener("input", () =>
    changeTrace({ threshold: Number(optThreshold.value) }, 400),
  );
  optBlur.addEventListener("input", () =>
    changeTrace({ blur: Number(optBlur.value) }, 400),
  );
  optInvert.addEventListener("change", () =>
    changeTrace({ invert: optInvert.checked }),
  );

  clear.addEventListener("click", () => {
    for (const entry of [...entries]) removeEntry(entry);
  });

  download.addEventListener("click", async () => {
    const entry = selected;
    if (!entry?.svg) return;
    const settings = { ...output };
    try {
      const { render } = await import("./export");
      const blob = await render(entry.svg, settings);
      saveBlob(blob, `${baseName(entry)}.${settings.format}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(T.exportFailed(message), "error");
    }
  });

  downloadAll.addEventListener("click", async () => {
    const ready = entries.filter((e) => e.svg);
    if (ready.length === 0) return;
    const settings = { ...output };
    try {
      const { render, zip } = await import("./export");
      const files = [];
      for (const entry of ready) {
        files.push({
          name: `${baseName(entry)}.${settings.format}`,
          blob: await render(entry.svg as string, settings),
        });
      }
      saveBlob(await zip(files), `vectorfy-${settings.format}.zip`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(T.exportFailed(message), "error");
    }
  });

  dropzone.addEventListener("click", () => input.click());
  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("is-over");
  });
  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("is-over");
  });
  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-over");
    addFiles(Array.from(event.dataTransfer?.files ?? []));
  });
  window.addEventListener("paste", (event) => {
    const files = Array.from(event.clipboardData?.items ?? [])
      .filter((entry) => entry.type.startsWith("image/"))
      .map((entry) => entry.getAsFile())
      .filter((file): file is File => file !== null);
    if (files.length === 0) return;
    event.preventDefault();
    addFiles(files);
  });
  input.addEventListener("change", () => {
    addFiles(Array.from(input.files ?? []));
    input.value = "";
  });

  showTrace();
  showOutput();
}
