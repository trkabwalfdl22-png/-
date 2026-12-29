import * as THREE from 'three';
import type { MineralDefinition } from '../types/game';
import type { ProceduralTextures } from './textures';

/**
 * Modular 3D builders for:
 * - Articulated 4x4 Expedition Truck (spinning/steering wheels + roof beacon)
 * - Geological Survey River Boat (buoyant hull + outboard motor + equipment box)
 * - Aerial Survey Quadcopter Drone (4 spinning rotors + downward gimbal camera)
 * - Physical Core Drill Rig (spawns at each completed borehole)
 * - Camp Garage Depot & Wooden River Research Dock
 * - Naturally embedded crystal mineral clusters (no floating loot!)
 */

export interface MountedWeaponRig {
  group: THREE.Group;
  barrelGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
}

function createMuzzleFlashGroup(): THREE.Group {
  const flash = new THREE.Group();
  const matCore = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matOuter = new THREE.MeshBasicMaterial({
    color: 0xff8c1a,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.22), matOuter);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.22), matOuter);
  p2.rotation.x = Math.PI / 2;
  const p3 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), matCore);
  p3.rotation.y = Math.PI / 2;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), matCore);
  p1.position.z = 0.16;
  p2.position.z = 0.16;
  p3.position.z = 0.08;
  core.position.z = 0.05;
  flash.add(p1, p2, p3, core);
  flash.visible = false;
  return flash;
}

export function createMountedMachineGun(variant: 'turret' | 'bow' | 'chin' = 'turret'): MountedWeaponRig {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.34, metalness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111519, roughness: 0.55, metalness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89143, roughness: 0.28, metalness: 0.82 });
  const shieldMat = new THREE.MeshStandardMaterial({ color: 0x2c363e, roughness: 0.58, metalness: 0.45 });

  // Pedestal / ring mount
  const mountH = variant === 'chin' ? 0.22 : variant === 'bow' ? 0.38 : 0.44;
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, mountH, 10), darkMat);
  mount.position.y = variant === 'chin' ? -0.1 : mountH * 0.5;
  g.add(mount);

  const pivotY = variant === 'chin' ? -0.22 : mountH + 0.06;
  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(0, pivotY, 0);

  // Heavy receiver body + top feed cover
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.62), metalMat);
  receiver.position.set(0, 0, 0.08);
  receiver.castShadow = true;
  barrelGroup.add(receiver);

  // Ammo box on left side
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.26), shieldMat);
  ammoBox.position.set(-0.19, -0.02, 0.05);
  barrelGroup.add(ammoBox);

  // Optional armored gun shield for truck & boat turrets
  if (variant !== 'chin') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.04), shieldMat);
    shield.position.set(0, 0.09, 0.32);
    barrelGroup.add(shield);
  }

  // Barrel(s): twin autocannon for helicopter chin turret, heavy single barrel with shroud for truck/boat
  let muzzleZ = 1.24;
  if (variant === 'chin') {
    for (const sx of [-0.075, 0.075]) {
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.42, 8), darkMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(sx, 0, 0.58);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.92, 8), metalMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx, 0, 0.84);
      const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.12, 8), brassMat);
      brake.rotation.x = Math.PI / 2;
      brake.position.set(sx, 0, 1.3);
      barrelGroup.add(shroud, barrel, brake);
    }
    muzzleZ = 1.38;
  } else {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.44, 10), darkMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.03, 0.58);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.86, 10), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, 0.8);
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.12, 8), brassMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.03, 1.24);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.18), brassMat);
    handle.position.set(0, -0.04, -0.26);
    barrelGroup.add(shroud, barrel, brake, handle);
    muzzleZ = 1.32;
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, variant === 'chin' ? 0 : 0.03, muzzleZ);
  barrelGroup.add(muzzlePoint);

  const muzzleFlash = createMuzzleFlashGroup();
  muzzleFlash.position.copy(muzzlePoint.position);
  barrelGroup.add(muzzleFlash);

  g.add(barrelGroup);
  return { group: g, barrelGroup, muzzlePoint, muzzleFlash };
}

/** Under-wing sleek autocannon pod for fixed-wing aircraft (fires clear of fuselage & propeller!) */
export function createWingCannon(): MountedWeaponRig {
  const g = new THREE.Group();
  const podMat = new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.36, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111519, roughness: 0.5, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd19a47, roughness: 0.25, metalness: 0.86 });

  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.55), darkMat);
  pylon.position.set(0, 0.14, -0.1);
  g.add(pylon);

  const barrelGroup = new THREE.Group();
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 1.28, 10), podMat);
  pod.rotation.x = Math.PI / 2;
  pod.position.set(0, -0.02, 0.08);
  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), brassMat);
  noseCone.rotation.x = Math.PI / 2;
  noseCone.position.set(0, -0.02, 0.82);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.15, 8), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.02, 1.05);
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.034, 0.14, 8), brassMat);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, -0.02, 1.62);
  barrelGroup.add(pod, noseCone, barrel, brake);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.02, 1.72);
  barrelGroup.add(muzzlePoint);

  const muzzleFlash = createMuzzleFlashGroup();
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.scale.setScalar(1.35);
  barrelGroup.add(muzzleFlash);

  g.add(barrelGroup);
  return { group: g, barrelGroup, muzzlePoint, muzzleFlash };
}

