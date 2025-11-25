const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d");
const modeLabel = document.getElementById("mode-label");
const fpsLabel = document.getElementById("fps");
const enableBtn = document.getElementById("enable-wasm");
const disableBtn = document.getElementById("disable-wasm");
const statusEl = document.getElementById("status-message");
const hud = document.getElementById("hud");
const hudToggle = document.getElementById("hud-toggle");

const distanceSlider = document.getElementById("distance-slider");
const passesSlider = document.getElementById("passes-slider");
const distanceValueLabel = document.getElementById("distance-value");
const passesValueLabel = document.getElementById("passes-value");
const cameraXSlider = document.getElementById("camera-x-slider");
const cameraYSlider = document.getElementById("camera-y-slider");
const cameraXValueLabel = document.getElementById("camera-x-value");
const cameraYValueLabel = document.getElementById("camera-y-value");

const initialDistance = Number(distanceSlider.value);
const initialPasses = Number(passesSlider.value);
const initialCamX = Number(cameraXSlider.value);
const initialCamY = Number(cameraYSlider.value);
distanceValueLabel.textContent = initialDistance.toString();
passesValueLabel.textContent = initialPasses.toString();
cameraXValueLabel.textContent = initialCamX.toString();
cameraYValueLabel.textContent = initialCamY.toString();

const POSITION_COMPONENTS = 3;
const OUTPUT_COMPONENTS = 4;
const LIGHT_DIRECTION = normalizeVector({ x: 0.4, y: 0.9, z: -0.6 });
const LIGHT_AMBIENT = 0.15;
const NORMAL_EPSILON = 1e-4;
const ROTATE_PIXELS_TO_RADIANS = 0.005;

const palette = buildPalette();
const scene = buildScene();
const vertices = scene.vertices;
const vertexCount = vertices.length / POSITION_COMPONENTS;
const projected = new Float32Array(vertexCount * OUTPUT_COMPONENTS);

const state = {
  ctx,
  vertices,
  projected,
  vertexCount,
  lastProjected: projected,
  width: window.innerWidth,
  height: window.innerHeight,
  distance: initialDistance,
  passes: initialPasses,
  cameraX: initialCamX,
  cameraY: initialCamY,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  palette,
  componentsPerVertex: OUTPUT_COMPONENTS,
  lightDir: LIGHT_DIRECTION,
  interaction: {
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startRotX: 0,
    startRotY: 0,
  },
  ui: {
    hudCollapsed: false,
  },
};

const fpsCounter = createFpsCounter(fpsLabel);
const jsProjector = createJsProjector();
let wasmProjectorPromise = null;
let wasmProjector = null;
let activeProjector = jsProjector;

resizeCanvas();
window.addEventListener("resize", resizeCanvas);
setupDragControls();
setupHudToggle();

distanceSlider.addEventListener("input", () => {
  const value = Number(distanceSlider.value);
  state.distance = value;
  distanceValueLabel.textContent = value.toString();
});

passesSlider.addEventListener("input", () => {
  const value = Number(passesSlider.value);
  state.passes = value;
  passesValueLabel.textContent = value.toString();
});

cameraXSlider.addEventListener("input", () => {
  const value = Number(cameraXSlider.value);
  state.cameraX = value;
  cameraXValueLabel.textContent = value.toString();
});

cameraYSlider.addEventListener("input", () => {
  const value = Number(cameraYSlider.value);
  state.cameraY = value;
  cameraYValueLabel.textContent = value.toString();
});

// Prime the renderer before starting the loop.
activeProjector.exec(state);
drawFrame(state);
let lastTime = performance.now();
requestAnimationFrame(function loop(now) {
  const delta = now - lastTime;
  lastTime = now;

  updateRotation(state, delta);
  fpsCounter.tick(delta);

  activeProjector.exec(state);
  drawFrame(state);

  requestAnimationFrame(loop);
});

