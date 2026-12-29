import * as THREE from 'three';
import type { DinosaurSpeciesDef } from '../data/geology';
import type { FactionId, WeaponId } from '../types/game';
import type { AnimatedFlag } from './assets';
import { getPureEmblemTexture } from './logoUtils';
import { AIRPORT_POS, BASE_HELIPAD_POS, terrainHeightAt } from './terrain';
import type { ProceduralTextures } from './textures';
import { createMountedMachineGun, createWingCannon, type MountedWeaponRig } from './vehicles';

/** Framed matte livery decal carrying the full, crisp, text-free university or association emblem */
function createVehicleLogoDecal(kind: 'assoc' | 'univ', size = 0.72): THREE.Group {
  const decal = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.PlaneGeometry(size + 0.08, size + 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x15222c,
      roughness: 0.85,
      metalness: 0.05,
      envMapIntensity: 0.2,
    })
  );
  decal.add(frame);
  const logoMat = new THREE.MeshStandardMaterial({
    map: getPureEmblemTexture(kind),
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(size, size), logoMat);
  logo.position.z = 0.012;
  decal.add(logo);
  return decal;
}

export interface ArticulatedAirplane {
  group: THREE.Group;
  propeller: THREE.Group;
  beacon: THREE.Mesh;
  leftGun: MountedWeaponRig;
  rightGun: MountedWeaponRig;
  obstacles?: Array<{ x: number; z: number; r: number }>;
}

export interface ArticulatedHelicopter {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  beacon: THREE.Mesh;
  turret: MountedWeaponRig;
}

export interface FirstPersonWeaponRig {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  boltGroup?: THREE.Group;
  ejectionLocalPos?: THREE.Vector3;
  restPos: THREE.Vector3;
  adsPos: THREE.Vector3;
}

export interface AirportBuildResult {
  group: THREE.Group;
  towerBeacon: THREE.Mesh;
  windsock: THREE.Mesh;
  obstacles: Array<{ x: number; z: number; r: number }>;
}

/** Creates a realistic asphalt/concrete Helipad with crisp painted H-circle and perimeter lights */
export function createHelipadPad(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#33393f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e6b23e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f2efe6';
  ctx.fillRect(78, 66, 22, 124);
  ctx.fillRect(156, 66, 22, 124);
  ctx.fillRect(78, 116, 100, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const padMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.2, 0.22, 24),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.85,
      normalMap: textures.rockNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
    })
  );
  padMesh.position.y = 0.11;
  padMesh.receiveShadow = true;
  group.add(padMesh);

  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xffa62b,
    emissiveIntensity: 1.2,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8), lightMat);
    lamp.position.set(Math.cos(a) * 6.9, 0.24, Math.sin(a) * 6.9);
    group.add(lamp);
  }
  return group;
}

