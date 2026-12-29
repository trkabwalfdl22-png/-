import * as THREE from 'three';
import { createExpeditionTent, createSolarStation } from './assets';
import { terrainHeightAt } from './terrain';
import type { ProceduralTextures } from './textures';

/**
 * Distant World Landmarks across the 2.4 km × 2.4 km open world:
 * - Mountain Settlement (village houses, water tower, lanterns)
 * - Active Open-Pit Mining Operation (crusher plant, silos, conveyors, terraces)
 * - Abandoned Historic Mining District (old smelter, chimneys, ore chutes)
 * - Lake Research Camp & Second Wooden Pier
 * - Desert Research Outpost
 * - Deep Forest Camp
 * - Walkable Underground Mine Gallery Tunnel (accessible interior!)
 */
export function buildDistantWorldLandmarks(
  scene: THREE.Scene,
  textures: ProceduralTextures
): { obstacles: Array<{ x: number; z: number; r: number }> } {
  const obstacles: Array<{ x: number; z: number; r: number }> = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.rockDetail,
    color: 0xa89b86,
    roughness: 0.94,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x614232, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.45, metalness: 0.72 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8d9194, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.barkDetail, color: 0x7c5c3c, roughness: 0.92 });
  const yellowIndMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.45, metalness: 0.28 });

  // 1. Mountain Settlement "روستای سنگ‌دره" (-195, 82)
  const addHouse = (x: number, z: number, rot: number, w = 6.2, d = 5.0, h = 3.2) => {
    const g = new THREE.Group();
    const y = terrainHeightAt(x, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6), roofMat);
    roof.position.y = h + 0.18;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.0, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.9 })
    );
    door.position.set(0, 1.0, d / 2 + 0.04);
    g.add(body, roof, door);
    g.position.set(x, y - 0.15, z);
    g.rotation.y = rot;
    scene.add(g);
    obstacles.push({ x, z, r: Math.max(w, d) * 0.52 });
  };

  addHouse(-188, 72, 0.25);
  addHouse(-204, 78, -0.45, 7.2, 5.2, 3.6);
  addHouse(-196, 95, 0.85, 5.5, 4.8, 3.0);
  addHouse(-210, 92, 1.5, 5.8, 4.6, 3.1);

  // Settlement Water Tower
  const wtX = -182;
  const wtZ = 94;
  const wt = new THREE.Group();
  for (const lx of [-1.2, 1.2]) {
    for (const lz of [-1.2, 1.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6), steelMat);
      leg.position.set(lx, 3.1, lz);
      wt.add(leg);
    }
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 2.8, 12), concreteMat);
  tank.position.y = 7.2;
  wt.add(tank);
  wt.position.set(wtX, terrainHeightAt(wtX, wtZ) - 0.1, wtZ);
  scene.add(wt);
  obstacles.push({ x: wtX, z: wtZ, r: 2.0 });

  // 2. Active Open-Pit Mining Operation "معدن فعال البرز" (-380, -260)
  const mineX = -380;
  const mineZ = -260;
  const mineY = terrainHeightAt(mineX, mineZ);
  const mineGroup = new THREE.Group();
  mineGroup.position.set(mineX, mineY, mineZ);

  // Processing Plant Building
  const plant = new THREE.Mesh(new THREE.BoxGeometry(18, 9.5, 11), concreteMat);
  plant.position.set(-14, 4.75, -10);
  plant.castShadow = true;
  mineGroup.add(plant);
  obstacles.push({ x: mineX - 14, z: mineZ - 10, r: 8.5 });

  // Twin Concentrate Silos
  for (const sx of [-2, 6]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 14, 16), steelMat);
    silo.position.set(sx, 7, -14);
    mineGroup.add(silo);
    obstacles.push({ x: mineX + sx, z: mineZ - 14, r: 3.6 });
  }

  // Inclined Ore Conveyor Belt
  const conv = new THREE.Mesh(new THREE.BoxGeometry(26, 0.9, 1.8), yellowIndMat);
  conv.position.set(4, 6.2, -5);
  conv.rotation.z = -0.22;
  mineGroup.add(conv);

  // Industrial Haul Dump Truck Silhouette
  const dump = new THREE.Group();
  const dBed = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.2, 3.6), yellowIndMat);
  dBed.position.set(0, 2.4, 0);
  const dCab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 3.1), yellowIndMat);
  dCab.position.set(3.4, 2.1, 0);
  for (const wx of [-1.8, 2.2]) {
    for (const wz of [-1.8, 1.8]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.15, 0.75, 12),
        new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.92 })
      );
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 1.15, wz);
      dump.add(wheel);
    }
  }
  dump.add(dBed, dCab);
  dump.position.set(16, 0, 12);
  dump.rotation.y = 0.55;
  mineGroup.add(dump);
  obstacles.push({ x: mineX + 16, z: mineZ + 12, r: 3.5 });

  scene.add(mineGroup);

  // 3. Abandoned Historic Mining District (350, -280)
  const abX = 350;
  const abZ = -280;
  const abY = terrainHeightAt(abX, abZ);
  const abGroup = new THREE.Group();
  abGroup.position.set(abX, abY, abZ);
  const smelter = new THREE.Mesh(new THREE.BoxGeometry(14, 6.5, 9), stoneMat);
  smelter.position.set(0, 3.25, 0);
  abGroup.add(smelter);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.65, 19, 10), stoneMat);
  chimney.position.set(8.5, 9.5, -2.5);
  abGroup.add(chimney);
  obstacles.push({ x: abX, z: abZ, r: 6.5 }, { x: abX + 8.5, z: abZ - 2.5, r: 2.0 });
  scene.add(abGroup);

  // 4. Lake Research Camp & Pier (132, 182)
  const lTent = createExpeditionTent(textures, true);
  lTent.position.set(126, terrainHeightAt(126, 182) - 0.1, 182);
  lTent.rotation.y = Math.PI / 2;
  scene.add(lTent);
  obstacles.push({ x: 126, z: 182, r: 3.0 });

  const lSolar = createSolarStation();
  lSolar.position.set(134, terrainHeightAt(134, 174) - 0.05, 174);
  scene.add(lSolar);

  // 5. Desert Research Outpost (460, 275)
  const dTent1 = createExpeditionTent(textures, true);
  dTent1.position.set(460, terrainHeightAt(460, 275) - 0.1, 275);
  scene.add(dTent1);
  const dTent2 = createExpeditionTent(textures, false);
  dTent2.position.set(468, terrainHeightAt(468, 282) - 0.1, 282);
  dTent2.rotation.y = -0.7;
  scene.add(dTent2);
  const dSolar = createSolarStation();
  dSolar.position.set(452, terrainHeightAt(452, 278) - 0.05, 278);
  scene.add(dSolar);
  obstacles.push({ x: 460, z: 275, r: 3.2 }, { x: 468, z: 282, r: 2.2 });

  // 6. Deep Forest Camp (15, 245)
  const fTent = createExpeditionTent(textures, false);
  fTent.position.set(15, terrainHeightAt(15, 245) - 0.1, 245);
  fTent.rotation.y = 0.5;
  scene.add(fTent);
  obstacles.push({ x: 15, z: 245, r: 2.4 });

  // 7. Distant Walkable Underground Mine Chamber Interior (placed cleanly far underground at Y = -80)
  const ug = new THREE.Group();
  ug.position.set(65, -80, -45);
  const ugFloor = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.3, 44), stoneMat);
  ugFloor.position.set(0, -0.15, -18);
  const ugCeil = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.4, 44), stoneMat);
  ugCeil.position.set(0, 3.8, -18);
  const ugLeft = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.0, 44), stoneMat);
  ugLeft.position.set(-3.2, 1.85, -18);
  const ugRight = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.0, 44), stoneMat);
  ugRight.position.set(3.2, 1.85, -18);
  const ugBack = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.0, 0.5), stoneMat);
  ugBack.position.set(0, 1.85, -40);
  const ugFront = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.0, 0.5), stoneMat);
  ugFront.position.set(0, 1.85, 4);
  ug.add(ugFloor, ugCeil, ugLeft, ugRight, ugBack, ugFront);

  // Mine timber support arches + rails + warm hanging work lights
  for (let z = 0; z >= -36; z -= 6) {
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), woodMat);
    postL.position.set(-2.7, 1.8, z);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), woodMat);
    postR.position.set(2.7, 1.8, z);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.32, 0.32), woodMat);
    beam.position.set(0, 3.45, z);
    ug.add(postL, postR, beam);

    if (z % 12 === 0) {
      const lamp = new THREE.PointLight(0xffb45c, 8, 16, 1.5);
      lamp.position.set(0, 3.1, z);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe099 })
      );
      bulb.position.set(0, 3.22, z);
      ug.add(lamp, bulb);
    }
  }
  // Exposed glowing copper-gold quartz vein at back of tunnel
  const vein = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.6, 1),
    new THREE.MeshStandardMaterial({
      color: 0x3b9b82,
      emissive: 0x13382e,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  vein.position.set(0.6, 1.3, -38.8);
  ug.add(vein);

  // Rail tracks inside tunnel
  for (const rx of [-0.65, 0.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 40), steelMat);
    rail.position.set(rx, 0.05, -18);
    ug.add(rail);
  }
  scene.add(ug);

  // 8. Rocky Plateau & Fossil Canyon Research Shelter (-265, 325)
  const platTent = createExpeditionTent(textures, false);
  platTent.position.set(-266, terrainHeightAt(-266, 326) - 0.1, 326);
  platTent.rotation.y = 0.8;
  scene.add(platTent);
  obstacles.push({ x: -266, z: 326, r: 2.3 });
  for (let i = 0; i < 4; i++) {
    const lx = -274 + i * 5.2;
    const lz = 312 + (i % 2) * 4.5;
    const mesa = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2 - i * 0.35, 3.8 - i * 0.35, 2.2 + i * 0.7, 7),
      stoneMat
    );
    mesa.position.set(lx, terrainHeightAt(lx, lz) + 0.9, lz);
    scene.add(mesa);
  }

  // 9. Eastern Coastal Headland Dock & Navigation Beacon (615, -35)
  const coastGroup = new THREE.Group();
  const cY = Math.max(0.2, terrainHeightAt(615, -35));
  coastGroup.position.set(615, cY, -35);
  const cDeck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 3.4), woodMat);
  cDeck.position.set(6, 0.4, 0);
  coastGroup.add(cDeck);
  const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 7.5, 8), steelMat);
  beaconPole.position.set(0, 3.75, 0);
  const beaconTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffa833, emissiveIntensity: 1.4 })
  );
  beaconTop.position.set(0, 7.6, 0);
  const coastHut = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 3.8), stoneMat);
  coastHut.position.set(-4.5, 1.4, 1.2);
  coastGroup.add(beaconPole, beaconTop, coastHut);
  scene.add(coastGroup);
  obstacles.push({ x: 615, z: -35, r: 0.9 }, { x: 610.5, z: -33.8, r: 2.6 });

  // 10. Hidden Western Quartz & Gold Vein Cliff Spires (-480, 185)
  const quartzMat = new THREE.MeshStandardMaterial({
    color: 0xf0ece2,
    emissive: 0x2b2310,
    roughness: 0.35,
    metalness: 0.18,
  });
  const cliffGroup = new THREE.Group();
  const cliffY = terrainHeightAt(-480, 185);
  cliffGroup.position.set(-480, cliffY - 0.3, 185);
  for (let i = 0; i < 6; i++) {
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(1.4 + (i % 3) * 0.5, 5.2 + i * 0.9, 6),
      i % 2 === 0 ? quartzMat : stoneMat
    );
    const a = (i / 6) * Math.PI * 2;
    spire.position.set(Math.cos(a) * 3.8, 2.4 + i * 0.35, Math.sin(a) * 3.8);
    spire.rotation.set((i % 2 - 0.5) * 0.16, a, (i % 3 - 1) * 0.12);
    cliffGroup.add(spire);
  }
  scene.add(cliffGroup);
  obstacles.push({ x: -480, z: 185, r: 4.5 });

  return { obstacles };
}
