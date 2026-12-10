import { cancelTrace, traceImage } from "./inkvec";
import { type IconName, iconSvg } from "./ui/icons";

const NODE_WARNING_THRESHOLD = 500;
const FORMAT_KEY = "vectorfy-format";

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
      drop: "Solte aqui o logo (PNG, JPG, WEBP, GIF, BMP ou AVIF)",
      hint: "ou clique para escolher o arquivo",
      choose: "Escolher imagem",
      privacy: "A imagem nunca sai desta aba.",
      original: "Original",
      vector: "SVG",
      format: "Formato do arquivo",
      download: (f: string) => `Baixar ${f}`,
      dxfFailed: (m: string) => `Não consegui gerar o DXF (${m}).`,
      reading: "Lendo a imagem…",
      tracing: "Vetorizando…",
      unsupported: (f: string) =>
        `Esse tipo de arquivo não é aceito. Escolha ${f}.`,
      failed: (m: string, f: string) =>
        `Não consegui abrir essa imagem (${m}). Escolha um arquivo ${f} que o seu navegador consiga ler.`,
      heavy: (n: number) =>
        `Esse resultado tem ${n} nós, então pode ser difícil de editar. Tente um logo mais simples ou uma imagem de origem mais limpa.`,
      details: (n: number, size: string, s: string) =>
        `${n} nós · ${size} · ${s} s`,
      alt: "Original",
      altVector: "SVG vetorizado",
    }
  : {
      formats: "PNG, JPG, WEBP, GIF, BMP or AVIF",
      drop: "Drop a PNG, JPG, WEBP, GIF, BMP or AVIF image here",
      hint: "or click to choose a file",
      choose: "Choose an image",
      privacy: "Your image never leaves this tab.",
      original: "Original",
      vector: "SVG",
      format: "File format",
      download: (f: string) => `Download ${f}`,
      dxfFailed: (m: string) => `Could not create the DXF (${m}).`,
      reading: "Reading image…",
      tracing: "Vectorizing…",
      unsupported: (f: string) =>
        `That file type is not supported. Choose ${f}.`,
      failed: (m: string, f: string) =>
        `Could not read this image (${m}). Choose a ${f} file your browser can decode.`,
      heavy: (n: number) =>
        `This result has ${n} nodes, so it may be hard to edit. Try a simpler logo or a cleaner source image.`,
      details: (n: number, size: string, s: string) =>
        `${n} nodes · ${size} · ${s} s`,
      alt: "Original",
      altVector: "Vectorized SVG",
    };

