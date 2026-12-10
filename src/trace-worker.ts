import init, {
  structure_json,
  trace_rgba_json,
} from "./vendor/inkvec/inkvec_wasm.js";

interface TraceRequest {
  id: number;
  pixels: ArrayBuffer;
  width: number;
  height: number;
  options: string;
}

type TraceResponse =
  | { id: number; ok: true; svg: string; nodes: number; milliseconds: number }
  | { id: number; ok: false; error: string };

interface WorkerScope {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<TraceRequest>) => void,
  ): void;
  postMessage(message: TraceResponse): void;
}

const scope = self as unknown as WorkerScope;
let engine: Promise<void> | undefined;

function loadEngine(): Promise<void> {
  engine ??= init().then(() => undefined);
  return engine;
}

async function trace(
  id: number,
  pixels: Uint8Array,
  width: number,
  height: number,
  options: string,
) {
  try {
    await loadEngine();
    const started = performance.now();
    const svg = trace_rgba_json(pixels, width, height, options);
    const milliseconds = performance.now() - started;
    const structure = JSON.parse(structure_json(svg)) as { nodes?: number };
    scope.postMessage({
      id,
      ok: true,
      svg,
      nodes: structure.nodes ?? 0,
      milliseconds,
    });
  } catch (error) {
    scope.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

scope.addEventListener("message", (event) => {
  const { id, pixels, width, height, options } = event.data;
  void trace(id, new Uint8Array(pixels), width, height, options);
});
