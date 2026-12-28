export type VehicleRole = 'hero' | 'opponent' | 'traffic' | 'showroom';
export type VehicleRigMode = 'procedural-rig' | 'island-4wheel-rig' | 'static-shell';

export interface GLBCornerWheelBounds {
  corner: 'fl' | 'fr' | 'rl' | 'rr';
  center: [number, number, number];
  size: [number, number, number];
  vertexCount: number;
}

export interface GLBValidationResult {
  valid: boolean;
  error?: string;
  version: number;
  byteLength: number;
  nodeCount: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  rawMin: [number, number, number];
  rawMax: [number, number, number];
  rawSize: [number, number, number];
  islandCount: number;
  rigMode: 'island-4wheel-rig' | 'static-shell';
  forwardAxis: '+Z' | '-Z';
  detectedWheels: GLBCornerWheelBounds[];
}

export interface NormalizedVehicleMetrics {
  scaleFactor: number;
  lengthMeters: number;
  widthMeters: number;
  heightMeters: number;
  wheelbaseMeters: number;
  trackWidthMeters: number;
  wheelRadiusMeters: number;
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const JSON_CHUNK_TYPE = 0x4e4f534a; // 'JSON'
const BIN_CHUNK_TYPE = 0x004e4942; // 'BIN\0'

interface GLTFJsonChunk {
  nodes?: unknown[];
  meshes?: Array<{
    primitives?: Array<{
      attributes?: Record<string, number>;
      indices?: number;
    }>;
  }>;
  materials?: unknown[];
  textures?: unknown[];
  accessors?: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    min?: number[];
    max?: number[];
  }>;
  bufferViews?: Array<{
    byteOffset?: number;
    byteLength: number;
    byteStride?: number;
  }>;
}

/**
 * Validates a binary GLB buffer, inspects its glTF header/JSON/BIN chunks,
 * measures raw bounds & forward orientation, and detects whether 4 distinct corner wheel
 * triangle islands can be cleanly separated from the mesh.
 */