/** Builds the physical Alborz Expedition Airport at AIRPORT_POS */
export function createExpeditionAirport(textures: ProceduralTextures): AirportBuildResult {
  const group = new THREE.Group();
  const baseY = terrainHeightAt(AIRPORT_POS.x, AIRPORT_POS.z);
  group.position.set(AIRPORT_POS.x, baseY, AIRPORT_POS.z);
  const obstacles: Array<{ x: number; z: number; r: number }> = [];

  // Runway painted texture
  const rwCanvas = document.createElement('canvas');
  rwCanvas.width = 256;
  rwCanvas.height = 1024;
  const rctx = rwCanvas.getContext('2d')!;
  rctx.fillStyle = '#25292e';
  rctx.fillRect(0, 0, 256, 1024);
  // Edge stripes
  rctx.fillStyle = '#d6d4cc';
  rctx.fillRect(10, 12, 8, 1000);
  rctx.fillRect(238, 12, 8, 1000);
  // Threshold piano keys
  for (let k = 0; k < 5; k++) {
    rctx.fillRect(30 + k * 42, 24, 24, 52);
    rctx.fillRect(30 + k * 42, 948, 24, 52);
  }
  // Centerline dashes
  for (let z = 110; z < 910; z += 64) {
    rctx.fillRect(123, z, 10, 34);
  }
  // Runway numbers
  rctx.fillStyle = '#e8e5dc';
  rctx.font = 'bold 34px monospace';
  rctx.textAlign = 'center';
  rctx.fillText('18', 128, 120);
  rctx.fillText('36', 128, 922);

  const rwTex = new THREE.CanvasTexture(rwCanvas);
  rwTex.colorSpace = THREE.SRGBColorSpace;
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.16, 144),
    new THREE.MeshStandardMaterial({ map: rwTex, roughness: 0.88 })
  );
  runway.position.set(0, 0.08, 0);
  runway.receiveShadow = true;
  group.add(runway);

  // Edge runway lights (green/amber/white)
  const edgeLampMat = new THREE.MeshStandardMaterial({
    color: 0xbef5ff,
    emissive: 0x62d9f5,
    emissiveIntensity: 1.15,
  });
  for (let z = -68; z <= 68; z += 17) {
    for (const sx of [-10.4, 10.4]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.24), edgeLampMat);
      m.position.set(sx, 0.18, z);
      group.add(m);
    }
  }

  // Taxiway & Hangar Apron on the East side of the runway
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.9 });
  const taxi1 = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, 12), apronMat);
  taxi1.position.set(18, 0.07, -18);
  const taxi2 = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, 12), apronMat);
  taxi2.position.set(18, 0.07, 26);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(26, 0.15, 72), apronMat);
  apron.position.set(27, 0.075, 4);
  apron.receiveShadow = true;
  group.add(taxi1, taxi2, apron);

  // Open-Bay Aircraft Hangar at (35, -8) relative to airport center
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    normalMap: textures.metalNormal,
    color: 0xd0d4d8,
    roughness: 0.52,
    metalness: 0.4,
  });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1d252c, roughness: 0.45, metalness: 0.72 });
  const orangeTrim = new THREE.MeshStandardMaterial({ color: 0xc87a2a, roughness: 0.48 });

  const hangar = new THREE.Group();
  hangar.position.set(34, 0.15, -10);
  const hRoof = new THREE.Mesh(new THREE.BoxGeometry(15, 0.35, 18), metalMat);
  hRoof.position.y = 6.2;
  hRoof.castShadow = true;
  const hBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 18), metalMat);
  hBack.position.set(7.3, 3.1, 0);
  hBack.castShadow = true;
  const hSideN = new THREE.Mesh(new THREE.BoxGeometry(15, 6.2, 0.4), metalMat);
  hSideN.position.set(0, 3.1, -8.8);
  hSideN.castShadow = true;
  const hSideS = new THREE.Mesh(new THREE.BoxGeometry(15, 6.2, 0.4), metalMat);
  hSideS.position.set(0, 3.1, 8.8);
  hSideS.castShadow = true;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 18.2), orangeTrim);
  fascia.position.set(-7.35, 5.9, 0);
  hangar.add(hRoof, hBack, hSideN, hSideS, fascia);
  group.add(hangar);
  obstacles.push(
    { x: AIRPORT_POS.x + 41.3, z: AIRPORT_POS.z - 10, r: 4.0 },
    { x: AIRPORT_POS.x + 34, z: AIRPORT_POS.z - 18.8, r: 2.5 },
    { x: AIRPORT_POS.x + 34, z: AIRPORT_POS.z - 1.2, r: 2.5 }
  );

  // Control Tower at (27, -38)
  const tower = new THREE.Group();
  tower.position.set(26, 0.15, -36);
  const tShaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 8.6, 4.2), metalMat);
  tShaft.position.y = 4.3;
  tShaft.castShadow = true;
  const tCabin = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 2.5, 2.6, 8),
    new THREE.MeshStandardMaterial({
      color: 0x5ea2b8,
      emissive: 0x1e404d,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.55,
    })
  );
  tCabin.position.y = 9.9;
  const tCap = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.45, 8), darkSteel);
  tCap.position.y = 11.4;
  const towerBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe082, emissive: 0xffa726, emissiveIntensity: 1.6 })
  );
  towerBeacon.position.y = 12.1;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.5, 6), darkSteel);
  antenna.position.y = 12.6;
  tower.add(tShaft, tCabin, tCap, towerBeacon, antenna);
  group.add(tower);
  obstacles.push({ x: AIRPORT_POS.x + 26, z: AIRPORT_POS.z - 36, r: 3.1 });

  // Fuel Tanks beside Apron
  for (const fz of [16, 21]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.8, 12), orangeTrim);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(35, 1.35, fz);
    tank.castShadow = true;
    group.add(tank);
    obstacles.push({ x: AIRPORT_POS.x + 35, z: AIRPORT_POS.z + fz, r: 2.1 });
  }

  // Windsock Pole
  const wsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.2, 8), darkSteel);
  wsPole.position.set(-14, 2.6, -24);
  const windsock = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0xf0652f, roughness: 0.75 })
  );
  windsock.rotation.z = -Math.PI / 2;
  windsock.position.set(-13.1, 5.0, -24);
  group.add(wsPole, windsock);

  // Airport Helipad Pad at (+27, +36)
  const airportHelipad = createHelipadPad(textures);
  airportHelipad.position.set(27, 0.02, 34);
  group.add(airportHelipad);

  // Base Camp Helipad Pad placed at BASE_HELIPAD_POS
  const baseHelipad = createHelipadPad(textures);
  const bhY = terrainHeightAt(BASE_HELIPAD_POS.x, BASE_HELIPAD_POS.z);
  baseHelipad.position.set(
    BASE_HELIPAD_POS.x - AIRPORT_POS.x,
    bhY - baseY + 0.02,
    BASE_HELIPAD_POS.z - AIRPORT_POS.z
  );
  group.add(baseHelipad);

  // Static Parked Twin-Engine Research Aircraft in Hangar Bay #2 so airport always visibly has multiple planes!
  const parkedTwin = createExplorationAirplane(0x3a647a, 0xe0a854);
  parkedTwin.group.scale.setScalar(1.22);
  parkedTwin.group.position.set(25, 0.15, -10);
  parkedTwin.group.rotation.y = -Math.PI / 2;
  group.add(parkedTwin.group);
  obstacles.push({ x: AIRPORT_POS.x + 25, z: AIRPORT_POS.z - 10, r: 4.5 });

  return { group, towerBeacon, windsock, obstacles };
}

/** Articulated Bush/Exploration Airplane (IKIU-Sky) */
export function createExplorationAirplane(
  accentHex = 0x2f6c5d,
  stripeHex = 0xe0a854
): ArticulatedAirplane {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f1e8,
    roughness: 0.3,
    metalness: 0.2,
    clearcoat: 0.7,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.42, metalness: 0.25 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.38, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7cb8cc,
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.74,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.65, metalness: 0.5 });

  // Fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.45, 5.8), bodyMat);
  fuselage.position.set(0, 1.42, 0);
  fuselage.castShadow = true;
  group.add(fuselage);

  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.76, 1.25, 12), accentMat);
  cowling.rotation.x = Math.PI / 2;
  cowling.position.set(0, 1.38, 3.4);
  cowling.castShadow = true;
  group.add(cowling);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.8, 8), bodyMat);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.set(0, 1.46, -4.2);
  group.add(tailCone);

  // Side accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 5.6), stripeMat);
  stripe.position.set(0, 1.32, 0);
  group.add(stripe);

  // Cockpit Windshield Canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.75, 1.9), glassMat);
  canopy.position.set(0, 2.15, 0.95);
  group.add(canopy);

  // High Main Wing + Wing Struts
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 1.68), bodyMat);
  wing.position.set(0, 2.48, 0.35);
  wing.castShadow = true;
  group.add(wing);

  const wingTips = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.18, 0.55), stripeMat);
  wingTips.position.set(0, 2.48, 0.35);
  group.add(wingTips);

  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), darkMat);
    strut.position.set(sx * 2.1, 1.75, 0.35);
    strut.rotation.z = sx * 0.92;
    group.add(strut);
  }

  // Horizontal & Vertical Tail Stabilizers
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.95), accentMat);
  hStab.position.set(0, 1.68, -5.0);
  const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 1.25), accentMat);
  vStab.position.set(0, 2.32, -4.95);
  group.add(hStab, vStab);

  // Tricycle Landing Gear + Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.1, 0.65],
    [1.1, 0.65],
    [0, 2.65],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), darkMat);
    leg.position.set(wx * 0.8, 0.72, wz);
    leg.rotation.z = wx > 0 ? -0.22 : wx < 0 ? 0.22 : 0;
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.32, wz);
    w.castShadow = true;
    group.add(leg, w);
  }

  // Rotating 2-Blade Nose Propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 1.38, 4.08);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 10), stripeMat);
  spinner.rotation.x = Math.PI / 2;
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.04), darkMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.04), darkMat);
  propeller.add(spinner, blade1, blade2);
  group.add(propeller);

  // Beacon
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xff4d4d, emissive: 0xff2b2b, emissiveIntensity: 1.1 })
  );
  beacon.position.set(0, 3.12, -4.95);
  group.add(beacon);

  // Official Association & University Logo Decals on Fuselage Sides, Tail Fin & Top Wing
  for (const sx of [-1, 1]) {
    const rotY = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const assocFuse = createVehicleLogoDecal('assoc', 0.64);
    assocFuse.position.set(sx * 0.79, 1.72, -0.55);
    assocFuse.rotation.y = rotY;
    group.add(assocFuse);

    const univFuse = createVehicleLogoDecal('univ', 0.64);
    univFuse.position.set(sx * 0.79, 1.72, -1.65);
    univFuse.rotation.y = rotY;
    group.add(univFuse);

    const tailEmblem = createVehicleLogoDecal(sx > 0 ? 'assoc' : 'univ', 0.56);
    tailEmblem.position.set(sx * 0.085, 2.38, -4.95);
    tailEmblem.rotation.y = rotY;
    group.add(tailEmblem);
  }
  const topWingAssoc = createVehicleLogoDecal('assoc', 1.05);
  topWingAssoc.position.set(2.9, 2.58, 0.35);
  topWingAssoc.rotation.x = -Math.PI / 2;
  const topWingUniv = createVehicleLogoDecal('univ', 1.05);
  topWingUniv.position.set(-2.9, 2.58, 0.35);
  topWingUniv.rotation.x = -Math.PI / 2;
  group.add(topWingAssoc, topWingUniv);

  // Twin under-wing autocannon pods (clear of fuselage, struts, and propeller arc!)
  const leftGun = createWingCannon();
  leftGun.group.position.set(-2.95, 2.22, 0.95);
  const rightGun = createWingCannon();
  rightGun.group.position.set(2.95, 2.22, 0.95);
  group.add(leftGun.group, rightGun.group);

  return { group, propeller, beacon, leftGun, rightGun };
}

