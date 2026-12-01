// ONNX Runtime's WebGPU .wasm is about 29 MB, over Cloudflare's 25 MiB limit
// for one static file. So the build uses ONNX Runtime's "extern wasm" variant
// (see `environments.client` in vite.config.ts), which loads it from here
// instead of bundling it. Keep the version in step with the onnxruntime-web
// that pnpm-lock.yaml installs.
const ORT_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'

let loading: Promise<boolean> | undefined

/**
 * Registers `<img-auto-parallax>`, once. Resolves `false` if the library could
 * not be loaded, so the caller can show a plain image instead.
 */
export function loadParallax(): Promise<boolean> {
  // Browser only. This also keeps the library out of the Worker bundle.
  if (import.meta.env.SSR) return Promise.resolve(false)
  loading ??= import('img-auto-parallax').then(
    ({ configure, defineImgAutoParallax }) => {
      configure({ wasmPaths: ORT_WASM_PATH })
      defineImgAutoParallax()
      return true
    },
    () => false,
  )
  return loading
}
