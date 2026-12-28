import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeVehicleDimensions, validateGLBBuffer } from './glbInspector';
import {
  ASSET_REGISTRY,
  LOCAL_AMBIENTCG_MATERIALS,
  LOCAL_POLYHAVEN_HDRIS,
} from './AssetRegistry';
import { ALL_VEHICLE_CATALOG, MINT_VEHICLE_CATALOG } from './vehicleCatalogData';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

test('validateGLBBuffer rejects malformed or truncated buffers cleanly', () => {
  const tooSmall = new Uint8Array([1, 2, 3]);
  const resSmall = validateGLBBuffer(tooSmall);
  assert.equal(resSmall.valid, false);
  assert.ok(resSmall.error);

  const badMagic = new Uint8Array(32);
  const resMagic = validateGLBBuffer(badMagic);
  assert.equal(resMagic.valid, false);
  assert.match(resMagic.error ?? '', /Invalid GLB magic/i);
});

test('all 30 Mint vehicle GLBs exist on disk and pass GLB validation', () => {
  assert.equal(MINT_VEHICLE_CATALOG.length, 30);
  assert.equal(ALL_VEHICLE_CATALOG.length, 31);

  for (const record of MINT_VEHICLE_CATALOG) {
    assert.ok(record.localUrl, `Missing localUrl for ${record.id}`);
    const absPath = path.join(PUBLIC_ROOT, record.localUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(absPath), true, `Missing GLB on disk: ${absPath}`);
    const bytes = fs.readFileSync(absPath);
    const result = validateGLBBuffer(bytes);
    assert.equal(result.valid, true, `Invalid GLB ${record.id}: ${result.error}`);
    assert.equal(result.meshCount >= 1, true);
    assert.equal(result.rigMode, record.rigMode);
  }
});

test('rigging detector separates 4-wheel cars from static visual shells accurately', () => {
  const heroBytes = fs.readFileSync(
    path.join(PUBLIC_ROOT, 'assets/vehicles/realistic-modern-car.glb'),
  );
  const heroResult = validateGLBBuffer(heroBytes);
  assert.equal(heroResult.valid, true);
  assert.equal(heroResult.rigMode, 'island-4wheel-rig');
  assert.equal(heroResult.forwardAxis, '+Z');
  assert.deepEqual(
    heroResult.detectedWheels.map((w) => w.corner),
    ['fl', 'fr', 'rl', 'rr'],
  );

  const metrics = normalizeVehicleDimensions(heroResult.rawSize, 4.64, heroResult.detectedWheels);
  assert.ok(metrics.scaleFactor > 0.5 && metrics.scaleFactor < 3.0);
  assert.ok(metrics.wheelbaseMeters > 2.2 && metrics.wheelbaseMeters < 3.4);
  assert.ok(metrics.trackWidthMeters > 1.2 && metrics.trackWidthMeters < 2.2);

  const staticBytes = fs.readFileSync(path.join(PUBLIC_ROOT, 'assets/vehicles/gt-race-car.glb'));
  const staticResult = validateGLBBuffer(staticBytes);
  assert.equal(staticResult.valid, true);
  assert.equal(staticResult.rigMode, 'static-shell');
  assert.equal(staticResult.detectedWheels.length, 0);
});

test('all 18 ambientCG PBR sets, 5 Poly Haven HDRIs, and active registry files exist on disk', () => {
  assert.equal(LOCAL_AMBIENTCG_MATERIALS.length, 18);
  assert.equal(LOCAL_POLYHAVEN_HDRIS.length, 5);

  for (const mat of LOCAL_AMBIENTCG_MATERIALS) {
    for (const url of [mat.previewUrl, mat.colorUrl, mat.normalGlUrl, mat.roughnessUrl, mat.displacementUrl]) {
      const abs = path.join(PUBLIC_ROOT, url.replace(/^\//, ''));
      assert.equal(fs.existsSync(abs), true, `Missing PBR texture map: ${abs}`);
    }
    if (mat.id === 'Road007') {
      assert.equal(mat.aoUrl, null);
    } else {
      assert.ok(mat.aoUrl, `Expected AO map for ${mat.id}`);
      const absAo = path.join(PUBLIC_ROOT, mat.aoUrl.replace(/^\//, ''));
      assert.equal(fs.existsSync(absAo), true, `Missing AO map: ${absAo}`);
    }
  }

  for (const hdri of LOCAL_POLYHAVEN_HDRIS) {
    const abs = path.join(PUBLIC_ROOT, hdri.url.replace(/^\//, ''));
    assert.equal(fs.existsSync(abs), true, `Missing HDRI file: ${abs}`);
  }

  for (const veh of Object.values(ASSET_REGISTRY.vehicles)) {
    if (veh.modelUrl) {
      const abs = path.join(PUBLIC_ROOT, veh.modelUrl.replace(/^\//, ''));
      assert.equal(fs.existsSync(abs), true, `Missing registry vehicle: ${abs}`);
    }
  }
});