/** Articulated Tactical Exploration Helicopter (Alborz H-2) */
export function createUtilityHelicopter(): ArticulatedHelicopter {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a3b47,
    roughness: 0.36,
    metalness: 0.35,
    clearcoat: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe0a854, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x82c4d9,
    roughness: 0.08,
    metalness: 0.65,
    transparent: true,
    opacity: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.65, metalness: 0.6 });

  // Cabin Pod
  const pod = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.55, 3.4), bodyMat);
  pod.position.set(0, 1.45, 0.2);
  pod.castShadow = true;
  group.add(pod);

  const noseGlass = new THREE.Mesh(new THREE.SphereGeometry(0.96, 14, 10), glassMat);
  noseGlass.scale.set(0.95, 0.78, 1.15);
  noseGlass.position.set(0, 1.38, 1.75);
  group.add(noseGlass);

  // Side amber stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 3.2), trimMat);
  stripe.position.set(0, 1.12, 0.2);
  group.add(stripe);

  // Engine Cowling
  const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 2.2, 12), darkMat);
  turbine.rotation.x = Math.PI / 2;
  turbine.position.set(0, 2.45, -0.2);
  group.add(turbine);

  // Tail Boom + Vertical Fin
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 4.4, 8), bodyMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 1.68, -3.4);
  boom.castShadow = true;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.85), trimMat);
  fin.position.set(0, 2.25, -5.4);
  group.add(boom, fin);

  // Landing Skids
  for (const sx of [-1.05, 1.05]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.8, 8), darkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.14, 0.35);
    const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), darkMat);
    strutF.position.set(sx * 0.85, 0.52, 1.15);
    strutF.rotation.z = sx > 0 ? 0.32 : -0.32;
    const strutR = strutF.clone();
    strutR.position.z = -0.65;
    group.add(skid, strutF, strutR);
  }

  // Main 4-Blade Rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.05, 0.15);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.65, 8), darkMat);
  mast.position.y = -0.25;
  mainRotor.add(mast);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.04, 0.24), darkMat);
    blade.rotation.y = (i * Math.PI) / 2;
    mainRotor.add(blade);
  }
  group.add(mainRotor);

  // Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.24, 2.25, -5.45);
  const tb1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 0.1), trimMat);
  const tb2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 1.25), trimMat);
  tailRotor.add(tb1, tb2);
  group.add(tailRotor);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xff8833, emissive: 0xff5500, emissiveIntensity: 1.2 })
  );
  beacon.position.set(0, 3.05, -5.4);
  group.add(beacon);

  // Official Association & University Logo Decals on Helicopter Cabin Doors & Tail Fin
  for (const sx of [-1, 1]) {
    const rotY = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const assocDoor = createVehicleLogoDecal('assoc', 0.68);
    assocDoor.position.set(sx * 0.99, 1.66, 0.72);
    assocDoor.rotation.y = rotY;
    group.add(assocDoor);

    const univDoor = createVehicleLogoDecal('univ', 0.68);
    univDoor.position.set(sx * 0.99, 1.66, -0.45);
    univDoor.rotation.y = rotY;
    group.add(univDoor);

    const finEmblem = createVehicleLogoDecal(sx > 0 ? 'univ' : 'assoc', 0.5);
    finEmblem.position.set(sx * 0.085, 2.28, -5.38);
    finEmblem.rotation.y = rotY;
    group.add(finEmblem);
  }

  // Chin-mounted twin autocannon turret slung cleanly beneath & ahead of the nose glass
  const turret = createMountedMachineGun('chin');
  turret.group.position.set(0, 0.72, 2.15);
  group.add(turret.group);

  return { group, mainRotor, tailRotor, beacon, turret };
}

