import assert from "assert";
import {
	memory,
	getMaxVertexCount,
	getVertexBufferPtr,
	getOutputBufferPtr,
	projectVertices,
} from "../build/debug.js";

const capacity = getMaxVertexCount();
assert.ok(capacity > 0, "WASM vertex capacity should be positive");

const vertexPtr = Number(getVertexBufferPtr());
const outPtr = Number(getOutputBufferPtr());

const POSITION_COMPONENTS = 3;
const OUTPUT_COMPONENTS = 4;

const vertices = new Float32Array(memory.buffer, vertexPtr, capacity * POSITION_COMPONENTS);
const outputs = new Float32Array(memory.buffer, outPtr, capacity * OUTPUT_COMPONENTS);

vertices[0] = 0;
vertices[1] = 0;
vertices[2] = 0;

projectVertices(
	1,
	800,
	600,
	200,
	0,
	1,
	0,
	1,
	0,
	1,
	0,
	0,
	1
);

assert.ok(Number.isFinite(outputs[0]), "Projected X should be finite");
assert.ok(Number.isFinite(outputs[1]), "Projected Y should be finite");
assert.ok(outputs[2] > 0, "Depth should be positive");
assert.ok(outputs[3] >= 0, "Lighting should be non-negative");
assert.ok(outputs[3] <= 1.0001, "Lighting should not exceed 1");

console.log("ok");