enableBtn.addEventListener("click", async () => {
  renderStatus("Loading AssemblyScript module…");
  enableBtn.disabled = true;
  try {
    if (!wasmProjectorPromise) {
      wasmProjectorPromise = initWasmProjector(state).then((projector) => {
        wasmProjector = projector;
        return projector;
      });
    }

    const projector = await wasmProjectorPromise;
    activeProjector = projector;
    modeLabel.textContent = "WebAssembly";
    disableBtn.disabled = false;
    renderStatus("WebAssembly acceleration active.");
  } catch (error) {
    console.error(error);
    enableBtn.disabled = false;
    renderStatus(error.message ?? String(error), true);
    wasmProjectorPromise = null;
  }
});

disableBtn.addEventListener("click", () => {
  activeProjector = jsProjector;
  modeLabel.textContent = "JavaScript";
  disableBtn.disabled = true;
  enableBtn.disabled = false;
  renderStatus("Renderer running in JavaScript.");
});

function createJsProjector() {
  return {
    mode: "JavaScript",
    exec(currentState) {
      const { vertices: verts, projected: out } = currentState;
      projectPointCloud({
        vertices: verts,
        out,
        width: currentState.width,
        height: currentState.height,
        distance: currentState.distance,
        passes: currentState.passes,
        rotX: currentState.rotX,
        rotY: currentState.rotY,
        rotZ: currentState.rotZ,
        lightDir: currentState.lightDir,
        cameraX: currentState.cameraX,
        cameraY: currentState.cameraY,
      });
      currentState.lastProjected = out;
    },
  };
}

function renderStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? "#ffaea3" : "#8aa8ff";
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.width = width;
  state.height = height;
}