const FORMATS = T.formats;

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
          <img id="vector" alt="${T.altVector}" />
        </div>
      </div>
    </div>

    <div class="actions">
      <fieldset class="format">
        <legend class="visually-hidden">${T.format}</legend>
        <label><input type="radio" name="format" id="format-svg" value="svg" checked /><span>SVG</span></label>
        <label><input type="radio" name="format" id="format-dxf" value="dxf" /><span>DXF</span></label>
      </fieldset>
      <button class="download" id="download" type="button" disabled>
        <span class="download-icon" data-icon="download" aria-hidden="true"></span>
        <span id="download-label">${T.download("SVG")}</span>
      </button>
      <p class="details" id="details"></p>
    </div>

    <p class="warning" id="complexity" role="alert" hidden>
      <span class="warning-icon" data-icon="warning" aria-hidden="true"></span>
      <span id="complexity-text"></span>
    </p>
  </section>
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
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
  const download = element<HTMLButtonElement>("download");
  const downloadLabel = element<HTMLElement>("download-label");
  const formatSvg = element<HTMLInputElement>("format-svg");
  const formatDxf = element<HTMLInputElement>("format-dxf");
  const details = element<HTMLParagraphElement>("details");
  const warning = element<HTMLParagraphElement>("complexity");
  const complexityText = element<HTMLElement>("complexity-text");

  let originalUrl: string | undefined;
  let vectorUrl: string | undefined;
  let vectorSvg: string | undefined;
  let baseName: string | undefined;
  let run = 0;

  try {
    if (localStorage.getItem(FORMAT_KEY) === "dxf") formatDxf.checked = true;
  } catch {}

  function format(): "svg" | "dxf" {
    return formatDxf.checked ? "dxf" : "svg";
  }

  function updateLabel() {
    const extension = format();
    downloadLabel.textContent = T.download(
      baseName ? `${baseName}.${extension}` : extension.toUpperCase(),
    );
  }
  updateLabel();

  function setStatus(
    message: string,
    kind: "idle" | "busy" | "error" = "idle",
  ) {
    statusText.textContent = message;
    status.dataset.kind = kind;
    statusIcon.hidden = kind !== "busy";
    status.hidden = message === "";
  }

  function resetResult() {
    result.hidden = true;
    warning.hidden = true;
    download.disabled = true;
    baseName = undefined;
    vectorSvg = undefined;
    updateLabel();
    details.textContent = "";
    original.removeAttribute("src");
    vector.removeAttribute("src");
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (vectorUrl) URL.revokeObjectURL(vectorUrl);
    originalUrl = undefined;
    vectorUrl = undefined;
  }

  async function convert(file: File) {
    const current = ++run;
    cancelTrace();
    resetResult();

    if (file.type && !SUPPORTED_TYPES.includes(file.type)) {
      setStatus(T.unsupported(FORMATS), "error");
      return;
    }

    setStatus(T.reading, "busy");
    originalUrl = URL.createObjectURL(file);
    original.src = originalUrl;

    try {
      setStatus(T.tracing, "busy");
      const trace = await traceImage(file);
      if (current !== run) return;

      const blob = new Blob([trace.svg], { type: "image/svg+xml" });
      vectorUrl = URL.createObjectURL(blob);
      vector.src = vectorUrl;

      baseName = file.name.replace(/\.[^.]+$/, "") || "logo";
      vectorSvg = trace.svg;
      download.disabled = false;
      updateLabel();

      const meta = T.details(
        trace.nodes,
        formatBytes(blob.size),
        (trace.milliseconds / 1000).toFixed(1),
      );
      details.textContent = meta;

      if (trace.nodes > NODE_WARNING_THRESHOLD) {
        complexityText.textContent = T.heavy(trace.nodes);
        warning.hidden = false;
      }

      result.hidden = false;
      setStatus("");
      announce.textContent = `${T.altVector}: ${meta}`;
    } catch (error) {
      if (current !== run) return;
      const message = error instanceof Error ? error.message : String(error);
      setStatus(T.failed(message, FORMATS), "error");
      result.hidden = true;
    }
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    void convert(file);
  }

  dropzone.addEventListener("click", () => input.click());

  function save(url: string, name: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
  }

  for (const radio of [formatSvg, formatDxf]) {
    radio.addEventListener("change", () => {
      updateLabel();
      try {
        localStorage.setItem(FORMAT_KEY, format());
      } catch {}
    });
  }

  download.addEventListener("click", async () => {
    const svg = vectorSvg;
    if (!svg || !vectorUrl) return;
    if (format() === "svg") {
      save(vectorUrl, `${baseName}.svg`);
      return;
    }
    const name = `${baseName}.dxf`;
    try {
      const { svgToDxf } = await import("./svg-to-dxf");
      if (svg !== vectorSvg) return;
      const url = URL.createObjectURL(
        new Blob([svgToDxf(svg)], { type: "application/dxf" }),
      );
      save(url, name);
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(T.dxfFailed(message), "error");
    }
  });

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
    onFile(event.dataTransfer?.files[0]);
  });
  window.addEventListener("paste", (event) => {
    const item = Array.from(event.clipboardData?.items ?? []).find((entry) =>
      entry.type.startsWith("image/"),
    );
    const file = item?.getAsFile();
    if (!file) return;
    event.preventDefault();
    onFile(file);
  });
  input.addEventListener("change", () => {
    onFile(input.files?.[0]);
    input.value = "";
  });
}