/** First-person Call-of-Duty style 3D firearms with tactical gloved arms, animated bolts & holographic sights */
export function createFirstPersonWeapons(): Record<WeaponId, FirstPersonWeaponRig> {
  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x20262d, roughness: 0.34, metalness: 0.88 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x13171b, roughness: 0.42, metalness: 0.82 });
  const darkGrip = new THREE.MeshStandardMaterial({ color: 0x171a1e, roughness: 0.88, metalness: 0.08 });
  const walnutWood = new THREE.MeshStandardMaterial({ color: 0x8a4722, roughness: 0.56, metalness: 0.06 });
  const bakelite = new THREE.MeshStandardMaterial({ color: 0xa64924, roughness: 0.48, metalness: 0.1 });
  const oliveSleeve = new THREE.MeshStandardMaterial({ color: 0x354038, roughness: 0.86, metalness: 0.05 });
  const tacticalGlove = new THREE.MeshStandardMaterial({ color: 0x1f2326, roughness: 0.82, metalness: 0.12 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a842, roughness: 0.28, metalness: 0.88 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc2cbd2, roughness: 0.2, metalness: 0.94 });
  const sightGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ee5ff,
    roughness: 0.05,
    metalness: 0.08,
    transmission: 0,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const redDotEm = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const greenTritium = new THREE.MeshBasicMaterial({ color: 0x55ff77 });
  const cyanEm = new THREE.MeshStandardMaterial({
    color: 0x62d9f5,
    emissive: 0x3bb4d4,
    emissiveIntensity: 1.35,
  });

  const makeMuzzleFlash = (x: number, y: number, z: number, colorHex: number, scale = 1.0) => {
    const coreMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * scale, 0), coreMat);
    const bladeMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const starA = new THREE.Mesh(new THREE.PlaneGeometry(0.24 * scale, 0.065 * scale), bladeMat);
    const starB = new THREE.Mesh(new THREE.PlaneGeometry(0.065 * scale, 0.24 * scale), bladeMat);
    const starC = new THREE.Mesh(new THREE.PlaneGeometry(0.2 * scale, 0.05 * scale), bladeMat);
    starC.rotation.z = Math.PI / 4;
    const starD = new THREE.Mesh(new THREE.PlaneGeometry(0.2 * scale, 0.05 * scale), bladeMat);
    starD.rotation.z = -Math.PI / 4;
    flash.add(starA, starB, starC, starD);
    flash.position.set(x, y, z);
    flash.visible = false;
    return flash;
  };

  const makeArm = (
    shoulderX: number,
    shoulderY: number,
    shoulderZ: number,
    handX: number,
    handY: number,
    handZ: number
  ) => {
    const g = new THREE.Group();
    const start = new THREE.Vector3(shoulderX, shoulderY, shoulderZ);
    const end = new THREE.Vector3(handX, handY, handZ);
    const len = start.distanceTo(end);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, Math.max(0.12, len - 0.07), 10), oliveSleeve);
    sleeve.rotation.x = Math.PI / 2;
    const armHolder = new THREE.Group();
    armHolder.position.copy(start).lerp(end, 0.44);
    armHolder.lookAt(end);
    armHolder.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.045, 10), darkGrip);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.z = Math.max(0.04, (len - 0.07) * 0.46);
    armHolder.add(cuff);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.066, 0.095), tacticalGlove);
    glove.position.copy(end);
    glove.lookAt(start);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.045), darkSteel);
    knuckle.position.set(0, 0.026, -0.01);
    glove.add(knuckle);

    g.add(armHolder, glove);
    return g;
  };

  // 1. Tactical Kalashnikov AK-47 (id: 'carbine')
  const akG = new THREE.Group();
  const akRec = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.34), darkSteel);
  const akDustCover = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.32, 10, 1, false, -Math.PI / 2, Math.PI), gunmetal);
  akDustCover.rotation.x = Math.PI / 2;
  akDustCover.position.set(0, 0.032, 0.0);

  // Bolt carrier + charging handle (animates back & forth on fire)
  const akBolt = new THREE.Group();
  const akBoltBody = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.11), chrome);
  akBoltBody.position.set(0.026, 0.018, -0.03);
  const akBoltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.034, 8), chrome);
  akBoltKnob.rotation.z = Math.PI / 2;
  akBoltKnob.position.set(0.045, 0.018, -0.01);
  akBolt.add(akBoltBody, akBoltKnob);

  // Iconic wooden AK-47 handguard, buttstock & bakelite grip
  const akLowerHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.042, 0.23), walnutWood);
  akLowerHandguard.position.set(0, -0.006, -0.28);
  const akUpperHandguard = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.21, 10), walnutWood);
  akUpperHandguard.rotation.x = Math.PI / 2;
  akUpperHandguard.position.set(0, 0.032, -0.28);
  const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.25), walnutWood);
  akStock.position.set(0, -0.022, 0.28);
  akStock.rotation.x = 0.09;
  const akGrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.115, 0.048), bakelite);
  akGrip.position.set(0, -0.075, 0.095);
  akGrip.rotation.x = 0.3;

  // Gas block, steel barrel, cleaning rod, front sight hood & slant muzzle brake
  const akBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.44, 10), darkSteel);
  akBarrel.rotation.x = Math.PI / 2;
  akBarrel.position.set(0, 0.01, -0.52);
  const akGasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.17, 8), gunmetal);
  akGasTube.rotation.x = Math.PI / 2;
  akGasTube.position.set(0, 0.034, -0.45);
  const akFrontSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.03), darkSteel);
  akFrontSightBase.position.set(0, 0.036, -0.66);
  const akSlantBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.06, 10), chrome);
  akSlantBrake.rotation.x = Math.PI / 2;
  akSlantBrake.position.set(0, 0.01, -0.75);

  // Iconic curved banana AK magazine
  const akMagSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.085, 0.068), bakelite);
  akMagSeg1.position.set(0, -0.072, -0.07);
  akMagSeg1.rotation.x = -0.15;
  const akMagSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.085, 0.066), bakelite);
  akMagSeg2.position.set(0, -0.145, -0.096);
  akMagSeg2.rotation.x = -0.42;
  const akMagSeg3 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.065, 0.062), bakelite);
  akMagSeg3.position.set(0, -0.202, -0.132);
  akMagSeg3.rotation.x = -0.64;

  // Holographic Red-Dot Optic centered at y = +0.084
  const akRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.14), gunmetal);
  akRail.position.set(0, 0.052, 0.01);
  const holoBase = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.085), darkSteel);
  holoBase.position.set(0, 0.064, 0.01);
  const holoLeft = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.04, 0.072), darkSteel);
  holoLeft.position.set(-0.022, 0.088, 0.01);
  const holoRight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.04, 0.072), darkSteel);
  holoRight.position.set(0.022, 0.088, 0.01);
  const holoTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.072), darkSteel);
  holoTop.position.set(0, 0.109, 0.01);
  const holoLens = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.034), sightGlassMat);
  holoLens.position.set(0, 0.087, 0.005);
  const holoDot = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), redDotEm);
  holoDot.position.set(0, 0.086, 0.005);

  const akFlash = makeMuzzleFlash(0, 0.01, -0.81, 0xffbe4d, 1.15);
  const akArms = makeArm(0.22, -0.22, 0.34, 0.015, -0.07, 0.095);
  const akSupportArm = makeArm(-0.26, -0.24, 0.18, -0.02, -0.025, -0.28);

  akG.add(
    akRec, akDustCover, akBolt, akLowerHandguard, akUpperHandguard, akStock, akGrip,
    akBarrel, akGasTube, akFrontSightBase, akSlantBrake,
    akMagSeg1, akMagSeg2, akMagSeg3,
    akRail, holoBase, holoLeft, holoRight, holoTop, holoLens, holoDot,
    akFlash, akArms, akSupportArm
  );
  const akRest = new THREE.Vector3(0.23, -0.21, -0.36);
  const akAds = new THREE.Vector3(0, -0.086, -0.22);
  akG.position.copy(akRest);

  // 2. Heavy Combat Shotgun (SG-12)
  const sgG = new THREE.Group();
  const sRec = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.074, 0.3), darkSteel);
  const sgBolt = new THREE.Group();
  const sgBoltSlide = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.085), chrome);
  sgBoltSlide.position.set(0.029, 0.014, -0.03);
  sgBolt.add(sgBoltSlide);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.5, 12), gunmetal);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.018, -0.38);
  const sHeatShield = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.02, 0.34), darkSteel);
  sHeatShield.position.set(0, 0.04, -0.32);
  const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 10), darkGrip);
  sTube.rotation.x = Math.PI / 2;
  sTube.position.set(0, -0.016, -0.34);
  const sPump = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.054, 0.2), walnutWood);
  sPump.position.set(0, -0.018, -0.28);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.098, 0.26), darkGrip);
  sStock.position.set(0, -0.024, 0.25);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.048), darkGrip);
  sGrip.position.set(0, -0.072, 0.09);
  sGrip.rotation.x = 0.28;
  // Side shell holder
  for (let i = 0; i < 4; i++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.046, 8), bakelite);
    shell.position.set(-0.034, 0.005, -0.08 + i * 0.024);
    sgG.add(shell);
  }
  // Ghost-ring rear & fiber-optic front sight at y = +0.066
  const sRear = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 6, 12), darkSteel);
  sRear.position.set(0, 0.066, 0.09);
  const sFront = new THREE.Mesh(new THREE.SphereGeometry(0.003, 6, 6), greenTritium);
  sFront.position.set(0, 0.062, -0.58);
  const sFlash = makeMuzzleFlash(0, 0.018, -0.66, 0xff6d4d, 1.35);
  const sgArms = makeArm(0.24, -0.22, 0.34, 0.015, -0.07, 0.09);
  const sgSupport = makeArm(-0.27, -0.24, 0.18, -0.018, -0.028, -0.28);
  sgG.add(sRec, sgBolt, sBarrel, sHeatShield, sTube, sPump, sStock, sGrip, sRear, sFront, sFlash, sgArms, sgSupport);
  const sgRest = new THREE.Vector3(0.25, -0.22, -0.37);
  const sgAds = new THREE.Vector3(0, -0.066, -0.24);
  sgG.position.copy(sgRest);

  // 3. Tactical Pistol (K-9)
  const pistolG = new THREE.Group();
  const pSlide = new THREE.Group();
  const pSlideMain = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.24), gunmetal);
  pSlideMain.position.set(0, 0.044, -0.04);
  const pRearLeft = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.014, 0.012), darkSteel);
  pRearLeft.position.set(-0.011, 0.068, 0.068);
  const pRearRight = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.014, 0.012), darkSteel);
  pRearRight.position.set(0.011, 0.068, 0.068);
  const pDotL = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), greenTritium);
  pDotL.position.set(-0.011, 0.068, 0.075);
  const pDotR = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), greenTritium);
  pDotR.position.set(0.011, 0.068, 0.075);
  const pFrontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), greenTritium);
  pFrontDot.position.set(0, 0.068, -0.145);
  pSlide.add(pSlideMain, pRearLeft, pRearRight, pDotL, pDotR, pFrontDot);

  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.028, 0.21), darkGrip);
  pFrame.position.set(0, 0.015, -0.025);
  const pTacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.065, 8), darkSteel);
  pTacLight.rotation.x = Math.PI / 2;
  pTacLight.position.set(0, -0.006, -0.1);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.125, 0.054), darkGrip);
  pGrip.position.set(0, -0.052, 0.048);
  pGrip.rotation.x = 0.24;
  const pFlash = makeMuzzleFlash(0, 0.044, -0.19, 0xffd166, 0.82);
  const pArmR = makeArm(0.22, -0.22, 0.34, 0.012, -0.05, 0.05);
  const pArmL = makeArm(-0.22, -0.24, 0.32, -0.016, -0.055, 0.04);
  pistolG.add(pSlide, pFrame, pTacLight, pGrip, pFlash, pArmR, pArmL);
  const pistolRest = new THREE.Vector3(0.22, -0.2, -0.4);
  const pistolAds = new THREE.Vector3(0, -0.068, -0.32);
  pistolG.position.copy(pistolRest);

  // 4. Heavy Machine Gun Alborz MG-88 (id: 'pulse')
  const mgG = new THREE.Group();
  const mgBody = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.105, 0.44), darkSteel);
  const mgBolt = new THREE.Group();
  const mgHandle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.095), chrome);
  mgHandle.position.set(0.048, 0.02, -0.04);
  mgBolt.add(mgHandle);
  const mgShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.42, 12), gunmetal);
  mgShroud.rotation.x = Math.PI / 2;
  mgShroud.position.set(0, 0.014, -0.42);
  const mgCoreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.28), cyanEm);
  mgCoreGlow.position.set(0, 0.016, -0.38);
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.18, 10), chrome);
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(0, 0.014, -0.68);
  const mgComp = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.07), darkSteel);
  mgComp.position.set(0, 0.014, -0.77);

  // Side 100-round heavy drum & brass ammo belt
  const mgDrum = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.145, 0.155), oliveSleeve);
  mgDrum.position.set(-0.078, -0.095, -0.05);
  for (let b = 0; b < 5; b++) {
    const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.048, 6), brassMat);
    bullet.rotation.z = Math.PI / 2;
    bullet.position.set(-0.058 + b * 0.008, -0.015 + b * 0.008, -0.05);
    mgG.add(bullet);
  }
  const mgStock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.105, 0.26), darkGrip);
  mgStock.position.set(0, -0.015, 0.28);
  const mgGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.052), darkGrip);
  mgGrip.position.set(0, -0.088, 0.11);
  mgGrip.rotation.x = 0.26;
  // Bipod legs folded forward
  for (const bx of [-0.042, 0.042]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 6), darkSteel);
    leg.rotation.x = Math.PI / 2;
    leg.position.set(bx, -0.032, -0.46);
    mgG.add(leg);
  }
  // Tactical Reflex Optic at y = +0.094
  const mgOpticLeft = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.044, 0.08), darkSteel);
  mgOpticLeft.position.set(-0.025, 0.094, 0.0);
  const mgOpticRight = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.044, 0.08), darkSteel);
  mgOpticRight.position.set(0.025, 0.094, 0.0);
  const mgOpticTop = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.007, 0.08), darkSteel);
  mgOpticTop.position.set(0, 0.118, 0.0);
  const mgOpticLens = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.038), sightGlassMat);
  mgOpticLens.position.set(0, 0.094, -0.005);
  const mgDot = new THREE.Mesh(new THREE.SphereGeometry(0.002, 6, 6), cyanEm);
  mgDot.position.set(0, 0.094, -0.005);

  const mgFlash = makeMuzzleFlash(0, 0.014, -0.84, 0x5fd0e8, 1.3);
  const mgArmR = makeArm(0.24, -0.22, 0.34, 0.015, -0.075, 0.11);
  const mgArmL = makeArm(-0.28, -0.24, 0.18, -0.035, -0.025, -0.32);
  mgG.add(
    mgBody, mgBolt, mgShroud, mgCoreGlow, mgBarrel, mgComp,
    mgDrum, mgStock, mgGrip,
    mgOpticLeft, mgOpticRight, mgOpticTop, mgOpticLens, mgDot,
    mgFlash, mgArmR, mgArmL
  );
  const mgRest = new THREE.Vector3(0.24, -0.23, -0.34);
  const mgAds = new THREE.Vector3(0, -0.094, -0.22);
  mgG.position.copy(mgRest);

  // 5. Anti-Armor RPG-7 Launcher (id: 'rpg')
  const rpgG = new THREE.Group();
  const rpgOliveMat = new THREE.MeshStandardMaterial({ color: 0x3b4a33, roughness: 0.62, metalness: 0.35 });
  const rpgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.88, 12), rpgOliveMat);
  rpgTube.rotation.x = Math.PI / 2;
  rpgTube.position.set(0, 0.015, -0.14);
  const rpgHeatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.32, 10), walnutWood);
  rpgHeatShield.rotation.x = Math.PI / 2;
  rpgHeatShield.position.set(0, 0.015, -0.08);
  const rpgCone = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 0.16, 12), darkSteel);
  rpgCone.rotation.x = Math.PI / 2;
  rpgCone.position.set(0, 0.015, 0.34);
  const rpgGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.048), walnutWood);
  rpgGrip.position.set(0, -0.068, -0.26);
  rpgGrip.rotation.x = 0.22;
  const rpgRearGrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), darkGrip);
  rpgRearGrip.position.set(0, -0.062, -0.05);
  // PGO-7 Optical Sight mounted on top-left
  const rpgSightRail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.055, 0.06), darkSteel);
  rpgSightRail.position.set(-0.026, 0.062, -0.15);
  const rpgSightBody = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), darkSteel);
  rpgSightBody.rotation.x = Math.PI / 2;
  rpgSightBody.position.set(-0.026, 0.095, -0.15);
  const rpgSightLens = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), sightGlassMat);
  rpgSightLens.position.set(-0.026, 0.095, -0.068);
  const rpgDot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), redDotEm);
  rpgDot.position.set(-0.026, 0.095, -0.072);

  // Protruding PG-7V Warhead (bound to boltGroup so firing hides it & reload restores it!)
  const rpgWarhead = new THREE.Group();
  const whShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.14, 10), darkSteel);
  whShaft.rotation.x = Math.PI / 2;
  whShaft.position.set(0, 0.015, -0.62);
  const whBulb = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.22, 12), rpgOliveMat);
  whBulb.rotation.x = -Math.PI / 2;
  whBulb.position.set(0, 0.015, -0.78);
  const whBand = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.024, 12), brassMat);
  whBand.rotation.x = Math.PI / 2;
  whBand.position.set(0, 0.015, -0.68);
  const whTip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 0.08, 8), chrome);
  whTip.rotation.x = Math.PI / 2;
  whTip.position.set(0, 0.015, -0.92);
  rpgWarhead.add(whShaft, whBulb, whBand, whTip);

  const rpgFlash = makeMuzzleFlash(0, 0.015, -0.64, 0xff8a2b, 1.55);
  const rpgArmR = makeArm(0.24, -0.22, 0.34, 0.015, -0.065, -0.25);
  const rpgArmL = makeArm(-0.26, -0.24, 0.22, -0.018, -0.055, -0.05);
  rpgG.add(
    rpgTube, rpgHeatShield, rpgCone, rpgGrip, rpgRearGrip,
    rpgSightRail, rpgSightBody, rpgSightLens, rpgDot,
    rpgWarhead, rpgFlash, rpgArmR, rpgArmL
  );
  const rpgRest = new THREE.Vector3(0.22, -0.18, -0.22);
  const rpgAds = new THREE.Vector3(0.026, -0.095, -0.16);
  rpgG.position.copy(rpgRest);

  return {
    carbine: {
      group: akG,
      muzzleFlash: akFlash,
      boltGroup: akBolt,
      ejectionLocalPos: new THREE.Vector3(0.035, 0.022, -0.03),
      restPos: akRest,
      adsPos: akAds,
    },
    scattergun: {
      group: sgG,
      muzzleFlash: sFlash,
      boltGroup: sgBolt,
      ejectionLocalPos: new THREE.Vector3(0.038, 0.018, -0.03),
      restPos: sgRest,
      adsPos: sgAds,
    },
    pistol: {
      group: pistolG,
      muzzleFlash: pFlash,
      boltGroup: pSlide,
      ejectionLocalPos: new THREE.Vector3(0.025, 0.048, -0.04),
      restPos: pistolRest,
      adsPos: pistolAds,
    },
    pulse: {
      group: mgG,
      muzzleFlash: mgFlash,
      boltGroup: mgBolt,
      ejectionLocalPos: new THREE.Vector3(0.052, 0.022, -0.04),
      restPos: mgRest,
      adsPos: mgAds,
    },
    rpg: {
      group: rpgG,
      muzzleFlash: rpgFlash,
      boltGroup: rpgWarhead,
      restPos: rpgRest,
      adsPos: rpgAds,
    },
  };
}