export interface ArticulatedTruck {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  frontPivots: THREE.Group[];
  beaconLight: THREE.Mesh;
  turret: MountedWeaponRig;
}

export function createDriveableTruck(textures: ProceduralTextures): ArticulatedTruck {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.42, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2329, roughness: 0.65, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd4, roughness: 0.25, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x191a1c, roughness: 0.92, metalness: 0.05 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7cb0c0, roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0.72 });
  const doorMat = new THREE.MeshStandardMaterial({ map: textures.truckDoorTexture, roughness: 0.45, metalness: 0.18 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: 0x3a4854, roughness: 0.82 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.26, 4.45), darkMat);
  chassis.position.y = 0.58;
  chassis.castShadow = true;
  group.add(chassis);

  // Lower body
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 1.55), whiteMat);
  hood.position.set(0, 0.96, 1.32);
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.78, 1.5), whiteMat);
  cab.position.set(0, 1.48, -0.02);
  cab.castShadow = true;
  group.add(cab);

  // Windshield & rear glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 0.08), glassMat);
  windshield.position.set(0, 1.52, 0.74);
  windshield.rotation.x = -0.22;
  group.add(windshield);

  // Door livery panels
  for (const sx of [-0.96, 0.96]) {
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.64), doorMat);
    door.position.set(sx, 1.0, 0.05);
    door.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(door);
  }

  // Truck bed + geological sample crate
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.54, 1.65), whiteMat);
  bed.position.set(0, 0.95, -1.48);
  bed.castShadow = true;
  group.add(bed);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 0.85), cargoMat);
  crate.position.set(0, 1.35, -1.52);
  crate.castShadow = true;
  group.add(crate);

  // Roof rack + amber survey beacon + mounted machine gun
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 1.25), darkMat);
  rack.position.set(0, 1.92, -0.04);
  group.add(rack);
  const beaconLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4a836, emissive: 0xe68c1f, emissiveIntensity: 0.95 })
  );
  beaconLight.position.set(0, 2.02, -0.04);
  group.add(beaconLight);

  const turret = createMountedMachineGun('turret');
  turret.group.position.set(0, 1.96, 0.28);
  group.add(turret.group);

  // Small mounted IKIU whip flag on rear bumper
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.45, 6), chromeMat);
  pole.position.set(-0.82, 1.85, -2.18);
  group.add(pole);
  const miniFlag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.36),
    new THREE.MeshStandardMaterial({ map: textures.flagTexture, side: THREE.DoubleSide, roughness: 0.8 })
  );
  miniFlag.position.set(-0.54, 2.38, -2.18);
  group.add(miniFlag);

  // Headlights
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffdf99, emissiveIntensity: 0.8 });
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headMat);
    hl.position.set(sx, 0.96, 2.1);
    group.add(hl);
  }

  // Wheels (front ones inside steering pivots)
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.36, 10);
  rimGeo.rotateZ(Math.PI / 2);

  for (const [sx, sz, isFront] of [
    [-0.98, 1.38, true],
    [0.98, 1.38, true],
    [-0.98, -1.32, false],
    [0.98, -1.32, false],
  ] as const) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    w.add(rim);
    wheels.push(w);
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(sx, 0.42, sz);
      pivot.add(w);
      group.add(pivot);
      frontPivots.push(pivot);
    } else {
      w.position.set(sx, 0.42, sz);
      group.add(w);
    }
  }

  return { group, wheels, frontPivots, beaconLight, turret };
}

export interface ArticulatedBoat {
  group: THREE.Group;
  propeller: THREE.Mesh;
  turret: MountedWeaponRig;
}

