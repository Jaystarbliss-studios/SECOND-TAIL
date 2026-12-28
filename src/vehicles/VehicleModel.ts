import * as THREE from 'three';
import type { VehicleSpec } from '../config/VehicleConfig';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import { WheelSystem } from './WheelSystem';
import { disposeObjectSubtree, type LoadedVehicleRig } from '../assets/AssetLoader';
import type { VehicleRigMode } from '../assets/glbInspector';

export interface VehicleVisualRig {
  root: THREE.Group; // world position + yaw
  chassisPivot: THREE.Group; // suspension pitch + roll
  wheelSystem: WheelSystem;
  rigMode: VehicleRigMode;
  steeringWheelPivot: THREE.Object3D | null;
  taillightMaterial: THREE.MeshStandardMaterial | null;
  headlightBeamGroup: THREE.Group | null;
  cockpitAnchor: THREE.Vector3;
  bonnetAnchor: THREE.Vector3;
  dispose: () => void;
}

export function buildVehicleVisual(
  spec: VehicleSpec,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  externalRig?: LoadedVehicleRig | null,
): VehicleVisualRig {
  const root = new THREE.Group();
  root.name = `Vehicle_${spec.id}`;

  const chassisPivot = new THREE.Group();
  chassisPivot.name = 'ChassisPivot';
  root.add(chassisPivot);

  const shadowW = externalRig ? Math.max(externalRig.widthMeters * 1.24, 1.8) : spec.chassisWidth * 1.32;
  const shadowL = externalRig ? Math.max(externalRig.lengthMeters * 1.16, 4.2) : spec.chassisLength * 1.24;

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const wheelSystem = new WheelSystem(spec);

  const beamGeo = new THREE.ConeGeometry(1.75, 14, 16, 1, true);
  beamGeo.translate(0, -7, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xcbe7ff,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  if (externalRig) {
    chassisPivot.add(externalRig.root);
    const bound = wheelSystem.bindExternalWheels(externalRig.wheels);
    const rigMode: VehicleRigMode = bound ? externalRig.rigMode : 'static-shell';

    const headlightBeamGroup = new THREE.Group();
    const beamZ = externalRig.lengthMeters * 0.48;
    const beamX = externalRig.widthMeters * 0.32;
    const beamL = new THREE.Mesh(beamGeo, beamMat);
    beamL.position.set(beamX, 0.52, beamZ);
    const beamR = new THREE.Mesh(beamGeo, beamMat);
    beamR.position.set(-beamX, 0.52, beamZ);
    headlightBeamGroup.add(beamL, beamR);
    headlightBeamGroup.visible = false;
    chassisPivot.add(headlightBeamGroup);

    return {
      root,
      chassisPivot,
      wheelSystem,
      rigMode,
      steeringWheelPivot: externalRig.steeringWheel,
      taillightMaterial: null,
      headlightBeamGroup,
      cockpitAnchor: new THREE.Vector3(0.32, 1.08, 0.14),
      bonnetAnchor: new THREE.Vector3(0, 1.02, externalRig.lengthMeters * 0.2),
      dispose: () => disposeObjectSubtree(root),
    };
  }

  // --- Materials ---
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.paintHex,
    metalness: 0.76,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.85,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.carbonMap,
    roughness: 0.42,
    metalness: 0.25,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    roughness: 0.65,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101824,
    metalness: 0.05,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.48 : 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });

  const taillightMaterial = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 1.05,
    roughness: 0.18,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.12,
  });

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.12, 0.22);
  bodyShape.lineTo(2.14, 0.20);
  bodyShape.lineTo(2.22, 0.36);
  bodyShape.quadraticCurveTo(2.02, 0.66, 1.35, 0.74);
  bodyShape.lineTo(0.84, 0.79);
  bodyShape.lineTo(0.55, 0.72);
  bodyShape.lineTo(-0.78, 0.72);
  bodyShape.lineTo(-1.12, 0.92);
  bodyShape.quadraticCurveTo(-1.56, 0.90, -2.06, 0.84);
  bodyShape.lineTo(-2.18, 0.56);
  bodyShape.lineTo(-2.12, 0.22);

  const bodyWidth = 1.62;
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    steps: 1,
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -bodyWidth * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const mainBody = new THREE.Mesh(bodyGeo, paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  chassisPivot.add(mainBody);

  const archGeo = new THREE.BoxGeometry(0.22, 0.42, 1.15);
  const archPositions: [number, number, number][] = [
    [0.86, 0.49, 1.34],
    [-0.86, 0.49, 1.34],
    [0.89, 0.54, -1.34],
    [-0.89, 0.54, -1.34],
  ];
  for (const [ax, ay, az] of archPositions) {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(ax, ay, az);
    arch.castShadow = true;
    chassisPivot.add(arch);
  }

  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(0.84, 0.78);
  cabinShape.lineTo(0.24, 1.19);
  cabinShape.lineTo(-0.56, 1.20);
  cabinShape.lineTo(-1.32, 0.88);
  cabinShape.lineTo(0.84, 0.78);

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    steps: 1,
    depth: 1.34,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -0.67);
  cabinGeo.rotateY(-Math.PI / 2);
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlass.renderOrder = 4;
  chassisPivot.add(cabinGlass);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.84), paintMat);
  roofCap.position.set(0, 1.22, -0.15);
  roofCap.castShadow = true;
  chassisPivot.add(roofCap);

  const aPillarGeo = new THREE.BoxGeometry(0.036, 0.036, 0.72);
  const apL = new THREE.Mesh(aPillarGeo, darkTrimMat);
  apL.position.set(0.72, 1.00, 0.54);
  apL.rotation.x = 0.60;
  apL.rotation.y = 0.05;
  const apR = new THREE.Mesh(aPillarGeo, darkTrimMat);
  apR.position.set(-0.72, 1.00, 0.54);
  apR.rotation.x = 0.60;
  apR.rotation.y = -0.05;
  chassisPivot.add(apL, apR);

  const interiorGroup = new THREE.Group();
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.13, 0.32), carbonMat);
  dash.position.set(0, 0.71, 0.58);
  interiorGroup.add(dash);

  const clusterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
  );
  clusterScreen.position.set(0.34, 0.80, 0.44);
  clusterScreen.rotation.y = Math.PI;
  interiorGroup.add(clusterScreen);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.34, 0.86, 0.30);
  steeringWheelPivot.rotation.x = -0.24;
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.02, 8, 20),
    darkTrimMat,
  );
  const wheelCenter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.03), carbonMat);
  const wheelMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.028, 0.042),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  wheelMarker.position.y = 0.14;
  steeringWheelPivot.add(wheelRim, wheelCenter, wheelMarker);
  interiorGroup.add(steeringWheelPivot);

  const seatGeo = new THREE.BoxGeometry(0.42, 0.48, 0.44);
  const seatL = new THREE.Mesh(seatGeo, darkTrimMat);
  seatL.position.set(0.36, 0.62, -0.32);
  const seatR = new THREE.Mesh(seatGeo, darkTrimMat);
  seatR.position.set(-0.36, 0.62, -0.32);
  interiorGroup.add(seatL, seatR);
  chassisPivot.add(interiorGroup);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.055, 0.46), carbonMat);
  splitter.position.set(0, 0.17, 2.12);
  splitter.castShadow = true;
  chassisPivot.add(splitter);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 0.08), darkTrimMat);
  grille.position.set(0, 0.30, 2.24);
  chassisPivot.add(grille);

  const skirtGeo = new THREE.BoxGeometry(0.12, 0.08, 2.15);
  const skirtL = new THREE.Mesh(skirtGeo, carbonMat);
  skirtL.position.set(0.92, 0.18, 0);
  const skirtR = new THREE.Mesh(skirtGeo, carbonMat);
  skirtR.position.set(-0.92, 0.18, 0);
  chassisPivot.add(skirtL, skirtR);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 0.32), carbonMat);
  diffuser.position.set(0, 0.22, -2.14);
  chassisPivot.add(diffuser);

  const exhaustGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-0.55, -0.40, 0.40, 0.55]) {
    const tip = new THREE.Mesh(exhaustGeo, chromeMat);
    tip.position.set(ex, 0.23, -2.26);
    chassisPivot.add(tip);
  }

  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.045, 0.30), carbonMat);
  wingBlade.position.set(0, 1.13, -2.02);
  wingBlade.rotation.x = 0.09;
  wingBlade.castShadow = true;
  chassisPivot.add(wingBlade);

  const endplateGeo = new THREE.BoxGeometry(0.035, 0.18, 0.38);
  const epL = new THREE.Mesh(endplateGeo, paintMat);
  epL.position.set(0.94, 1.12, -2.02);
  const epR = new THREE.Mesh(endplateGeo, paintMat);
  epR.position.set(-0.94, 1.12, -2.02);
  chassisPivot.add(epL, epR);

  const uprightGeo = new THREE.BoxGeometry(0.04, 0.32, 0.14);
  const upL = new THREE.Mesh(uprightGeo, darkTrimMat);
  upL.position.set(0.46, 0.96, -1.98);
  const upR = new THREE.Mesh(uprightGeo, darkTrimMat);
  upR.position.set(-0.46, 0.96, -1.98);
  chassisPivot.add(upL, upR);

  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.09, 0.14);
  const mirL = new THREE.Mesh(mirrorGeo, paintMat);
  mirL.position.set(0.98, 0.88, 0.48);
  const mirR = new THREE.Mesh(mirrorGeo, paintMat);
  mirR.position.set(-0.98, 0.88, 0.48);
  chassisPivot.add(mirL, mirR);

  const hlGeo = new THREE.BoxGeometry(0.34, 0.08, 0.14);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(0.68, 0.50, 2.15);
  hlL.rotation.y = 0.24;
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(-0.68, 0.50, 2.15);
  hlR.rotation.y = -0.24;
  chassisPivot.add(hlL, hlR);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.075, 0.08), taillightMaterial);
  tailBar.position.set(0, 0.69, -2.20);
  chassisPivot.add(tailBar);

  const headlightBeamGroup = new THREE.Group();
  const beamL = new THREE.Mesh(beamGeo, beamMat);
  beamL.position.set(0.65, 0.48, 2.24);
  const beamR = new THREE.Mesh(beamGeo, beamMat);
  beamR.position.set(-0.65, 0.48, 2.24);
  headlightBeamGroup.add(beamL, beamR);
  headlightBeamGroup.visible = false;
  chassisPivot.add(headlightBeamGroup);

  wheelSystem.createProceduralWheels(root);

  return {
    root,
    chassisPivot,
    wheelSystem,
    rigMode: 'procedural-rig',
    steeringWheelPivot,
    taillightMaterial,
    headlightBeamGroup,
    cockpitAnchor: new THREE.Vector3(0.34, 1.11, 0.12),
    bonnetAnchor: new THREE.Vector3(0, 0.94, 0.95),
    dispose: () => disposeObjectSubtree(root),
  };
}
