import * as THREE from 'three';
import { GAME_CONFIG } from '../config/GameConfig';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import { TRACK_SAMPLE_COUNT, type TrackSpline } from '../racing/TrackSpline';

export interface BuiltTrackAssets {
  group: THREE.Group;
  asphaltMaterial: THREE.MeshStandardMaterial;
  gantryLights: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function buildCircuitTrack(
  track: TrackSpline,
  textures: ProceduralTextureSet,
): BuiltTrackAssets {
  const group = new THREE.Group();
  group.name = 'CircuitTrack';

  const halfW = GAME_CONFIG.trackHalfWidth; // 8.5m
  const shoulderW = halfW + 1.8; // 10.3m
  const barrierOffset = halfW + 2.1; // 10.6m
  const n = TRACK_SAMPLE_COUNT;

  const disposables: Array<{ dispose: () => void }> = [];

  // --- 1. Main Asphalt Road Ribbon ---
  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  let accumDist = 0;
  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n];
    const prev = track.samples[(i - 1 + n) % n];
    if (i > 0) {
      accumDist += s.position.distanceTo(prev.position);
    }

    const lx = s.position.x - s.right.x * halfW;
    const ly = s.position.y + 0.08;
    const lz = s.position.z - s.right.z * halfW;

    const rx = s.position.x + s.right.x * halfW;
    const ry = s.position.y + 0.08;
    const rz = s.position.z + s.right.z * halfW;

    roadPos.push(lx, ly, lz, rx, ry, rz);
    roadNorm.push(0, 1, 0, 0, 1, 0);
    const vCoord = accumDist / 16;
    roadUv.push(0, vCoord, 1, vCoord);

    if (i < n) {
      const base = i * 2;
      roadIdx.push(base, base + 1, base + 2);
      roadIdx.push(base + 1, base + 3, base + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  disposables.push(roadGeo);

  const asphaltMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.08,
  });
  disposables.push(asphaltMaterial);

