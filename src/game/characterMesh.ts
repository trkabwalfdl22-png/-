import * as THREE from 'three';
import type { CharacterCustomization, OutfitStyle } from '../types/game';

export interface ArticulatedHumanRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
}

export interface HumanRigOptions {
  skinToneHex?: string;
  outfitColorHex?: string;
  accentColorHex?: string;
  pantsColorHex?: string;
  hairColorHex?: string;
  hairStyle?: CharacterCustomization['hairStyle'];
  outfitStyle?: OutfitStyle;
  heightScale?: number;
  shoulderScale?: number;
  showBackpack?: boolean;
  showHelmet?: boolean;
  securityBadge?: boolean;
}

/**
 * Builds an articulated, multi-part 3D human character rig
 * shared by the playable character preview, vehicle drivers, and living NPCs.
 */
export function createHumanRig(opts: HumanRigOptions = {}): ArticulatedHumanRig {
  const {
    skinToneHex = '#d9b191',
    outfitColorHex = '#3c5a6d',
    accentColorHex = '#d49a45',
    pantsColorHex = '#272f36',
    hairColorHex = '#221b17',
    hairStyle = 'short_classic',
    outfitStyle = 'exploration',
    heightScale = 1.0,
    shoulderScale = 1.0,
    showBackpack = true,
    showHelmet = false,
    securityBadge = false,
  } = opts;

  const root = new THREE.Group();
  root.scale.set(shoulderScale, heightScale, shoulderScale);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinToneHex, roughness: 0.72 });
  const coatMat = new THREE.MeshStandardMaterial({ color: outfitColorHex, roughness: 0.76, metalness: 0.06 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColorHex, roughness: 0.48, metalness: 0.25 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: outfitStyle === 'casual' ? '#364454' : pantsColorHex,
    roughness: 0.85,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColorHex, roughness: 0.86 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.25 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.3 });

  // Legs (hip pivots at y = 0.84)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.11, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.44, 10), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 10), pantsMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.24), bootMat);
    boot.position.set(0, -0.78, 0.04);
    boot.castShadow = true;
    leg.add(boot);

    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  root.add(leftLeg, rightLeg);

  // Pelvis / utility belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.16, 12), pantsMat);
  pelvis.position.y = 0.88;
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.188, 0.06, 12), bootMat);
  belt.position.y = 0.93;
  root.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.04), accentMat);
  buckle.position.set(0, 0.93, 0.18);
  root.add(buckle);

  // Torso group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.18;
  root.add(torsoGroup);

  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.175, 0.48, 12),
    coatMat
  );
  chest.scale.set(1.12, 1, 0.78);
  chest.castShadow = true;
  torsoGroup.add(chest);

  if (outfitStyle === 'exploration') {
    // Field pockets + diagonal radio strap
    for (const sx of [-0.1, 0.1]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.04), accentMat);
      pocket.position.set(sx, -0.05, 0.145);
      torsoGroup.add(pocket);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.34), bootMat);
    strap.position.set(0.02, 0.01, 0);
    strap.rotation.z = 0.48;
    torsoGroup.add(strap);
  } else if (outfitStyle === 'specialized') {
    // Armored tactical/mining chest rig + shoulder guards
    const armorPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.34, 0.28),
      new THREE.MeshStandardMaterial({ color: '#1f262c', roughness: 0.42, metalness: 0.55 })
    );
    armorPlate.position.set(0, 0.03, 0.01);
    armorPlate.castShadow = true;
    torsoGroup.add(armorPlate);

    const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.295), accentMat);
    trimStrip.position.set(0, 0.08, 0.01);
    torsoGroup.add(trimStrip);
  } else {
    // Casual collar / open shirt trim
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 10), accentMat);
    collar.position.set(0, 0.23, 0.01);
    torsoGroup.add(collar);
  }

  if (securityBadge) {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.3, 0.29),
      new THREE.MeshStandardMaterial({ color: '#8f2924', roughness: 0.5, metalness: 0.25 })
    );
    vest.position.set(0, 0.02, 0.01);
    torsoGroup.add(vest);
  }

  // Optional field backpack
  if (showBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.36, 0.16),
      new THREE.MeshStandardMaterial({ color: '#2b343b', roughness: 0.85 })
    );
    pack.position.set(0, 0.03, -0.19);
    pack.castShadow = true;
    torsoGroup.add(pack);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 8), accentMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.22, -0.18);
    torsoGroup.add(roll);
  }

  // Arms (shoulder pivots)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.26, 0.18, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), coatMat);
    arm.add(shoulder);

    const sleeveMat = outfitStyle === 'casual' ? skinMat : coatMat;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.24, 8), coatMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    arm.add(upper);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.22, 8), sleeveMat);
    fore.position.y = -0.33;
    fore.castShadow = true;
    arm.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    hand.position.y = -0.46;
    arm.add(hand);

    return arm;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm, rightArm);

  // Neck & Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  root.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), skinMat);
  neck.position.y = -0.06;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 14), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = 0.05;
  head.castShadow = true;
  headGroup.add(head);

  // Facial features (eyes + nose bridge)
  for (const ex of [-0.046, 0.046]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), scleraMat);
    sclera.position.set(ex, 0.065, 0.115);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeMat);
    pupil.position.set(ex, 0.065, 0.129);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.015), hairMat);
    brow.position.set(ex, 0.092, 0.122);
    headGroup.add(sclera, pupil, brow);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.03), skinMat);
  nose.position.set(0, 0.042, 0.132);
  headGroup.add(nose);

  // Hair styles
  if (hairStyle === 'short_classic' || hairStyle === 'helmet_visor') {
    const capHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    capHair.position.set(0, 0.06, -0.01);
    headGroup.add(capHair);
  } else if (hairStyle === 'ponytail') {
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.143, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    topHair.position.set(0, 0.06, -0.01);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 8), hairMat);
    tail.position.set(0, 0.01, -0.155);
    tail.rotation.x = -0.35;
    headGroup.add(topHair, tail);
  } else if (hairStyle === 'wavy') {
    const wavyTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.148, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hairMat
    );
    wavyTop.position.set(0, 0.055, -0.018);
    const backFall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.1), hairMat);
    backFall.position.set(0, -0.02, -0.105);
    headGroup.add(wavyTop, backFall);
  }

  // Optional protective geological helmet or tactical visor
  if (showHelmet || hairStyle === 'helmet_visor') {
    const helmetMat = new THREE.MeshStandardMaterial({
      color: securityBadge ? '#20262c' : accentColorHex,
      roughness: 0.36,
      metalness: 0.28,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.158, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      helmetMat
    );
    dome.position.set(0, 0.068, 0);
    dome.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.165, 0.022, 16), helmetMat);
    brim.position.set(0, 0.072, 0.02);
    headGroup.add(dome, brim);

    if (hairStyle === 'helmet_visor' || securityBadge) {
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.055, 0.04),
        new THREE.MeshStandardMaterial({
          color: securityBadge ? '#d9534f' : '#7ad6ec',
          emissive: securityBadge ? '#541311' : '#18424d',
          roughness: 0.15,
          metalness: 0.7,
        })
      );
      visor.position.set(0, 0.065, 0.135);
      headGroup.add(visor);
    }
  }

  return { root, leftLeg, rightLeg, leftArm, rightArm, headGroup, torsoGroup };
}

/** Smooth procedural walk / idle animation without modifying Y-up root horizon */
export function animateHumanRig(
  rig: ArticulatedHumanRig,
  elapsed: number,
  moveSpeed: number
): void {
  const walking = moveSpeed > 0.15;
  if (walking) {
    const phase = elapsed * Math.min(12, 5.5 + moveSpeed * 1.4);
    const swing = Math.sin(phase) * 0.52;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.72;
    rig.rightArm.rotation.x = swing * 0.72;
    rig.torsoGroup.position.y = 1.18 + Math.abs(Math.cos(phase)) * 0.03;
  } else {
    rig.leftLeg.rotation.x *= 0.85;
    rig.rightLeg.rotation.x *= 0.85;
    rig.leftArm.rotation.x = Math.sin(elapsed * 1.8) * 0.04;
    rig.rightArm.rotation.x = -Math.sin(elapsed * 1.8) * 0.04;
    rig.torsoGroup.position.y = 1.18 + Math.sin(elapsed * 2.1) * 0.008;
  }
}