export function createSurveyBoat(textures: ProceduralTextures): ArticulatedBoat {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1c3547, roughness: 0.45, metalness: 0.15 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xeae5d8, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc89143, roughness: 0.45, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f252b, roughness: 0.55, metalness: 0.65 });

  // Main hull + pointed bow
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 3.8), hullMat);
  hull.position.y = 0.22;
  hull.castShadow = true;
  group.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.34, 1.5, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.44);
  bow.position.set(0, 0.22, 2.55);
  group.add(bow);

  // Inner deck & bench
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 3.3), deckMat);
  deck.position.y = 0.48;
  group.add(deck);

  // Orange inflatable side bumpers
  for (const sx of [-1.02, 1.02]) {
    const pontoon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.7, 12), trimMat);
    pontoon.rotation.x = Math.PI / 2;
    pontoon.position.set(sx, 0.42, 0);
    group.add(pontoon);
  }

  // Helm console + grab rail
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.82, 0.55), deckMat);
  consoleBox.position.set(0, 0.94, 0.45);
  group.add(consoleBox);

  // Sample storage cooler & stream sieve box
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.4, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x3b7d8c, roughness: 0.5 })
  );
  crate.position.set(-0.28, 0.72, -0.75);
  group.add(crate);

  // Rear university flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.8, 6), darkMat);
  pole.position.set(0.68, 1.38, -1.65);
  group.add(pole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.46),
    new THREE.MeshStandardMaterial({ map: textures.flagTexture, side: THREE.DoubleSide, roughness: 0.8 })
  );
  flag.position.set(1.04, 2.02, -1.65);
  group.add(flag);

  // Outboard motor + propeller
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.36), darkMat);
  motor.position.set(0, 0.55, -2.05);
  group.add(motor);
  const propeller = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), trimMat);
  propeller.position.set(0, 0.05, -2.18);
  group.add(propeller);

  const turret = createMountedMachineGun('bow');
  turret.group.position.set(0, 0.56, 1.88);
  group.add(turret.group);

  return { group, propeller, turret };
}

export interface ArticulatedDrone {
  group: THREE.Group;
  rotors: THREE.Mesh[];
}

export function createSurveyDrone(): ArticulatedDrone {
  const group = new THREE.Group();
  const rotors: THREE.Mesh[] = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262e35, roughness: 0.42, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe0a854, roughness: 0.35, metalness: 0.4 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.2, transparent: true, opacity: 0.72 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.56), bodyMat);
  group.add(body);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.38), accentMat);
  cap.position.y = 0.08;
  group.add(cap);

  for (const [sx, sz] of [
    [-0.45, 0.45],
    [0.45, 0.45],
    [-0.45, -0.45],
    [0.45, -0.45],
  ]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.68), bodyMat);
    arm.position.set(sx / 2, 0, sz / 2);
    arm.lookAt(sx, 0, sz);
    group.add(arm);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), accentMat);
    motor.position.set(sx, 0.05, sz);
    group.add(motor);

    const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.012, 0.05), rotorMat);
    rotor.position.set(sx, 0.1, sz);
    group.add(rotor);
    rotors.push(rotor);
  }

  return { group, rotors };
}

/** Physical 3D Core Drill Rig placed at each drilled borehole */
export function createDrillRig(code: string): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b444c, roughness: 0.45, metalness: 0.72 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xd99e32, roughness: 0.48, metalness: 0.35 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x6c6b66, roughness: 0.94 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), padMat);
  pad.position.y = 0.1;
  pad.receiveShadow = true;
  group.add(pad);

  // Derrick mast
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.68, 7.2, 0.68), yellowMat);
  mast.position.set(0, 3.7, -0.3);
  mast.castShadow = true;
  group.add(mast);

  // Base engine house
  const house = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 2.2), steelMat);
  house.position.set(0.55, 0.85, 0.5);
  house.castShadow = true;
  group.add(house);

  // Drill pipe collar
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.8, 10), steelMat);
  pipe.position.set(0, 1.9, 0.2);
  group.add(pipe);

  // Core sample trays
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.18, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x8d6e4c, roughness: 0.88 })
  );
  tray.position.set(-1.1, 0.3, 0.9);
  group.add(tray);

  group.userData.drillCode = code;
  return group;
}

/** Wooden River Research Dock for boarding the Geological Survey Boat */
export function createRiverDock(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodGrain,
    normalMap: textures.woodNormal,
    roughness: 0.88,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 2.6), woodMat);
  deck.position.y = 0.32;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  for (const px of [-2.8, 0, 2.8]) {
    for (const pz of [-1.05, 1.05]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8), woodMat);
      post.position.set(px, -0.1, pz);
      group.add(post);
    }
  }
  return group;
}

/** Base Camp Open-Bay Vehicle Garage & Equipment Depot */
export function createVehicleGarage(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    normalMap: textures.metalNormal,
    color: 0xdad6ce,
    roughness: 0.56,
    metalness: 0.35,
  });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e2830, roughness: 0.45, metalness: 0.72 });
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.18, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x676560, roughness: 0.95 })
  );
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  for (const sx of [-3.2, 3.2]) {
    for (const sz of [-2.7, 2.7]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), beamMat);
      col.position.set(sx, 1.85, sz);
      col.castShadow = true;
      group.add(col);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.24, 6.5), metalMat);
  roof.position.y = 3.72;
  roof.castShadow = true;
  group.add(roof);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.2, 0.16), metalMat);
  backWall.position.set(0, 1.75, -2.7);
  backWall.castShadow = true;
  group.add(backWall);

  return group;
}