  const roadMesh = new THREE.Mesh(roadGeo, asphaltMaterial);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // --- 2. Runoff Apron / Gravel Shoulder ---
  const apronPos: number[] = [];
  const apronNorm: number[] = [];
  const apronIdx: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n];
    apronPos.push(
      s.position.x - s.right.x * shoulderW,
      s.position.y + 0.03,
      s.position.z - s.right.z * shoulderW,
      s.position.x + s.right.x * shoulderW,
      s.position.y + 0.03,
      s.position.z + s.right.z * shoulderW,
    );
    apronNorm.push(0, 1, 0, 0, 1, 0);
    if (i < n) {
      const b = i * 2;
      apronIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const apronGeo = new THREE.BufferGeometry();
  apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(apronPos, 3));
  apronGeo.setAttribute('normal', new THREE.Float32BufferAttribute(apronNorm, 3));
  apronGeo.setIndex(apronIdx);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.92,
    metalness: 0.04,
  });
  disposables.push(apronGeo, apronMat);
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  // --- 3. Raised Red/White Apex Rumble Curbs on Corners ---
  const curbPos: number[] = [];
  const curbNorm: number[] = [];
  const curbUv: number[] = [];
  const curbIdx: number[] = [];
  let curbVertOffset = 0;

  for (let side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const s0 = track.samples[i];
      const s1 = track.samples[(i + 1) % n];
      const isCorner = Math.abs(s0.curvature) > 0.0045;
      if (!isCorner) continue;

      const innerOff = side * (halfW - 0.15);
      const outerOff = side * (halfW + 0.95);

      const p0i = s0.position.clone().addScaledVector(s0.right, innerOff);
      const p0o = s0.position.clone().addScaledVector(s0.right, outerOff);
      const p1i = s1.position.clone().addScaledVector(s1.right, innerOff);
      const p1o = s1.position.clone().addScaledVector(s1.right, outerOff);

      p0i.y += 0.105;
      p0o.y += 0.085;
      p1i.y += 0.105;
      p1o.y += 0.085;

      curbPos.push(
        p0i.x, p0i.y, p0i.z,
        p0o.x, p0o.y, p0o.z,
        p1i.x, p1i.y, p1i.z,
        p1o.x, p1o.y, p1o.z,
      );
      curbNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      curbUv.push(0, i * 0.5, 1, i * 0.5, 0, (i + 1) * 0.5, 1, (i + 1) * 0.5);

      if (side === 1) {
        curbIdx.push(
          curbVertOffset, curbVertOffset + 1, curbVertOffset + 2,
          curbVertOffset + 1, curbVertOffset + 3, curbVertOffset + 2,
        );
      } else {
        curbIdx.push(
          curbVertOffset, curbVertOffset + 2, curbVertOffset + 1,
          curbVertOffset + 1, curbVertOffset + 2, curbVertOffset + 3,
        );
      }
      curbVertOffset += 4;
    }
  }

  if (curbPos.length > 0) {
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNorm, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
    curbGeo.setIndex(curbIdx);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.curbMap,
      roughness: 0.65,
      metalness: 0.05,
    });
    disposables.push(curbGeo, curbMat);
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    group.add(curbMesh);
  }

  // --- 4. Continuous Armco Metallic Guardrails & Instanced Posts ---
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.52,
    roughness: 0.46,
    side: THREE.DoubleSide,
  });
  disposables.push(railMat);

  for (const side of [-1, 1]) {
    const railPos: number[] = [];
    const railNorm: number[] = [];
    const railIdx: number[] = [];

    for (let i = 0; i <= n; i++) {
      const s = track.samples[i % n];
      const rx = s.position.x + s.right.x * (side * barrierOffset);
      const rz = s.position.z + s.right.z * (side * barrierOffset);
      const baseY = s.position.y;
      railPos.push(rx, baseY + 0.32, rz, rx, baseY + 0.88, rz);
      railNorm.push(-s.right.x * side, 0, -s.right.z * side, -s.right.x * side, 0, -s.right.z * side);

      if (i < n) {
        const b = i * 2;
        if (side === 1) {
          railIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        } else {
          railIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
      }
    }

    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
    railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
    railGeo.setIndex(railIdx);
    disposables.push(railGeo);

    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    group.add(railMesh);
  }

  // Instanced guardrail steel posts every 3rd sample
  const postStep = 3;
  const postCount = Math.floor(n / postStep) * 2;
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.14);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.7,
    roughness: 0.45,
  });
  disposables.push(postGeo, postMat);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  postInst.castShadow = true;
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < n; i += postStep) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      if (pIdx >= postCount) break;
      dummy.position.set(
        s.position.x + s.right.x * (side * (barrierOffset + 0.12)),
        s.position.y + 0.46,
        s.position.z + s.right.z * (side * (barrierOffset + 0.12)),
      );
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  group.add(postInst);

  // --- 5. Start/Finish Line, Starting Grid Boxes & Gantry ---
  const sfSample = track.getSampleAt(track.startT);
  const sfYaw = Math.atan2(sfSample.tangent.x, sfSample.tangent.z);

  const sfLine = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2 - 0.8, 3.2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.startFinishMap,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  sfLine.rotation.order = 'YXZ';
  sfLine.rotation.y = sfYaw;
  sfLine.rotation.x = -Math.PI / 2;
  sfLine.position.set(sfSample.position.x, sfSample.position.y + 0.10, sfSample.position.z);
  sfLine.receiveShadow = true;
  group.add(sfLine);

  // Starting grid slot markings behind Start/Finish
  const gridMarkMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const gridLineGeo = new THREE.PlaneGeometry(2.3, 0.22);
  disposables.push(gridMarkMat, gridLineGeo);

  const gridOffsets: Array<{ backMeters: number; lateral: number }> = [
    { backMeters: 9, lateral: -2.8 },
    { backMeters: 16, lateral: 2.8 },
    { backMeters: 23, lateral: -2.8 },
    { backMeters: 30, lateral: 2.8 },
  ];
  for (const g of gridOffsets) {
    const tSlot = (track.startT - g.backMeters / track.totalLength + 1) % 1;
    const s = track.getSampleAt(tSlot);
    const slotMesh = new THREE.Mesh(gridLineGeo, gridMarkMat);
    slotMesh.rotation.order = 'YXZ';
    slotMesh.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
    slotMesh.rotation.x = -Math.PI / 2;
    slotMesh.position.set(
      s.position.x + s.right.x * g.lateral + s.tangent.x * 2.1,
      s.position.y + 0.095,
      s.position.z + s.right.z * g.lateral + s.tangent.z * 2.1,
    );
    group.add(slotMesh);
  }

  // Start/Finish Gantry Arch + 5 Countdown Lights
  const gantry = new THREE.Group();
  gantry.position.copy(sfSample.position);
  gantry.rotation.y = sfYaw;

  const gantrySteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    metalness: 0.78,
    roughness: 0.32,
  });
  const gantryAccentMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  disposables.push(gantrySteelMat, gantryAccentMat);

  const pillarGeo = new THREE.BoxGeometry(0.9, 7.6, 1.1);
  const pillarL = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarL.position.set(halfW + 2.4, 3.8, 0);
  pillarL.castShadow = true;
  const pillarR = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarR.position.set(-(halfW + 2.4), 3.8, 0);
  pillarR.castShadow = true;

  const bridge = new THREE.Mesh(new THREE.BoxGeometry((halfW + 2.9) * 2, 1.35, 1.4), gantrySteelMat);
  bridge.position.set(0, 7.1, 0);
  bridge.castShadow = true;

  const bannerStrip = new THREE.Mesh(new THREE.BoxGeometry((halfW + 2.4) * 2, 0.24, 1.46), gantryAccentMat);
  bannerStrip.position.set(0, 7.82, 0);
  gantry.add(pillarL, pillarR, bridge, bannerStrip);

  const gantryLights: THREE.MeshStandardMaterial[] = [];
  const lightGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16);
  lightGeo.rotateX(Math.PI / 2);
  disposables.push(lightGeo);

  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x2a0808,
      emissive: 0xef4444,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    gantryLights.push(lMat);
    disposables.push(lMat);
    const pod = new THREE.Mesh(lightGeo, lMat);
    pod.position.set((i - 2) * 1.15, 6.22, -0.72);
    gantry.add(pod);
  }
  group.add(gantry);

  // --- 6. Grandstand & Tall Timing Tower Landmark (Visible from Spawn!) ---
  const grandstand = buildGrandstand(disposables);
  grandstand.position.set(
    sfSample.position.x + sfSample.right.x * (halfW + 14),
    sfSample.position.y,
    sfSample.position.z - 12,
  );
  grandstand.rotation.y = sfYaw;
  group.add(grandstand);

  // Tall Race Control Tower near Turn 1 braking zone (landmark vista ahead of grid!)
  const towerSample = track.getSampleAt((track.startT + 0.13) % 1);
  const tower = buildTimingTower(disposables);
  tower.position.set(
    towerSample.position.x - towerSample.right.x * 20,
    towerSample.position.y,
    towerSample.position.z,
  );
  group.add(tower);

  // --- 7. Continuous Horizon Terrain Skirt ---
  const terrainGeo = new THREE.PlaneGeometry(920, 920, 180, 180);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const lowColor = new THREE.Color(0x2d4a2b);
  const midColor = new THREE.Color(0x3f5d38);
  const rockColor = new THREE.Color(0x5b6068);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i) + 60;
    const z = posAttr.getZ(i) + 20;
    posAttr.setX(i, x);
    posAttr.setZ(i, z);
    const y = track.getTerrainHeightAt(x, z);
    posAttr.setY(i, y);

    if (y > 14) {
      tmpColor.copy(midColor).lerp(rockColor, Math.min(1, (y - 14) / 14));
    } else {
      tmpColor.copy(lowColor).lerp(midColor, Math.min(1, Math.max(0, y / 12)));
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  disposables.push(terrainGeo, terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  return {
    group,
    asphaltMaterial,
    gantryLights,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildGrandstand(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const gs = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb8c2cf, roughness: 0.58, metalness: 0.15 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xc82828, roughness: 0.72 });
  disposables.push(concreteMat, roofMat, seatMat);

  const base = new THREE.Mesh(new THREE.BoxGeometry(11, 3.2, 54), concreteMat);
  base.position.set(0, 1.6, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  gs.add(base);

  for (let tier = 0; tier < 4; tier++) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 52), seatMat);
    row.position.set(-2.6 + tier * 1.9, 3.4 + tier * 0.95, 0);
    gs.add(row);
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.45, 56), roofMat);
  canopy.position.set(0.5, 10.6, 0);
  canopy.rotation.z = -0.14;
  canopy.castShadow = true;
  gs.add(canopy);

  const strutGeo = new THREE.BoxGeometry(0.45, 7.6, 0.45);
  disposables.push(strutGeo);
  for (let z = -24; z <= 24; z += 12) {
    const strut = new THREE.Mesh(strutGeo, concreteMat);
    strut.position.set(4.5, 6.8, z);
    gs.add(strut);
  }
  return gs;
}

function buildTimingTower(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const tower = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.65,
    roughness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.15,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.8,
  });
  disposables.push(bodyMat, glassMat, beaconMat);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 24, 16), bodyMat);
  core.position.y = 12;
  core.castShadow = true;
  tower.add(core);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 4.6, 4.2, 20), glassMat);
  deck.position.y = 24.5;
  deck.castShadow = true;
  tower.add(deck);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.0, 0.9, 20), bodyMat);
  cap.position.y = 27.0;
  tower.add(cap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.18, 8, 32), beaconMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 26.6;
  tower.add(ring);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 8, 8), bodyMat);
  spire.position.y = 31.2;
  tower.add(spire);

  return tower;
}