export const FACTION_PALETTE: Record<
  FactionId,
  { name: string; primary: string; secondary: string; emblem: string; outfitHex: string; accentHex: string }
> = {
  red_talon: {
    name: 'سندیکای عقاب سرخ',
    primary: '#a82220',
    secondary: '#1c1e24',
    emblem: '#f0b840',
    outfitHex: '#4f1e1e',
    accentHex: '#e34234',
  },
  goldveil: {
    name: 'کارتل نقاب طلایی',
    primary: '#16171b',
    secondary: '#d9a432',
    emblem: '#ffe28a',
    outfitHex: '#232018',
    accentHex: '#e5b842',
  },
  iron_dune: {
    name: 'گارد آهنین کویر',
    primary: '#b55224',
    secondary: '#d9bd8c',
    emblem: '#1d2228',
    outfitHex: '#63432c',
    accentHex: '#e27b3c',
  },
  cobalt_warden: {
    name: 'نگهبانان کبالت',
    primary: '#173759',
    secondary: '#45c8e8',
    emblem: '#e6f9ff',
    outfitHex: '#1b2e44',
    accentHex: '#4bd5f5',
  },
};

/** Generates a custom, unmistakable waving cloth flag texture + 3D flagpole per rival faction */
export function createFactionFlagTexture(factionId: FactionId): THREE.CanvasTexture {
  const pal = FACTION_PALETTE[factionId];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = pal.primary;
  ctx.fillRect(0, 0, 512, 320);

  if (factionId === 'red_talon') {
    // Diagonal black slash + talon crest
    ctx.fillStyle = pal.secondary;
    ctx.beginPath();
    ctx.moveTo(0, 240);
    ctx.lineTo(512, 40);
    ctx.lineTo(512, 140);
    ctx.lineTo(0, 320);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.emblem;
    ctx.beginPath();
    ctx.moveTo(256, 70);
    ctx.lineTo(310, 155);
    ctx.lineTo(256, 250);
    ctx.lineTo(202, 155);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.arc(256, 155, 22, 0, Math.PI * 2);
    ctx.fill();
  } else if (factionId === 'goldveil') {
    // Vertical gold border bands + centered diamond pickaxe crest
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(0, 0, 512, 36);
    ctx.fillRect(0, 284, 512, 36);
    ctx.strokeStyle = pal.secondary;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(256, 66);
    ctx.lineTo(340, 160);
    ctx.lineTo(256, 254);
    ctx.lineTo(172, 160);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = pal.emblem;
    ctx.fillRect(248, 92, 16, 136);
    ctx.fillRect(204, 152, 104, 16);
  } else if (factionId === 'iron_dune') {
    // Horizontal desert chevrons + iron cog-star
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(0, 120, 512, 80);
    ctx.fillStyle = pal.emblem;
    ctx.beginPath();
    ctx.arc(256, 160, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.primary;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(256 + Math.cos(a) * 32, 160 + Math.sin(a) * 32, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Cobalt Warden: Diagonal cyan stripe + crystal hexagon
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(0, 145, 512, 30);
    ctx.strokeStyle = pal.emblem;
    ctx.lineWidth = 12;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const px = 256 + Math.cos(a) * 68;
      const py = 160 + Math.sin(a) * 68;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = pal.secondary;
    ctx.beginPath();
    ctx.arc(256, 160, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFactionAnimatedFlag(
  factionId: FactionId,
  textures: ProceduralTextures,
  phase = 0
): AnimatedFlag {
  const group = new THREE.Group();
  const pal = FACTION_PALETTE[factionId];
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.4, metalness: 0.85 });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.48, 0.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x565550, roughness: 0.9 })
  );
  base.position.y = 0.17;
  group.add(base);

  const poleH = 7.6;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.1, poleH, 10), steelMat);
  pole.position.y = 0.35 + poleH / 2;
  pole.castShadow = true;
  group.add(pole);

  const finial = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshStandardMaterial({ color: pal.secondary, metalness: 0.8, roughness: 0.25 })
  );
  finial.position.y = 0.35 + poleH + 0.14;
  group.add(finial);

  const fw = 2.95;
  const fh = 1.85;
  const clothGeo = new THREE.PlaneGeometry(fw, fh, 20, 10);
  clothGeo.translate(fw / 2 + 0.065, 0, 0);

  const tex = createFactionFlagTexture(factionId);
  const clothMat = new THREE.MeshPhysicalMaterial({
    map: tex,
    normalMap: textures.flagNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    side: THREE.DoubleSide,
    roughness: 0.82,
  });

  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.position.y = 0.35 + poleH - fh / 2 - 0.16;
  clothMesh.castShadow = true;
  group.add(clothMesh);

  const basePositions = new Float32Array((clothGeo.attributes.position as THREE.BufferAttribute).array);
  return { group, clothMesh, basePositions, phase };
}

