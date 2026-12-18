// This chunk and the model are loaded only for hands-free chat.
import { MicVAD, type RealTimeVADOptions } from "@ricky0123/vad-web";

export async function createDetector(options: Partial<RealTimeVADOptions>) {
  const base = new URL("/vad/", location.href).href;
  return MicVAD.new({
    ...options, model: "v5", startOnLoad: false,
    baseAssetPath: base, onnxWASMBasePath: base,
    ortConfig: ort => { ort.env.wasm.numThreads = 1; },
  });
}