/** Naturally embedded mineral crystal cluster nestled directly onto bedrock (never floating!) */
export function createMineralCluster(mineral: MineralDefinition, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const hostMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b57,
    map: textures.rockDetail,
    normalMap: textures.rockNormal,
    roughness: 0.9,
  });
  const host = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), hostMat);
  host.scale.set(1.2, 0.55, 1.05);
  host.position.y = 0.16;
  host.receiveShadow = true;
  host.castShadow = true;
  group.add(host);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: mineral.colorHex,
    emissive: mineral.accentHex,
    emissiveIntensity: mineral.group === 'عنصر آزاد' ? 0.22 : 0.08,
    roughness: mineral.luster.includes('فلزی') ? 0.22 : 0.18,
    metalness: mineral.luster.includes('فلزی') ? 0.85 : 0.08,
  });

  const count = 4;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.3;
    let cGeo: THREE.BufferGeometry;
    if (mineral.crystalHabit === 'مکعبی') {
      cGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    } else if (mineral.crystalHabit === 'منشوری شش‌ضلعی') {
      cGeo = new THREE.CylinderGeometry(0.03, 0.085, 0.36 + (i % 2) * 0.12, 6);
    } else if (mineral.crystalHabit === 'ورقه‌ای') {
      cGeo = new THREE.BoxGeometry(0.28, 0.04, 0.22);
    } else if (mineral.crystalHabit === 'دوازده‌وجهی') {
      cGeo = new THREE.DodecahedronGeometry(0.13, 0);
    } else {
      cGeo = new THREE.IcosahedronGeometry(0.14, 0);
    }
    const mesh = new THREE.Mesh(cGeo, crystalMat);
    mesh.position.set(Math.cos(a) * 0.22, 0.34 + (i % 2) * 0.05, Math.sin(a) * 0.2);
    mesh.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.35);
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

/** First-person meshes for the extra tools (soil auger, sediment sieve, magnetometer, camera, GPS receiver) */
export function createExtraFirstPersonTools(): Record<'soil' | 'sediment' | 'magnetometer' | 'camera' | 'gps', THREE.Group> {
  const metal = new THREE.MeshStandardMaterial({ color: 0xbac2c9, roughness: 0.3, metalness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d252b, roughness: 0.55, metalness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc89143, roughness: 0.4, metalness: 0.4 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x3b8c71, roughness: 0.5 });

  // Soil auger
  const soil = new THREE.Group();
  const sShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.55, 8), metal);
  sShaft.rotation.x = Math.PI * 0.35;
  const sHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8), gold);
  sHandle.rotation.z = Math.PI / 2;
  sHandle.position.set(0, 0.14, -0.2);
  soil.add(sShaft, sHandle);
  soil.position.set(0.32, -0.28, -0.5);

  // Stream sediment pan / sieve
  const sediment = new THREE.Group();
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.06, 18), teal);
  pan.rotation.x = 0.5;
  sediment.add(pan);
  sediment.position.set(0.3, -0.26, -0.52);

  // Magnetometer probe
  const magnetometer = new THREE.Group();
  const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.18), gold);
  const magRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), dark);
  magRod.position.set(0, -0.02, -0.3);
  magRod.rotation.x = Math.PI / 2;
  const magSensor = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12), metal);
  magSensor.position.set(0, -0.02, -0.55);
  magnetometer.add(magBox, magRod, magSensor);
  magnetometer.position.set(0.32, -0.26, -0.42);

  // Geological DSLR camera
  const camera = new THREE.Group();
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.09), dark);
  const cLens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.1, 16), metal);
  cLens.rotation.x = Math.PI / 2;
  cLens.position.set(0, 0, -0.07);
  camera.add(cBody, cLens);
  camera.position.set(0.28, -0.22, -0.42);

  // Rugged Handheld GPS Receiver
  const gps = new THREE.Group();
  const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.17, 0.045), gold);
  const gTrim = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.155, 0.048), dark);
  gTrim.position.set(0, 0, -0.004);
  const gScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.082),
    new THREE.MeshBasicMaterial({ color: 0x3b8f79 })
  );
  gScreen.position.set(0, 0.024, 0.026);
  const gAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.08, 8), dark);
  gAnt.position.set(0.032, 0.12, 0);
  gps.add(gBody, gTrim, gScreen, gAnt);
  gps.position.set(0.24, -0.18, -0.38);
  gps.rotation.set(-0.22, -0.2, 0.05);

  return { soil, sediment, magnetometer, camera, gps };
}