/** Flying RPG-7 rocket projectile with glowing exhaust cone */
export function createRpgRocketMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4a33, roughness: 0.5, metalness: 0.4 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.3, metalness: 0.85 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa62b, transparent: true, opacity: 0.92 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 10), bodyMat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.32;
  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.14, 6), tipMat);
  probe.rotation.x = Math.PI / 2;
  probe.position.z = 0.5;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.65, 8), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.52;
  g.add(body, cone, probe, flame);
  return g;
}

/** Red explosive fuel barrel placed in rival faction camps */
export function createExplosiveBarrelMesh(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb82924, roughness: 0.42, metalness: 0.38 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf2c23e, roughness: 0.5, metalness: 0.18 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.55, metalness: 0.7 });

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.12, 12), redMat);
  drum.position.y = 0.56;
  drum.castShadow = true;
  const bandTop = new THREE.Mesh(new THREE.CylinderGeometry(0.395, 0.395, 0.14, 12), stripeMat);
  bandTop.position.y = 0.84;
  const bandBot = new THREE.Mesh(new THREE.CylinderGeometry(0.395, 0.395, 0.14, 12), stripeMat);
  bandBot.position.y = 0.28;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8), capMat);
  cap.position.set(0.14, 1.14, 0.08);
  g.add(drum, bandTop, bandBot, cap);
  return g;
}