export function validateGLBBuffer(buffer: ArrayBuffer | Uint8Array): GLBValidationResult {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 20) {
    return invalidResult(bytes.byteLength, 'GLB file is smaller than the 20-byte header.');
  }

  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    return invalidResult(bytes.byteLength, `Invalid GLB magic header: 0x${magic.toString(16)}.`);
  }

  const version = view.getUint32(4, true);
  if (version !== 2) {
    return invalidResult(bytes.byteLength, `Unsupported glTF binary version: ${version}.`);
  }

  const declaredLen = view.getUint32(8, true);
  if (declaredLen > bytes.byteLength) {
    return invalidResult(
      bytes.byteLength,
      `Truncated GLB file: header declares ${declaredLen} bytes, actual ${bytes.byteLength} bytes.`,
    );
  }

  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== JSON_CHUNK_TYPE || 20 + jsonChunkLen > bytes.byteLength) {
    return invalidResult(bytes.byteLength, 'Missing or malformed GLB JSON chunk.');
  }

  let json: GLTFJsonChunk;
  try {
    const jsonText = new TextDecoder('utf-8').decode(
      bytes.subarray(20, 20 + jsonChunkLen),
    );
    json = JSON.parse(jsonText) as GLTFJsonChunk;
  } catch (err) {
    return invalidResult(
      bytes.byteLength,
      `Failed to parse GLB JSON chunk: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const binHeaderOffset = 20 + jsonChunkLen;
  let binBytes: Uint8Array | null = null;
  if (binHeaderOffset + 8 <= bytes.byteLength) {
    const binLen = view.getUint32(binHeaderOffset, true);
    const binType = view.getUint32(binHeaderOffset + 4, true);
    if (binType === BIN_CHUNK_TYPE && binHeaderOffset + 8 + binLen <= bytes.byteLength) {
      binBytes = bytes.subarray(binHeaderOffset + 8, binHeaderOffset + 8 + binLen);
    }
  }

  const nodeCount = json.nodes?.length ?? 0;
  const meshCount = json.meshes?.length ?? 0;
  const materialCount = json.materials?.length ?? 0;
  const textureCount = json.textures?.length ?? 0;

  if (meshCount === 0) {
    return invalidResult(bytes.byteLength, 'GLB contains zero meshes.');
  }

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      if (posIdx === undefined) continue;
      const acc = json.accessors?.[posIdx];
      if (acc?.min && acc?.max && acc.min.length >= 3 && acc.max.length >= 3) {
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], acc.min[k]);
          max[k] = Math.max(max[k], acc.max[k]);
        }
      }
    }
  }

  if (!Number.isFinite(min[0]) || !Number.isFinite(max[0])) {
    return invalidResult(bytes.byteLength, 'GLB lacks valid POSITION bounds.');
  }

  const rawSize: [number, number, number] = [
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2],
  ];

  let islandCount = 1;
  let forwardAxis: '+Z' | '-Z' = '+Z';
  let detectedWheels: GLBCornerWheelBounds[] = [];

  const firstPrim = json.meshes?.[0]?.primitives?.[0];
  if (firstPrim && binBytes) {
    const posAccIdx = firstPrim.attributes?.POSITION;
    const posAcc = posAccIdx !== undefined ? json.accessors?.[posAccIdx] : undefined;
    const posView = posAcc?.bufferView !== undefined ? json.bufferViews?.[posAcc.bufferView] : undefined;

    if (posAcc && posView) {
      const binView = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
      const posOff = (posView.byteOffset ?? 0) + (posAcc.byteOffset ?? 0);
      const posStride = posView.byteStride ?? 12;

      const zSpan = max[2] - min[2];
      let frontMaxY = -Infinity;
      let rearMaxY = -Infinity;
      for (let i = 0; i < posAcc.count; i++) {
        const off = posOff + i * posStride;
        const y = binView.getFloat32(off + 4, true);
        const z = binView.getFloat32(off + 8, true);
        if (z > max[2] - zSpan * 0.2) frontMaxY = Math.max(frontMaxY, y);
        if (z < min[2] + zSpan * 0.2) rearMaxY = Math.max(rearMaxY, y);
      }
      if (frontMaxY > rearMaxY + 0.04) {
        forwardAxis = '-Z';
      }

      if (firstPrim.indices !== undefined && meshCount === 1) {
        const idxAcc = json.accessors?.[firstPrim.indices];
        const idxView = idxAcc?.bufferView !== undefined ? json.bufferViews?.[idxAcc.bufferView] : undefined;
        if (idxAcc && idxView) {
          const analysis = analyzePrimitiveIslands(
            binView,
            posAcc.count,
            posOff,
            posStride,
            (idxView.byteOffset ?? 0) + (idxAcc.byteOffset ?? 0),
            idxAcc.count,
            idxAcc.componentType,
            rawSize,
            min,
            max,
          );
          islandCount = analysis.islandCount;
          detectedWheels = analysis.wheels;
        }
      }
    }
  }

  return {
    valid: true,
    version,
    byteLength: bytes.byteLength,
    nodeCount,
    meshCount,
    materialCount,
    textureCount,
    rawMin: min,
    rawMax: max,
    rawSize,
    islandCount,
    rigMode: detectedWheels.length === 4 ? 'island-4wheel-rig' : 'static-shell',
    forwardAxis,
    detectedWheels,
  };
}

function invalidResult(byteLength: number, error: string): GLBValidationResult {
  return {
    valid: false,
    error,
    version: 0,
    byteLength,
    nodeCount: 0,
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    rawMin: [0, 0, 0],
    rawMax: [0, 0, 0],
    rawSize: [0, 0, 0],
    islandCount: 0,
    rigMode: 'static-shell',
    forwardAxis: '+Z',
    detectedWheels: [],
  };
}

function analyzePrimitiveIslands(
  binView: DataView,
  vertexCount: number,
  posOff: number,
  posStride: number,
  idxOff: number,
  idxCount: number,
  idxComponentType: number,
  rawSize: [number, number, number],
  rawMin: [number, number, number],
  rawMax: [number, number, number],
): { islandCount: number; wheels: GLBCornerWheelBounds[] } {
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) parent[i] = i;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const posMap = new Map<string, number>();
  for (let i = 0; i < vertexCount; i++) {
    const o = posOff + i * posStride;
    const kx = Math.round(binView.getFloat32(o, true) * 1000);
    const ky = Math.round(binView.getFloat32(o + 4, true) * 1000);
    const kz = Math.round(binView.getFloat32(o + 8, true) * 1000);
    const key = `${kx},${ky},${kz}`;
    const existing = posMap.get(key);
    if (existing !== undefined) {
      union(i, existing);
    } else {
      posMap.set(key, i);
    }
  }

  const readIndex = (k: number): number =>
    idxComponentType === 5125
      ? binView.getUint32(idxOff + k * 4, true)
      : binView.getUint16(idxOff + k * 2, true);

  for (let t = 0; t + 2 < idxCount; t += 3) {
    const a = readIndex(t);
    const b = readIndex(t + 1);
    const c = readIndex(t + 2);
    union(a, b);
    union(b, c);
  }

  interface IslandStats {
    verts: number;
    min: [number, number, number];
    max: [number, number, number];
  }
  const islands = new Map<number, IslandStats>();
  for (let i = 0; i < vertexCount; i++) {
    const root = find(i);
    let st = islands.get(root);
    if (!st) {
      st = {
        verts: 0,
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      };
      islands.set(root, st);
    }
    st.verts++;
    const o = posOff + i * posStride;
    const x = binView.getFloat32(o, true);
    const y = binView.getFloat32(o + 4, true);
    const z = binView.getFloat32(o + 8, true);
    st.min[0] = Math.min(st.min[0], x);
    st.min[1] = Math.min(st.min[1], y);
    st.min[2] = Math.min(st.min[2], z);
    st.max[0] = Math.max(st.max[0], x);
    st.max[1] = Math.max(st.max[1], y);
    st.max[2] = Math.max(st.max[2], z);
  }

  const centerX = (rawMin[0] + rawMax[0]) * 0.5;
  const centerY = (rawMin[1] + rawMax[1]) * 0.5;
  const centerZ = (rawMin[2] + rawMax[2]) * 0.5;

  const candidates: GLBCornerWheelBounds[] = [];
  for (const st of islands.values()) {
    const sx = st.max[0] - st.min[0];
    const sy = st.max[1] - st.min[1];
    const sz = st.max[2] - st.min[2];
    const cx = (st.min[0] + st.max[0]) * 0.5;
    const cy = (st.min[1] + st.max[1]) * 0.5;
    const cz = (st.min[2] + st.max[2]) * 0.5;

    const isCircularYZ = sy > rawSize[1] * 0.25 && sz > rawSize[2] * 0.10 && Math.abs(sy - sz) < sy * 0.2;
    const isNarrowTire = sx > 0.04 && sx < rawSize[0] * 0.32;
    const isLowerCorner =
      cy < centerY &&
      Math.abs(cx - centerX) > rawSize[0] * 0.22 &&
      Math.abs(cz - centerZ) > rawSize[2] * 0.16;
    const notMainBody = sz < rawSize[2] * 0.5;

    if (st.verts >= 80 && isCircularYZ && isNarrowTire && isLowerCorner && notMainBody) {
      const isLeft = cx > centerX;
      const isFront = cz > centerZ;
      const corner: 'fl' | 'fr' | 'rl' | 'rr' =
        isFront ? (isLeft ? 'fl' : 'fr') : isLeft ? 'rl' : 'rr';
      candidates.push({
        corner,
        center: [cx, cy, cz],
        size: [sx, sy, sz],
        vertexCount: st.verts,
      });
    }
  }

  const uniqueByCorner = new Map<string, GLBCornerWheelBounds>();
  for (const c of candidates) {
    if (!uniqueByCorner.has(c.corner)) {
      uniqueByCorner.set(c.corner, c);
    }
  }

  const wheels =
    uniqueByCorner.size === 4
      ? (['fl', 'fr', 'rl', 'rr'] as const).map((k) => uniqueByCorner.get(k)!)
      : [];

  return {
    islandCount: islands.size,
    wheels,
  };
}

export function normalizeVehicleDimensions(
  rawSize: [number, number, number],
  targetLengthMeters: number,
  wheels: GLBCornerWheelBounds[] = [],
): NormalizedVehicleMetrics {
  const rawLen = Math.max(rawSize[2], rawSize[0], 0.001);
  const scaleFactor = targetLengthMeters / rawLen;
  const widthMeters = rawSize[0] * scaleFactor;
  const heightMeters = rawSize[1] * scaleFactor;
  const lengthMeters = rawSize[2] * scaleFactor;

  let wheelbaseMeters = lengthMeters * 0.6;
  let trackWidthMeters = widthMeters * 0.84;
  let wheelRadiusMeters = 0.35;

  if (wheels.length === 4) {
    const fl = wheels.find((w) => w.corner === 'fl')!;
    const fr = wheels.find((w) => w.corner === 'fr')!;
    const rl = wheels.find((w) => w.corner === 'rl')!;
    const rr = wheels.find((w) => w.corner === 'rr')!;
    const frontZ = (fl.center[2] + fr.center[2]) * 0.5;
    const rearZ = (rl.center[2] + rr.center[2]) * 0.5;
    wheelbaseMeters = Math.abs(frontZ - rearZ) * scaleFactor;
    trackWidthMeters = Math.abs(fl.center[0] - fr.center[0]) * scaleFactor;
    wheelRadiusMeters =
      ((fl.size[1] + fr.size[1] + rl.size[1] + rr.size[1]) / 8) * scaleFactor;
  }

  return {
    scaleFactor,
    lengthMeters,
    widthMeters,
    heightMeters,
    wheelbaseMeters,
    trackWidthMeters,
    wheelRadiusMeters,
  };
}
