// AssemblyScript implementation of the heavy math routine used by the 3D renderer demo.

const COMPONENTS_PER_VERTEX: i32 = 3;
const COMPONENTS_PER_OUTPUT: i32 = 4;
const MAX_VERTICES: i32 = 150000;
const LIGHT_X: f32 = <f32>0.347;
const LIGHT_Y: f32 = <f32>0.781;
const LIGHT_Z: f32 = <f32>-0.521;
const AMBIENT_LIGHT: f32 = <f32>0.15;
const NORMAL_EPSILON: f32 = <f32>0.0001;

const vertexBufferSize: i32 = MAX_VERTICES * COMPONENTS_PER_VERTEX << 2; // float32 bytes
const outputBufferSize: i32 = MAX_VERTICES * COMPONENTS_PER_OUTPUT << 2;

const vertexBufferPtr: usize = memory.data(vertexBufferSize);
const outputBufferPtr: usize = memory.data(outputBufferSize);

export function getMaxVertexCount(): i32 {
    return MAX_VERTICES;
}

export function getVertexBufferPtr(): usize {
    return vertexBufferPtr;
}

export function getOutputBufferPtr(): usize {
    return outputBufferPtr;
}

export function projectVertices(
    vertexCount: i32,
    width: f32,
    height: f32,
    distance: f32,
    sinX: f32,
    cosX: f32,
    sinY: f32,
    cosY: f32,
    sinZ: f32,
    cosZ: f32,
    cameraX: f32,
    cameraY: f32,
    passes: i32
): void {
    let clampedCount = vertexCount;
    if (clampedCount < 0) clampedCount = 0;
    else if (clampedCount > MAX_VERTICES) clampedCount = MAX_VERTICES;

    let clampedPasses = passes;
    if (clampedPasses < 1) clampedPasses = 1;
    const halfW = width * <f32>0.5;
    const halfH = height * <f32>0.5;
    const scaleX = width * <f32>0.45;
    const scaleY = height * <f32>0.45;
    const depthScale = <f32>180.0;
    const minZ = <f32>0.1;

    for (let pass = 0; pass < clampedPasses; pass++) {
        let vertexPtr = vertexBufferPtr;
        let outPtr = outputBufferPtr;

        for (let i = 0; i < clampedCount; i++) {
            let x = load<f32>(vertexPtr) - cameraX; vertexPtr += 4;
            let y = load<f32>(vertexPtr) - cameraY; vertexPtr += 4;
            let z = load<f32>(vertexPtr); vertexPtr += 4;

            let rx = x * cosZ - y * sinZ;
            let ry = x * sinZ + y * cosZ;
            let rz = z;

            let rxy = ry * cosX - rz * sinX;
            let rzy = ry * sinX + rz * cosX;
            let finalX = rx * cosY + rzy * sinY;
            let finalZ = -rx * sinY + rzy * cosY + distance;
            if (finalZ < minZ) finalZ = minZ;

            let invZ = <f32>1.0 / finalZ;
            let screenX = finalX * invZ * scaleX + halfW;
            let screenY = rxy * invZ * scaleY + halfH;
            let depth = invZ * depthScale;
            if (depth > <f32>1.0) depth = <f32>1.0;

            let worldZ = finalZ - distance;
            let normalX = finalX;
            let normalY = rxy;
            let normalZ = worldZ;
            let normalLen = Mathf.sqrt(normalX * normalX + normalY * normalY + normalZ * normalZ);
            if (normalLen > NORMAL_EPSILON) {
                let invNormal = <f32>1.0 / normalLen;
                normalX *= invNormal;
                normalY *= invNormal;
                normalZ *= invNormal;
            }
            let light = normalX * LIGHT_X + normalY * LIGHT_Y + normalZ * LIGHT_Z;
            if (light < AMBIENT_LIGHT) light = AMBIENT_LIGHT;
            else if (light > <f32>1.0) light = <f32>1.0;

            store<f32>(outPtr, screenX); outPtr += 4;
            store<f32>(outPtr, screenY); outPtr += 4;
            store<f32>(outPtr, depth); outPtr += 4;
            store<f32>(outPtr, light); outPtr += 4;
        }
    }
}