export interface ArticulatedDinosaurRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[];
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

/** Stylized, performant animated 3D Dinosaur (Theropod or Ceratopsian) */
export function createDinosaurMesh(spec: DinosaurSpeciesDef): ArticulatedDinosaurRig {
  const root = new THREE.Group();
  root.scale.setScalar(spec.scale);
  const skinMat = new THREE.MeshStandardMaterial({
    color: spec.primaryHex,
    roughness: 0.72,
    metalness: 0.06,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    roughness: 0.62,
    metalness: 0.1,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: spec.bellyHex,
    roughness: 0.78,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xe8e0cb,
    roughness: 0.45,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc83b });

  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  const legs: THREE.Group[] = [];

  if (spec.bodyStyle === 'theropod') {
    body.position.set(0, 2.35, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.4, 2.8), skinMat);
    torso.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.45, 2.4), bellyMat);
    belly.position.set(0, -0.58, 0);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 2.4), accentMat);
    crest.position.set(0, 0.78, -0.1);
    body.add(torso, belly, crest);

    // Neck + massive jaws
    head.position.set(0, 0.72, 1.45);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.95), skinMat);
    neck.position.set(0, 0.45, 0.3);
    neck.rotation.x = 0.4;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.75), skinMat);
    skull.position.set(0, 1.0, 1.05);
    skull.castShadow = true;
    const snoutStripe = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 1.55), accentMat);
    snoutStripe.position.set(0, 1.28, 1.05);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 1.45), bellyMat);
    jaw.position.set(0, 0.48, 1.08);
    jaw.rotation.x = 0.16;
    for (let t = 0; t < 4; t++) {
      const toothL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 5), boneMat);
      toothL.rotation.x = Math.PI;
      toothL.position.set(-0.34, 0.62, 0.78 + t * 0.28);
      const toothR = toothL.clone();
      toothR.position.x = 0.34;
      head.add(toothL, toothR);
    }
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeMat);
    eyeL.position.set(-0.48, 1.16, 0.82);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.48;
    head.add(neck, skull, snoutStripe, jaw, eyeL, eyeR);
    body.add(head);

    // Counterbalance tail
    tail.position.set(0, 0.15, -1.4);
    const tail1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 2.0), skinMat);
    tail1.position.set(0, 0, -0.95);
    const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 2.0), accentMat);
    tail2.position.set(0, -0.05, -2.7);
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 6), skinMat);
    tailTip.rotation.x = -Math.PI / 2;
    tailTip.position.set(0, -0.08, -4.15);
    tail.add(tail1, tail2, tailTip);
    body.add(tail);

    // Tiny arms
    for (const sx of [-0.82, 0.82]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.26), skinMat);
      arm.position.set(sx, -0.22, 1.1);
      arm.rotation.x = 0.5;
      body.add(arm);
    }

    // Two heavy hind legs
    for (const sx of [-0.72, 0.72]) {
      const leg = new THREE.Group();
      leg.position.set(sx, 2.0, -0.25);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 0.9), skinMat);
      thigh.position.y = -0.5;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.5), accentMat);
      shin.position.set(0, -1.42, -0.1);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.98), boneMat);
      foot.position.set(0, -1.88, 0.24);
      leg.add(thigh, shin, foot);
      root.add(leg);
      legs.push(leg);
    }
  } else {
    // Ceratopsian (Triceratops)
    body.position.set(0, 1.65, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.6, 3.2), skinMat);
    torso.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 2.8), bellyMat);
    belly.position.set(0, -0.68, 0);
    body.add(torso, belly);

    head.position.set(0, 0.15, 1.65);
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.15, 0.34, 8), accentMat);
    frill.rotation.x = Math.PI / 2 - 0.32;
    frill.position.set(0, 0.72, 0.28);
    frill.castShadow = true;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 1.65), skinMat);
    skull.position.set(0, 0.12, 0.95);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 7), boneMat);
    hornL.rotation.x = Math.PI / 2 - 0.25;
    hornL.position.set(-0.46, 0.62, 1.35);
    const hornR = hornL.clone();
    hornR.position.x = 0.46;
    const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 7), boneMat);
    noseHorn.rotation.x = Math.PI / 2 - 0.6;
    noseHorn.position.set(0, 0.46, 1.72);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
    eyeL.position.set(-0.58, 0.34, 0.85);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.58;
    head.add(frill, skull, hornL, hornR, noseHorn, eyeL, eyeR);
    body.add(head);

    tail.position.set(0, -0.1, -1.6);
    const tailSeg = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.5, 7), skinMat);
    tailSeg.rotation.x = -Math.PI / 2;
    tailSeg.position.set(0, 0, -1.15);
    tail.add(tailSeg);
    body.add(tail);

    for (const [lx, lz] of [
      [-0.82, 1.0],
      [0.82, 1.0],
      [-0.88, -1.0],
      [0.88, -1.0],
    ]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 1.4, lz);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.4, 0.56), accentMat);
      pillar.position.y = -0.68;
      pillar.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.72), boneMat);
      foot.position.set(0, -1.28, 0.12);
      leg.add(pillar, foot);
      root.add(leg);
      legs.push(leg);
    }
  }

  root.add(body);

  // Floating HP bar above dinosaur
  const hpY = spec.bodyStyle === 'theropod' ? 4.9 : 3.7;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x0d1216, side: THREE.DoubleSide })
  );
  hpBarBg.position.y = hpY;
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.82, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xf0a838, side: THREE.DoubleSide })
  );
  hpBarFill.position.z = 0.01;
  hpBarBg.add(hpBarFill);
  root.add(hpBarBg);

  return { root, body, head, tail, legs, hpBarBg, hpBarFill };
}

