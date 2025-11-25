# AssemblyScript 3D Renderer Demo

This sample shows how a CPU-heavy JavaScript renderer can hand its hottest loop to WebAssembly for a big FPS boost. The scene draws ~85k animated points with a JavaScript implementation by default. Click **Enable WASM** to swap in the AssemblyScript version of the same math routine and compare the difference live.

## Getting Started

1. Install dependencies and build the AssemblyScript module (this writes `build/debug|release.*`):

   ```bash
   cd asc
   npm install
   npm run asbuild
   ```

2. Start a static dev server (the project already includes `serve`):

   ```bash
   npm start
   ```

3. Open the printed URL (usually `http://localhost:3000`). You should immediately see the JavaScript renderer running and the HUD reporting FPS.

## How the Demo Works

- `index.html` sets up a full-screen canvas plus a HUD with FPS, current mode, and buttons.
- `demo.js` builds the animated point cloud, keeps an FPS counter, and defines the hot function `projectPointCloud`. That loop performs thousands of vector rotations per frame and is intentionally expensive.
- Clicking **Enable WASM** dynamically loads `build/release.js`, copies the vertex data into the AssemblyScript module’s linear memory, and calls the exported `projectVertices` routine each frame.
- The AssemblyScript source lives in `assembly/index.ts`. It exports:
  - `getMaxVertexCount`, `getVertexBufferPtr`, `getOutputBufferPtr` so JavaScript can write/read the shared buffers.
  - `projectVertices`, which mirrors the JavaScript math but runs inside WebAssembly.

## Experimenting with Your Own WASM Version

1. Open `assembly/index.ts` and tweak the `projectVertices` routine (e.g., add optimizations, SIMD-friendly math, etc.). Keep the signature the same so the JavaScript glue can still call it.
2. Run `npm run asbuild` to rebuild `build/release.wasm`.
3. Reload the browser tab and click **Enable WASM**. The HUD will highlight that the renderer is now powered by WebAssembly, letting students record the FPS delta.

> Tip: The vertex buffers reserve space for up to 150,000 points. If you drastically increase the scene size, bump `MAX_VERTICES` and rebuild.

## Troubleshooting

- **Enable WASM button shows an error** – Make sure `npm run asbuild` succeeded and that the new exports still include `getMaxVertexCount`, `getVertexBufferPtr`, `getOutputBufferPtr`, and `projectVertices`.
- **FPS counter stays low in both modes** – Try lowering `state.passes` inside `demo.js` or reducing the number of rings/segments in `buildScene()` to fit slower machines.
- **Want to plug in another language** – As long as the replacement WebAssembly module exposes the same buffer pointers and function signature, you can swap the AssemblyScript file for Rust, C/C++, etc.
