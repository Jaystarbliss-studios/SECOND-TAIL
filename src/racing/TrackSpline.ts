import * as THREE from 'three';

export interface TrackSample {
  t: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  distance: number;
  curvature: number;
}

export interface TrackProjection {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  lateralOffset: number; // positive = right of centerline, negative = left
  distanceFromCenter: number;
  elevation: number;
  curvature: number;
}

const CONTROL_POINTS: [number, number, number][] = [
  [0, 0, -60],
  [0, 0, 30],
  [0, 0.5, 145],
  [35, 2.2, 222],
  [112, 5.5, 238],
  [178, 6.8, 186],
  [196, 4.8, 96],
  [145, 2.4, 52],
  [118, 1.4, -12],
  [172, 2.2, -88],
  [142, 3.0, -172],
  [58, 1.6, -196],
  [-24, 0.6, -154],
  [-12, 0.1, -104],
];

export const TRACK_SAMPLE_COUNT = 360;

export class TrackSpline {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  public readonly samples: TrackSample[] = [];
  public readonly startT: number;

  private readonly _up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const pts = CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    // Start/finish line sits cleanly on the flat main straight around (0, 0, 30)
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
      const t = i / TRACK_SAMPLE_COUNT;
      const position = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, this._up).normalize();
      this.samples.push({
        t,
        position,
        tangent,
        right,
        distance: t * this.totalLength,
        curvature: 0,
      });
    }

    // Compute approximate signed curvature for AI braking & apex curbs
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
      const prev = this.samples[(i - 2 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
      const next = this.samples[(i + 2) % TRACK_SAMPLE_COUNT];
      const dTan = new THREE.Vector3().subVectors(next.tangent, prev.tangent);
      const ds = (4 / TRACK_SAMPLE_COUNT) * this.totalLength;
      const sign = Math.sign(dTan.dot(this.samples[i].right)) || 1;
      this.samples[i].curvature = (dTan.length() / Math.max(ds, 0.001)) * sign;
    }

    // Find spline parameter closest to (0, 0, 30) for the start/finish line
    const proj = this.projectPosition(0, 30);
    this.startT = proj.t;
  }

  public getPointAt(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const wrapped = ((t % 1) + 1) % 1;
    return this.curve.getPointAt(wrapped, target);
  }

  public getTangentAt(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const wrapped = ((t % 1) + 1) % 1;
    return this.curve.getTangentAt(wrapped, target).normalize();
  }

  public getSampleAt(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
    return this.samples[idx];
  }

  /**
   * Projects world (x, z) onto the nearest point on the closed track spline.
   * Two-stage search: coarse sample lookup + local golden/ternary refinement.
   */
  public projectPosition(x: number, z: number, hintT?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintT !== undefined) {
      const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * TRACK_SAMPLE_COUNT);
      const windowRadius = 24;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const i = (centerIdx + offset + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
        const p = this.samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    // Fallback to full scan if car teleported or is far from hint
    if (bestDistSq > 900 || hintT === undefined) {
      bestDistSq = Infinity;
      for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
        const p = this.samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    // Local linear segment projection between bestIdx-1 and bestIdx+1
    const prevSample = this.samples[(bestIdx - 1 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const currSample = this.samples[bestIdx];
    const nextSample = this.samples[(bestIdx + 1) % TRACK_SAMPLE_COUNT];

    const segStep = 1 / TRACK_SAMPLE_COUNT;
    let refinedT = currSample.t;

    // Project onto prev->curr and curr->next in XZ
    const candidates: [TrackSample, TrackSample, number][] = [
      [prevSample, currSample, -segStep],
      [currSample, nextSample, 0],
    ];

    let bestRefinedDistSq = Infinity;
    const bestPoint = new THREE.Vector3().copy(currSample.position);

    for (const [a, b, baseOffset] of candidates) {
      const abx = b.position.x - a.position.x;
      const abz = b.position.z - a.position.z;
      const abLenSq = abx * abx + abz * abz;
      const apx = x - a.position.x;
      const apz = z - a.position.z;
      const u = abLenSq > 1e-6 ? THREE.MathUtils.clamp((apx * abx + apz * abz) / abLenSq, 0, 1) : 0;
      const px = a.position.x + abx * u;
      const pz = a.position.z + abz * u;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bestRefinedDistSq) {
        bestRefinedDistSq = d2;
        refinedT = ((currSample.t + baseOffset + u * segStep) % 1 + 1) % 1;
        bestPoint.set(
          px,
          THREE.MathUtils.lerp(a.position.y, b.position.y, u),
          pz,
        );
      }
    }

    const tangent = this.getTangentAt(refinedT);
    const right = new THREE.Vector3().crossVectors(tangent, this._up).normalize();
    const dx = x - bestPoint.x;
    const dz = z - bestPoint.z;
    const lateralOffset = dx * right.x + dz * right.z;

    return {
      t: refinedT,
      point: bestPoint,
      tangent,
      right,
      lateralOffset,
      distanceFromCenter: Math.abs(lateralOffset),
      elevation: bestPoint.y,
      curvature: currSample.curvature,
    };
  }

  /**
   * Computes forward progress along the circuit relative to startT in [0, 1).
   */
  public getProgressFromStart(t: number): number {
    return (((t - this.startT) % 1) + 1) % 1;
  }

  /**
   * Computes world height outside the track for smooth hillside/valley terrain.
   */
  public getTerrainHeightAt(x: number, z: number): number {
    const proj = this.projectPosition(x, z);
    if (proj.distanceFromCenter < 19.0) {
      return proj.elevation - 0.65;
    }
    const edgeDist = proj.distanceFromCenter - 19.0;
    const blend = Math.min(1, edgeDist / 26);
    // Rolling alpine/desert valley hills outside the track corridor
    const hillWave =
      Math.sin(x * 0.016) * Math.cos(z * 0.016) * 14 +
      Math.sin(x * 0.035 + 1.2) * Math.sin(z * 0.028) * 6 +
      Math.max(0, (Math.hypot(x - 60, z - 10) - 210) * 0.22);
    return proj.elevation - 0.65 * (1 - blend) + hillWave * blend;
  }
}