function updateRotation(currentState, delta) {
  if (currentState.interaction?.dragging) return;
  const xSpeed = 0.00032;
  const ySpeed = 0.00021;
  const zSpeed = 0.00027;
  currentState.rotX = wrapAngle(currentState.rotX + delta * xSpeed);
  currentState.rotY = wrapAngle(currentState.rotY + delta * ySpeed);
  currentState.rotZ = wrapAngle(currentState.rotZ + delta * zSpeed);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function setupHudToggle() {
  if (!hud || !hudToggle) return;
  hudToggle.setAttribute("aria-label", "Hide configuration panel");
  hudToggle.addEventListener("click", () => {
    state.ui.hudCollapsed = !state.ui.hudCollapsed;
    const collapsed = state.ui.hudCollapsed;
    hud.classList.toggle("collapsed", collapsed);
    hudToggle.textContent = collapsed ? "Show" : "Hide";
    hudToggle.setAttribute("aria-expanded", (!collapsed).toString());
    hudToggle.setAttribute(
      "aria-label",
      collapsed ? "Show configuration panel" : "Hide configuration panel"
    );
  });
}

function setupDragControls() {
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointerleave", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);
}

function handlePointerDown(event) {
  if (event.button !== 0) return;
  const interaction = state.interaction;
  interaction.dragging = true;
  interaction.pointerId = event.pointerId;
  interaction.startX = event.clientX;
  interaction.startY = event.clientY;
  interaction.startRotX = state.rotX;
  interaction.startRotY = state.rotY;
  canvas.setPointerCapture?.(event.pointerId);
  canvas.style.cursor = "grabbing";
  event.preventDefault();
}

function handlePointerMove(event) {
  const interaction = state.interaction;
  if (!interaction.dragging || interaction.pointerId !== event.pointerId) return;
  const deltaX = event.clientX - interaction.startX;
  const deltaY = event.clientY - interaction.startY;
  const nextRotY = wrapAngle(interaction.startRotY + deltaX * ROTATE_PIXELS_TO_RADIANS * 0.5);
  const nextRotX = clamp(
    interaction.startRotX + deltaY * ROTATE_PIXELS_TO_RADIANS * 0.4,
    -Math.PI / 2,
    Math.PI / 2
  );
  state.rotY = nextRotY;
  state.rotX = nextRotX;
  event.preventDefault();
}

function handlePointerUp(event) {
  const interaction = state.interaction;
  if (!interaction.dragging || (interaction.pointerId !== null && interaction.pointerId !== event.pointerId)) {
    return;
  }
  interaction.dragging = false;
  interaction.pointerId = null;
  canvas.releasePointerCapture?.(event.pointerId);
  canvas.style.cursor = "grab";
}

function wrapAngle(angle) {
  const tau = Math.PI * 2;
  if (angle > tau) {
    return angle - tau;
  }
  if (angle < 0) {
    return angle + tau;
  }
  return angle;
}

function drawFrame(currentState) {
  const buffer = currentState.lastProjected;
  const total = currentState.vertexCount;
  const stride = currentState.componentsPerVertex ?? OUTPUT_COMPONENTS;
  ctx.clearRect(0, 0, currentState.width, currentState.height);
  const colors = currentState.palette;
  for (let i = 0; i < total; i++) {
    const idx = i * stride;
    const x = buffer[idx];
    const y = buffer[idx + 1];
    const depth = buffer[idx + 2];
    const light = buffer[idx + 3] ?? 1;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (depth <= 0) continue;
    const colorIndex = Math.min(colors.length - 1, (depth * (colors.length - 1)) | 0);
    const size = 0.7 + depth * 2.2 + light * 1.4;
    ctx.globalAlpha = Math.min(1, Math.max(0.15, 0.25 + light * 0.75));
    ctx.fillStyle = colors[colorIndex];
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;
}

function projectPointCloud({
  vertices,
  out,
  width,
  height,
  distance,
  passes,
  rotX,
  rotY,
  rotZ,
  lightDir,
  cameraX = 0,
  cameraY = 0,
}) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const scaleX = width * 0.45;
  const scaleY = height * 0.45;
  const minZ = 0.1;
  const depthScale = 180;
  const stride = OUTPUT_COMPONENTS;

  const sinX = Math.sin(rotX);
  const cosX = Math.cos(rotX);
  const sinY = Math.sin(rotY);
  const cosY = Math.cos(rotY);
  const sinZ = Math.sin(rotZ);
  const cosZ = Math.cos(rotZ);
  const { x: lightX, y: lightY, z: lightZ } = lightDir ?? LIGHT_DIRECTION;

  for (let p = 0; p < passes; p++) {
    let outIndex = 0;
    for (let i = 0; i < vertices.length; i += POSITION_COMPONENTS) {
      const x = vertices[i] - cameraX;
      const y = vertices[i + 1] - cameraY;
      const z = vertices[i + 2];

      const rx = x * cosZ - y * sinZ;
      const ry = x * sinZ + y * cosZ;
      const rz = z;

      const rxy = ry * cosX - rz * sinX;
      const rzy = ry * sinX + rz * cosX;
      const finalX = rx * cosY + rzy * sinY;
      let finalZ = -rx * sinY + rzy * cosY + distance;
      if (finalZ < minZ) finalZ = minZ;

      const invZ = 1 / finalZ;
      const screenX = finalX * invZ * scaleX + halfW;
      const screenY = rxy * invZ * scaleY + halfH;
      let depth = invZ * depthScale;
      if (depth > 1) depth = 1;

      const worldZ = finalZ - distance;
      let normalX = finalX;
      let normalY = rxy;
      let normalZ = worldZ;
      const normalLen = Math.hypot(normalX, normalY, normalZ);
      if (normalLen > NORMAL_EPSILON) {
        const invNormal = 1 / normalLen;
        normalX *= invNormal;
        normalY *= invNormal;
        normalZ *= invNormal;
      }
      let light = normalX * lightX + normalY * lightY + normalZ * lightZ;
      if (Number.isNaN(light)) light = LIGHT_AMBIENT;
      if (light < LIGHT_AMBIENT) light = LIGHT_AMBIENT;
      else if (light > 1) light = 1;

      out[outIndex++] = screenX;
      out[outIndex++] = screenY;
      out[outIndex++] = depth;
      out[outIndex++] = light;
    }
  }

  return out;
}

async function initWasmProjector(currentState) {
  const wasm = await import("./build/release.js");
  if (typeof wasm.projectVertices !== "function") {
    throw new Error("Missing `projectVertices` export. Run npm run asbuild.");
  }

  if (typeof wasm.getMaxVertexCount !== "function") {
    throw new Error("Missing capacity export. Ensure getMaxVertexCount is exported from AssemblyScript.");
  }

  if (
    typeof wasm.getVertexBufferPtr !== "function" ||
    typeof wasm.getOutputBufferPtr !== "function"
  ) {
    throw new Error("Missing buffer pointer exports from AssemblyScript module.");
  }

  const capacity = Number(wasm.getMaxVertexCount());

  if (currentState.vertexCount > capacity) {
    throw new Error(
      `WASM buffer too small: need ${currentState.vertexCount} vertices but compiled for ${capacity}.`
    );
  }

  const memory = wasm.memory;
  const vertexPtr = Number(wasm.getVertexBufferPtr());
  const outPtr = Number(wasm.getOutputBufferPtr());

  let vertexView = new Float32Array(memory.buffer, vertexPtr, capacity * POSITION_COMPONENTS);
  let outView = new Float32Array(memory.buffer, outPtr, capacity * OUTPUT_COMPONENTS);
  vertexView.set(currentState.vertices);

  function refreshViews() {
    if (vertexView.buffer === memory.buffer) return;
    vertexView = new Float32Array(memory.buffer, vertexPtr, capacity * POSITION_COMPONENTS);
    outView = new Float32Array(memory.buffer, outPtr, capacity * OUTPUT_COMPONENTS);
    vertexView.set(currentState.vertices);
  }

  return {
    mode: "WebAssembly",
    exec(stateRef) {
      refreshViews();
      wasm.projectVertices(
        stateRef.vertexCount,
        stateRef.width,
        stateRef.height,
        stateRef.distance,
        Math.sin(stateRef.rotX),
        Math.cos(stateRef.rotX),
        Math.sin(stateRef.rotY),
        Math.cos(stateRef.rotY),
        Math.sin(stateRef.rotZ),
        Math.cos(stateRef.rotZ),
        stateRef.cameraX,
        stateRef.cameraY,
        stateRef.passes
      );
      stateRef.lastProjected = outView;
    },
  };
}

function normalizeVector(vec) {
  const len = Math.hypot(vec.x, vec.y, vec.z) || 1;
  return { x: vec.x / len, y: vec.y / len, z: vec.z / len };
}

function buildScene({ layers = 3, radialSegments = 180, rings = 150 } = {}) {
  const totalPoints = layers * radialSegments * rings;
  const verts = new Float32Array(totalPoints * POSITION_COMPONENTS);
  let offset = 0;

  for (let layer = 0; layer < layers; layer++) {
    const layerOffset = layer - layers / 2;
    const baseRadius = 26 + layer * 12;
    for (let ring = 0; ring < rings; ring++) {
      const v = (ring / rings) * Math.PI * 2;
      const height = (ring / rings - 0.5) * 30;
      const wobble = Math.sin(v * 3 + layer * 0.4) * 6;
      for (let segment = 0; segment < radialSegments; segment++) {
        const u = (segment / radialSegments) * Math.PI * 2;
        const radius = baseRadius + Math.cos(u * 2 + layer) * 5 + wobble;
        const x = Math.cos(u) * radius + layerOffset * 8;
        const y = Math.sin(u) * radius;
        const z = height + Math.sin(u * 2 + layer) * 10;
        verts[offset++] = x;
        verts[offset++] = y;
        verts[offset++] = z;
      }
    }
  }

  return { vertices: verts };
}

function buildPalette() {
  const colors = [];
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    const hue = 185 + i * 1.8;
    const lightness = 40 + i * 0.5;
    const alpha = (0.45 + i / steps * 0.45).toFixed(2);
    colors.push(`hsla(${hue}, 82%, ${lightness}%, ${alpha})`);
  }
  return colors;
}

function createFpsCounter(outputEl) {
  const samples = [];
  return {
    tick(delta) {
      if (delta <= 0) return;
      const fps = 1000 / delta;
      samples.push(fps);
      if (samples.length > 40) samples.shift();
      const avg = samples.reduce((sum, value) => sum + value, 0) / samples.length;
      outputEl.textContent = Number.isFinite(avg) ? avg.toFixed(1) : "--";
    },
  };
}