/** Collectable fossilized dinosaur skeleton & glowing amber beacon spawned when defeated by RPG */
export function createDinosaurFossilMesh(spec: DinosaurSpeciesDef): THREE.Group {
  const g = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xe3d8be,
    roughness: 0.62,
    metalness: 0.05,
  });
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x5c5040,
    roughness: 0.92,
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
  });

  // Sedimentary matrix slab on ground
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.15, 0.24, 12), slabMat);
  slab.position.y = 0.12;
  slab.receiveShadow = true;
  g.add(slab);

  // Spine vertebrae
  for (let i = 0; i < 6; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.28), boneMat);
    v.position.set(0, 0.34, -1.0 + i * 0.4);
    v.castShadow = true;
    g.add(v);
  }
  // Curved ribcage pairs
  for (let r = 0; r < 4; r++) {
    for (const sx of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.92, 6), boneMat);
      rib.position.set(sx * 0.42, 0.46, -0.35 + r * 0.34);
      rib.rotation.z = sx * 1.05;
      rib.castShadow = true;
      g.add(rib);
    }
  }
  // Fossilized skull with slight species differentiation
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.92), boneMat);
  skull.position.set(0, 0.42, 1.38);
  skull.rotation.x = 0.18;
  skull.castShadow = true;
  g.add(skull);

  if (spec.bodyStyle === 'ceratopsian') {
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.14, 7), boneMat);
    frill.rotation.x = Math.PI / 2 - 0.35;
    frill.position.set(0, 0.62, 1.02);
    g.add(frill);
  }

  // Spinning golden amber diamond beacon above fossil bones
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), beaconMat);
  beacon.position.set(0, 1.65, 0);
  g.add(beacon);

  return g;
}

