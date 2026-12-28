import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltWetRoughness: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  startFinishMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  smokeSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. High-contrast Racing Asphalt Albedo (with subtle aggregate & lane markings)
  const [aspCanvas, aspCtx] = makeCanvas(512, 512);
  aspCtx.fillStyle = '#24272d';
  aspCtx.fillRect(0, 0, 512, 512);

  // Organic fine-grained tarmac micro-aggregate using deterministic PRNG (zero grid artifacts)
  const imgData = aspCtx.getImageData(0, 0, 512, 512);
  const data = imgData.data;
  let seed = 133742;
  for (let p = 0; p < data.length; p += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = (seed >>> 24) & 0xff;
    const v = 34 + (n % 14); // subtle 34..47 charcoal tarmac variation
    data[p] = v;
    data[p + 1] = v + 2;
    data[p + 2] = v + 5;
    data[p + 3] = 255;
  }
  aspCtx.putImageData(imgData, 0, 0);

  // Subtle darker racing groove rubber tracks left & right of center
  const grooveGradL = aspCtx.createLinearGradient(110, 0, 210, 0);
  grooveGradL.addColorStop(0, 'rgba(10,12,15,0)');
  grooveGradL.addColorStop(0.5, 'rgba(10,12,15,0.28)');
  grooveGradL.addColorStop(1, 'rgba(10,12,15,0)');
  aspCtx.fillStyle = grooveGradL;
  aspCtx.fillRect(110, 0, 100, 512);

  const grooveGradR = aspCtx.createLinearGradient(302, 0, 402, 0);
  grooveGradR.addColorStop(0, 'rgba(10,12,15,0)');
  grooveGradR.addColorStop(0.5, 'rgba(10,12,15,0.28)');
  grooveGradR.addColorStop(1, 'rgba(10,12,15,0)');
  aspCtx.fillStyle = grooveGradR;
  aspCtx.fillRect(302, 0, 100, 512);

  // Crisp edge boundary lines + subtle teal GP runoff strip accent
  aspCtx.fillStyle = '#0284c7';
  aspCtx.fillRect(0, 0, 10, 512);
  aspCtx.fillRect(502, 0, 10, 512);
  aspCtx.fillStyle = '#cbd5e1';
  aspCtx.fillRect(14, 0, 8, 512);
  aspCtx.fillRect(490, 0, 8, 512);

  // Dashed center line
  aspCtx.fillStyle = 'rgba(203,213,225,0.62)';
  for (let y = 16; y < 512; y += 64) {
    aspCtx.fillRect(253, y, 6, 32);
  }

  const asphaltMap = new THREE.CanvasTexture(aspCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.ClampToEdgeWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Asphalt Micro-Relief Bump Map (Linear)
  const [bumpCanvas, bumpCtx] = makeCanvas(256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i++) {
    const x = (i * 53) % 256;
    const y = (i * 113) % 256;
    const v = 90 + ((i * 29) % 85);
    bumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    bumpCtx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(bumpCanvas);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.anisotropy = maxAnisotropy;

  // 3. Wet Asphalt Puddle Roughness Map (dark spots = mirror wet puddles, lighter = damp tarmac)
  const [wetCanvas, wetCtx] = makeCanvas(256, 256);
  wetCtx.fillStyle = '#707070';
  wetCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const cx = ((i * 71) % 220) + 18;
    const cy = ((i * 139) % 220) + 18;
    const r = 18 + (i % 26);
    const grad = wetCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, 'rgba(18,18,18,0.92)');
    grad.addColorStop(0.65, 'rgba(42,42,42,0.5)');
    grad.addColorStop(1, 'rgba(112,112,112,0)');
    wetCtx.fillStyle = grad;
    wetCtx.beginPath();
    wetCtx.arc(cx, cy, r, 0, Math.PI * 2);
    wetCtx.fill();
  }
  const asphaltWetRoughness = new THREE.CanvasTexture(wetCanvas);
  asphaltWetRoughness.wrapS = THREE.RepeatWrapping;
  asphaltWetRoughness.wrapT = THREE.RepeatWrapping;
  asphaltWetRoughness.anisotropy = maxAnisotropy;

  // 4. Red & White Apex Rumble Curb
  const [curbCanvas, curbCtx] = makeCanvas(128, 256);
  for (let i = 0; i < 4; i++) {
    curbCtx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f3f4f6';
    curbCtx.fillRect(0, i * 64, 128, 64);
  }
  curbCtx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < 256; y += 16) {
    curbCtx.fillRect(0, y, 128, 2);
  }
  const curbMap = new THREE.CanvasTexture(curbCanvas);
  curbMap.colorSpace = THREE.SRGBColorSpace;
  curbMap.wrapS = THREE.RepeatWrapping;
  curbMap.wrapT = THREE.RepeatWrapping;
  curbMap.anisotropy = maxAnisotropy;

  // 5. Checkered Start/Finish Line
  const [sfCanvas, sfCtx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      sfCtx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
      sfCtx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const startFinishMap = new THREE.CanvasTexture(sfCanvas);
  startFinishMap.colorSpace = THREE.SRGBColorSpace;
  startFinishMap.anisotropy = maxAnisotropy;

  // 6. Carbon Fiber Weave (splitters, rear wing, dash)
  const [carbCanvas, carbCtx] = makeCanvas(64, 64);
  carbCtx.fillStyle = '#15171c';
  carbCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      carbCtx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#232730' : '#111318';
      carbCtx.fillRect(x, y, 7, 7);
    }
  }
  const carbonMap = new THREE.CanvasTexture(carbCanvas);
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);

  // 7. Radial Contact Shadow Disc beneath vehicles
  const [shadCanvas, shadCtx] = makeCanvas(256, 256);
  const shadGrad = shadCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  shadGrad.addColorStop(0, 'rgba(0,0,0,0.82)');
  shadGrad.addColorStop(0.65, 'rgba(0,0,0,0.48)');
  shadGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shadCtx.fillStyle = shadGrad;
  shadCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadCanvas);

  // 8. Soft Smoke / Spray Sprite
  const [smkCanvas, smkCtx] = makeCanvas(128, 128);
  const smkGrad = smkCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  smkGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
  smkGrad.addColorStop(0.45, 'rgba(235,240,248,0.42)');
  smkGrad.addColorStop(1, 'rgba(255,255,255,0)');
  smkCtx.fillStyle = smkGrad;
  smkCtx.fillRect(0, 0, 128, 128);
  const smokeSpriteMap = new THREE.CanvasTexture(smkCanvas);

  return {
    asphaltMap,
    asphaltBump,
    asphaltWetRoughness,
    curbMap,
    startFinishMap,
    carbonMap,
    contactShadowMap,
    smokeSpriteMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      asphaltWetRoughness.dispose();
      curbMap.dispose();
      startFinishMap.dispose();
      carbonMap.dispose();
      contactShadowMap.dispose();
      smokeSpriteMap.dispose();
    },
  };
}
