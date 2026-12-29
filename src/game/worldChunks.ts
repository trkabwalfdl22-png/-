import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OUTCROPS } from '../data/geology';
import { enhanceTerrainMaterial, type WorldShaderUniforms } from './shaders';
import {
  distanceToRiver,
  lakeDistanceFactor,
  roadFactor,
  terrainColorAt,
  terrainHeightAt,
  terrainNormalAt,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
} from './terrain';
import type { ProceduralTextures } from './textures';

/**
 * Dynamic Chunk-Based Open-World Terrain Streaming System
 * - Divides the 2.4 km × 2.4 km world into 160m × 160m chunks
 * - Dynamically loads high-detail chunks near the player, lower-LOD chunks farther out
 * - Automatically disposes and unloads distant chunks beyond the streaming horizon
 * - Generates biome-specific instanced conifers, desert shrubs, and angular boulders per chunk
 */

export const CHUNK_SIZE = 160;
const NEAR_RADIUS_CHUNKS = 1;   // 3×3 high-detail chunks around player (~480m wide)
const FAR_RADIUS_CHUNKS = 2;    // 5×5 streamed chunks (~800m visibility radius, halves draw calls)

interface ChunkBoulder {
  x: number;
  y: number;
  z: number;
  r: number;
  idx: number;
  destroyed: boolean;
}

interface ChunkTree {
  x: number;
  y: number;
  z: number;
  r: number;
  idx: number;
  destroyed: boolean;
}

interface ChunkShrub {
  x: number;
  y: number;
  z: number;
  idx: number;
  destroyed: boolean;
}

interface StreamedChunk {
  key: string;
  cx: number;
  cz: number;
  lod: 'near' | 'far';
  group: THREE.Group;
  disposables: THREE.BufferGeometry[];
  boulders: ChunkBoulder[];
  trees: ChunkTree[];
  shrubs: ChunkShrub[];
  rockInst: THREE.InstancedMesh | null;
  trunkInst: THREE.InstancedMesh | null;
  boughInst: THREE.InstancedMesh | null;
  shrubInst: THREE.InstancedMesh | null;
}

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class WorldChunkStreamer {
  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private chunks = new Map<string, StreamedChunk>();
  private lastPlayerCx = 9999;
  private lastPlayerCz = 9999;

  private terrainMat: THREE.MeshStandardMaterial;
  private trunkGeo: THREE.BufferGeometry;
  private trunkMat: THREE.MeshStandardMaterial;
  private boughGeo: THREE.BufferGeometry;
  private foliageMat: THREE.MeshStandardMaterial;
  private shrubGeo: THREE.BufferGeometry;
  private shrubMat: THREE.MeshStandardMaterial;
  private boulderGeo: THREE.BufferGeometry;
  private boulderMat: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTextures,
    isSoftwareGl: boolean,
    worldUniforms?: WorldShaderUniforms
  ) {
    this.scene = scene;
    this.textures = textures;
    this.isSoftwareGl = isSoftwareGl;

    this.terrainMat = new THREE.MeshStandardMaterial({
      map: textures.terrainDetail,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: textures.terrainRoughness,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    if (worldUniforms) {
      enhanceTerrainMaterial(this.terrainMat, worldUniforms);
    }

    // Shared instanced prop geometries (zero duplication per chunk)
    this.trunkGeo = new THREE.CylinderGeometry(0.08, 0.32, 4.4, 7);
    this.trunkGeo.translate(0, 2.2, 0);
    this.trunkMat = new THREE.MeshStandardMaterial({
      map: textures.barkDetail,
      normalMap: textures.woodNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.95,
    });

    // Multi-tiered natural Alborz conifer silhouette merged into one draw-call-friendly BufferGeometry
    const tier1 = new THREE.ConeGeometry(2.35, 3.0, 9);
    tier1.translate(0, 2.9, 0);
    const tier2 = new THREE.ConeGeometry(1.85, 2.7, 9);
    tier2.rotateY(0.42);
    tier2.translate(0, 4.35, 0);
    const tier3 = new THREE.ConeGeometry(1.25, 2.35, 8);
    tier3.rotateY(0.85);
    tier3.translate(0, 5.75, 0);
    const mergedBough = mergeGeometries([tier1, tier2, tier3]);
    tier1.dispose();
    tier2.dispose();
    tier3.dispose();
    if (mergedBough) {
      const pAttr = mergedBough.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pAttr.count; i++) {
        const vx = pAttr.getX(i);
        const vy = pAttr.getY(i);
        const vz = pAttr.getZ(i);
        const w = 1 + 0.14 * Math.sin(vx * 3.1 + vy * 2.2 + vz * 2.7);
        pAttr.setXYZ(i, vx * w, vy, vz * w);
      }
      mergedBough.computeVertexNormals();
      this.boughGeo = mergedBough;
    } else {
      this.boughGeo = new THREE.ConeGeometry(2.1, 5.2, 8);
      this.boughGeo.translate(0, 4.3, 0);
    }

    this.foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    });

    // Multi-lobe clustered desert/mountain shrub
    const s1 = new THREE.IcosahedronGeometry(0.62, 0);
    s1.scale(1.25, 0.58, 1.15);
    const s2 = new THREE.IcosahedronGeometry(0.44, 0);
    s2.translate(0.48, -0.06, 0.25);
    const s3 = new THREE.IcosahedronGeometry(0.4, 0);
    s3.translate(-0.42, -0.08, -0.28);
    const mergedShrub = mergeGeometries([s1, s2, s3]);
    s1.dispose();
    s2.dispose();
    s3.dispose();
    this.shrubGeo = mergedShrub ?? new THREE.IcosahedronGeometry(0.75, 0);
    this.shrubMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      flatShading: true,
    });

    this.boulderGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const bPos = this.boulderGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      const vx = bPos.getX(i);
      const vy = bPos.getY(i);
      const vz = bPos.getZ(i);
      const j = 0.72 + 0.38 * Math.cos(vx * 3.1 + vy * 2.4 + vz * 2.1);
      bPos.setXYZ(i, vx * j, vy * j * 0.68, vz * j);
    }
    this.boulderGeo.computeVertexNormals();
    this.boulderMat = new THREE.MeshStandardMaterial({
      map: textures.rockDetail,
      normalMap: textures.rockNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: textures.rockRoughness,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
    });
  }

  /** Call every few frames or on player teleport to stream chunks around (px, pz) */
  update(px: number, pz: number, force = false): void {
    const pcx = Math.floor((px + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((pz + WORLD_HALF_SIZE) / CHUNK_SIZE);

    if (!force && pcx === this.lastPlayerCx && pcz === this.lastPlayerCz) return;

    const maxCoord = Math.floor((WORLD_HALF_SIZE * 2) / CHUNK_SIZE) - 1;
    const needed = new Set<string>();
    const pendingCoords: Array<{ cx: number; cz: number; lod: 'near' | 'far'; dist: number }> = [];

    for (let dz = -FAR_RADIUS_CHUNKS; dz <= FAR_RADIUS_CHUNKS; dz++) {
      for (let dx = -FAR_RADIUS_CHUNKS; dx <= FAR_RADIUS_CHUNKS; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        if (cx < 0 || cz < 0 || cx > maxCoord || cz > maxCoord) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dz));
        const lod: 'near' | 'far' = dist <= NEAR_RADIUS_CHUNKS ? 'near' : 'far';
        const key = `${cx}_${cz}`;
        needed.add(key);

        const existing = this.chunks.get(key);
        if (existing && existing.lod === lod) continue;
        pendingCoords.push({ cx, cz, lod, dist });
      }
    }

    // Build closest chunks first, 1 chunk per frame during normal movement to avoid border stutters
    pendingCoords.sort((a, b) => a.dist - b.dist);
    const maxPerFrame = force ? pendingCoords.length : 1;
    const count = Math.min(maxPerFrame, pendingCoords.length);
    for (let i = 0; i < count; i++) {
      const item = pendingCoords[i];
      const key = `${item.cx}_${item.cz}`;
      const existing = this.chunks.get(key);
      if (existing) this.disposeChunk(existing);
      const chunk = this.buildChunk(item.cx, item.cz, item.lod);
      this.chunks.set(key, chunk);
      this.scene.add(chunk.group);
    }

    if (force || count >= pendingCoords.length) {
      this.lastPlayerCx = pcx;
      this.lastPlayerCz = pcz;
    }

    // Unload distant chunks beyond horizon
    for (const [key, ch] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.disposeChunk(ch);
        this.chunks.delete(key);
      }
    }
  }

  private buildChunk(cx: number, cz: number, lod: 'near' | 'far'): StreamedChunk {
    const key = `${cx}_${cz}`;
    const group = new THREE.Group();
    const disposables: THREE.BufferGeometry[] = [];

    const worldX0 = -WORLD_HALF_SIZE + cx * CHUNK_SIZE;
    const worldZ0 = -WORLD_HALF_SIZE + cz * CHUNK_SIZE;
    const centerX = worldX0 + CHUNK_SIZE * 0.5;
    const centerZ = worldZ0 + CHUNK_SIZE * 0.5;

    const segs = lod === 'near' ? 18 : 8;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const tmpC = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = centerX + lx;
      const wz = centerZ + lz;
      const wy = terrainHeightAt(wx, wz);
      pos.setY(i, wy);
      terrainColorAt(wx, wy, wz, tmpC);
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
      uv.setXY(i, wx / 14, wz / 14);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    disposables.push(geo);

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(centerX, 0, centerZ);
    mesh.receiveShadow = lod === 'near' && !this.isSoftwareGl;
    mesh.castShadow = false;
    group.add(mesh);

    // Populate instanced biome vegetation & fractured boulders on near chunks
    const boulders: ChunkBoulder[] = [];
    const trees: ChunkTree[] = [];
    const shrubs: ChunkShrub[] = [];
    let refs: {
      rockInst: THREE.InstancedMesh | null;
      trunkInst: THREE.InstancedMesh | null;
      boughInst: THREE.InstancedMesh | null;
      shrubInst: THREE.InstancedMesh | null;
    } = { rockInst: null, trunkInst: null, boughInst: null, shrubInst: null };
    if (lod === 'near') {
      refs = this.populateChunkProps(group, cx, cz, worldX0, worldZ0, boulders, trees, shrubs);
    }

    return { key, cx, cz, lod, group, disposables, boulders, trees, shrubs, ...refs };
  }

  private populateChunkProps(
    group: THREE.Group,
    cx: number,
    cz: number,
    x0: number,
    z0: number,
    outBoulders: ChunkBoulder[],
    outTrees: ChunkTree[],
    outShrubs: ChunkShrub[]
  ): {
    rockInst: THREE.InstancedMesh | null;
    trunkInst: THREE.InstancedMesh | null;
    boughInst: THREE.InstancedMesh | null;
    shrubInst: THREE.InstancedMesh | null;
  } {
    const rand = seededRand((cx + 17) * 73856093 ^ (cz + 31) * 19349663);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const nrm = new THREE.Vector3();

    const trees: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
    const shrubs: Array<{ x: number; y: number; z: number; s: number; desert: boolean }> = [];
    const rocks: Array<{ x: number; y: number; z: number; s: number }> = [];

    const maxAttempts = 34;
    for (let i = 0; i < maxAttempts; i++) {
      const wx = x0 + rand() * CHUNK_SIZE;
      const wz = z0 + rand() * CHUNK_SIZE;
      const wy = terrainHeightAt(wx, wz);

      // Avoid water, roads, base camp, settlements, airport runway, helipad, faction camps, and active mine pads
      if (wy < WATER_LEVEL + 0.5) continue;
      if (distanceToRiver(wx, wz) < 11) continue;
      if (lakeDistanceFactor(wx, wz) < 1.06) continue;
      if (roadFactor(wx, wz) > 0.28) continue;
      if (Math.hypot(wx, wz - 21) < 38) continue;
      if (Math.hypot(wx + 26, wz - 36) < 15) continue;
      if (Math.abs(wx - 165) < 42 && Math.abs(wz + 95) < 92) continue;
      if (Math.hypot(wx + 195, wz - 82) < 30) continue;
      if (Math.hypot(wx + 380, wz + 260) < 48) continue;
      if (Math.hypot(wx - 65, wz + 45) < 19) continue;
      if (Math.hypot(wx - 342, wz + 268) < 32) continue;
      if (Math.hypot(wx + 472, wz - 192) < 28) continue;
      if (Math.hypot(wx - 478, wz - 274) < 32) continue;
      if (Math.hypot(wx + 345, wz - 365) < 32) continue;
      if (Math.hypot(wx - 185, wz - 75) < 26) continue;
      if (Math.hypot(wx + 125, wz - 215) < 26) continue;
      if (Math.hypot(wx + 265, wz - 225) < 26) continue;
      if (Math.hypot(wx - 390, wz + 35) < 26) continue;
      if (Math.hypot(wx - 335, wz - 465) < 26) continue;
      if (Math.hypot(wx + 135, wz + 245) < 26) continue;
      if (Math.hypot(wx + 620, wz + 45) < 26) continue;
      if (Math.hypot(wx + 535, wz + 265) < 26) continue;
      if (OUTCROPS.some((o) => Math.hypot(o.x - wx, o.z - wz) < o.radius + 3.8)) continue;

      const isDesert = wx > 230 && wz > -120 && wz < 460;
      const isForest = wz > 120 && Math.abs(wx) < 185;
      terrainNormalAt(wx, wz, nrm);

      const roll = rand();
      if (!isDesert && wy < 36 && nrm.y > 0.8 && (isForest ? roll < 0.62 : roll < 0.26)) {
        trees.push({ x: wx, y: wy, z: wz, s: 0.72 + rand() * 0.95, r: rand() * Math.PI * 2 });
      } else if (roll < 0.68 && wy < 34) {
        shrubs.push({ x: wx, y: wy, z: wz, s: 0.55 + rand() * 1.15, desert: isDesert });
      } else {
        rocks.push({ x: wx, y: wy, z: wz, s: 0.48 + rand() * 2.1 });
      }
    }

    let trunkInst: THREE.InstancedMesh | null = null;
    let boughInst: THREE.InstancedMesh | null = null;
    let shrubInst: THREE.InstancedMesh | null = null;
    let rockInst: THREE.InstancedMesh | null = null;

    if (trees.length > 0) {
      trunkInst = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, trees.length);
      boughInst = new THREE.InstancedMesh(this.boughGeo, this.foliageMat, trees.length);
      trees.forEach((t, idx) => {
        dummy.position.set(t.x, t.y - 0.15, t.z);
        dummy.rotation.set(0, t.r, 0);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        trunkInst!.setMatrixAt(idx, dummy.matrix);
        boughInst!.setMatrixAt(idx, dummy.matrix);
        tint.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.25 + rand() * 0.12, 0.2 + rand() * 0.1);
        boughInst!.setColorAt(idx, tint);
        outTrees.push({
          x: t.x,
          y: t.y + 1.8 * t.s,
          z: t.z,
          r: 0.45 + t.s * 0.32,
          idx,
          destroyed: false,
        });
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      boughInst.instanceMatrix.needsUpdate = true;
      if (boughInst.instanceColor) boughInst.instanceColor.needsUpdate = true;
      trunkInst.castShadow = false;
      boughInst.castShadow = false;
      boughInst.receiveShadow = false;
      trunkInst.computeBoundingSphere();
      boughInst.computeBoundingSphere();
      group.add(trunkInst, boughInst);
    }

    if (shrubs.length > 0) {
      shrubInst = new THREE.InstancedMesh(this.shrubGeo, this.shrubMat, shrubs.length);
      shrubs.forEach((s, idx) => {
        dummy.position.set(s.x, s.y + 0.06, s.z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.setScalar(s.s);
        dummy.updateMatrix();
        shrubInst!.setMatrixAt(idx, dummy.matrix);
        if (s.desert) tint.setHSL(0.11 + rand() * 0.04, 0.28, 0.36 + rand() * 0.1);
        else tint.setHSL(0.22 + (rand() - 0.5) * 0.08, 0.24, 0.28 + rand() * 0.1);
        shrubInst!.setColorAt(idx, tint);
        outShrubs.push({ x: s.x, y: s.y + 0.3 * s.s, z: s.z, idx, destroyed: false });
      });
      shrubInst.instanceMatrix.needsUpdate = true;
      if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
      shrubInst.receiveShadow = false;
      shrubInst.computeBoundingSphere();
      group.add(shrubInst);
    }

    if (rocks.length > 0) {
      rockInst = new THREE.InstancedMesh(this.boulderGeo, this.boulderMat, rocks.length);
      rocks.forEach((r, idx) => {
        const sx = r.s * (0.8 + rand() * 0.5);
        const sy = r.s * (0.55 + rand() * 0.4);
        const sz = r.s * (0.8 + rand() * 0.5);
        dummy.position.set(r.x, r.y + 0.05, r.z);
        dummy.rotation.set(rand() * 0.7, rand() * Math.PI * 2, rand() * 0.7);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        rockInst!.setMatrixAt(idx, dummy.matrix);
        const shade = 0.45 + rand() * 0.32;
        tint.setRGB(shade * 1.05, shade * 0.98, shade * 0.9);
        rockInst!.setColorAt(idx, tint);
        outBoulders.push({
          x: r.x,
          y: r.y + 0.05 + sy * 0.35,
          z: r.z,
          r: Math.max(sx, sz) * 0.92,
          idx,
          destroyed: false,
        });
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.castShadow = false;
      rockInst.receiveShadow = false;
      rockInst.computeBoundingSphere();
      group.add(rockInst);
    }

    return { rockInst, trunkInst, boughInst, shrubInst };
  }

  /** Fast check if the player's hammer swing actually hits a real visible 3D boulder */
  findBoulderInFront(
    camX: number,
    camY: number,
    camZ: number,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    maxDist = 4.6
  ): ChunkBoulder | null {
    const pcx = Math.floor((camX + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((camZ + WORLD_HALF_SIZE) / CHUNK_SIZE);
    let best: ChunkBoulder | null = null;
    let bestProj = Infinity;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.chunks.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch || ch.boulders.length === 0) continue;
        for (let i = 0; i < ch.boulders.length; i++) {
          const b = ch.boulders[i];
          if (b.destroyed) continue;
          const vx = b.x - camX;
          const vy = b.y - camY;
          const vz = b.z - camZ;
          const proj = vx * fwdX + vy * fwdY + vz * fwdZ;
          const reach = maxDist + b.r;
          if (proj < 0.25 || proj > reach || proj >= bestProj) continue;
          const px = vx - fwdX * proj;
          const py = vy - fwdY * proj;
          const pz = vz - fwdZ * proj;
          const hitR = b.r + 0.65;
          if (px * px + py * py + pz * pz <= hitR * hitR) {
            bestProj = proj;
            best = b;
          }
        }
      }
    }
    return best;
  }

  /** Ray-test against live boulders and tree trunks so RPG rockets explode directly on impact */
  findSolidHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): THREE.Vector3 | null {
    const pcx = Math.floor((origin.x + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((origin.z + WORLD_HALF_SIZE) / CHUNK_SIZE);
    let bestProj = maxDist;
    let hitPoint: THREE.Vector3 | null = null;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.chunks.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch) continue;
        for (let i = 0; i < ch.boulders.length; i++) {
          const b = ch.boulders[i];
          if (b.destroyed) continue;
          const vx = b.x - origin.x;
          const vy = b.y - origin.y;
          const vz = b.z - origin.z;
          const proj = vx * dir.x + vy * dir.y + vz * dir.z;
          if (proj < 0 || proj > bestProj + b.r) continue;
          const px = vx - dir.x * proj;
          const py = vy - dir.y * proj;
          const pz = vz - dir.z * proj;
          const hr = b.r + 0.45;
          if (px * px + py * py + pz * pz <= hr * hr) {
            bestProj = proj;
            hitPoint = origin.clone().addScaledVector(dir, Math.max(0, proj - b.r * 0.4));
          }
        }
        for (let i = 0; i < ch.trees.length; i++) {
          const t = ch.trees[i];
          if (t.destroyed) continue;
          const vx = t.x - origin.x;
          const vy = t.y - origin.y;
          const vz = t.z - origin.z;
          const proj = vx * dir.x + vy * dir.y + vz * dir.z;
          if (proj < 0 || proj > bestProj + 1.5) continue;
          const px = vx - dir.x * proj;
          const pz = vz - dir.z * proj;
          const py = Math.abs(vy - dir.y * proj);
          if (px * px + pz * pz <= (t.r + 0.65) * (t.r + 0.65) && py < 3.6) {
            bestProj = proj;
            hitPoint = origin.clone().addScaledVector(dir, Math.max(0, proj));
          }
        }
      }
    }
    return hitPoint;
  }

  /** Instantly destroys boulders, trees, and shrubs inside an explosion blast sphere */
  destroyInBlast(
    cx: number,
    cy: number,
    cz: number,
    radiusM: number
  ): { count: number; debris: Array<{ x: number; y: number; z: number }> } {
    const pcx = Math.floor((cx + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((cz + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const rSq = radiusM * radiusM;
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const debris: Array<{ x: number; y: number; z: number }> = [];
    let count = 0;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.chunks.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch) continue;
        let rocksDirty = false;
        let treesDirty = false;
        let shrubsDirty = false;

        if (ch.rockInst) {
          for (let i = 0; i < ch.boulders.length; i++) {
            const b = ch.boulders[i];
            if (b.destroyed) continue;
            const ddx = b.x - cx;
            const ddy = b.y - cy;
            const ddz = b.z - cz;
            if (ddx * ddx + ddy * ddy + ddz * ddz <= rSq + b.r * b.r) {
              b.destroyed = true;
              ch.rockInst.setMatrixAt(b.idx, zeroMat);
              rocksDirty = true;
              count++;
              debris.push({ x: b.x, y: b.y, z: b.z });
            }
          }
          if (rocksDirty) ch.rockInst.instanceMatrix.needsUpdate = true;
        }

        if (ch.trunkInst && ch.boughInst) {
          for (let i = 0; i < ch.trees.length; i++) {
            const t = ch.trees[i];
            if (t.destroyed) continue;
            const ddx = t.x - cx;
            const ddz = t.z - cz;
            if (ddx * ddx + ddz * ddz <= rSq) {
              t.destroyed = true;
              ch.trunkInst.setMatrixAt(t.idx, zeroMat);
              ch.boughInst.setMatrixAt(t.idx, zeroMat);
              treesDirty = true;
              count++;
              debris.push({ x: t.x, y: t.y, z: t.z });
            }
          }
          if (treesDirty) {
            ch.trunkInst.instanceMatrix.needsUpdate = true;
            ch.boughInst.instanceMatrix.needsUpdate = true;
          }
        }

        if (ch.shrubInst) {
          for (let i = 0; i < ch.shrubs.length; i++) {
            const s = ch.shrubs[i];
            if (s.destroyed) continue;
            const ddx = s.x - cx;
            const ddz = s.z - cz;
            if (ddx * ddx + ddz * ddz <= rSq) {
              s.destroyed = true;
              ch.shrubInst.setMatrixAt(s.idx, zeroMat);
              shrubsDirty = true;
              count++;
            }
          }
          if (shrubsDirty) ch.shrubInst.instanceMatrix.needsUpdate = true;
        }
      }
    }
    return { count, debris };
  }

  /** Solid collision resolution against standing boulders and tree trunks for vehicles */
  resolveVehicleCollision(x: number, z: number, radius: number): { hit: boolean; x: number; z: number } {
    const pcx = Math.floor((x + WORLD_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((z + WORLD_HALF_SIZE) / CHUNK_SIZE);
    let nx = x;
    let nz = z;
    let hit = false;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.chunks.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch) continue;
        for (let i = 0; i < ch.boulders.length; i++) {
          const b = ch.boulders[i];
          if (b.destroyed || b.r < 0.7) continue;
          const ox = nx - b.x;
          const oz = nz - b.z;
          const minD = radius + b.r * 0.78;
          const d = Math.hypot(ox, oz);
          if (d < minD && d > 0.001) {
            const push = (minD - d) / d;
            nx += ox * push;
            nz += oz * push;
            hit = true;
          }
        }
        for (let i = 0; i < ch.trees.length; i++) {
          const t = ch.trees[i];
          if (t.destroyed) continue;
          const ox = nx - t.x;
          const oz = nz - t.z;
          const minD = radius + t.r;
          const d = Math.hypot(ox, oz);
          if (d < minD && d > 0.001) {
            const push = (minD - d) / d;
            nx += ox * push;
            nz += oz * push;
            hit = true;
          }
        }
      }
    }
    return { hit, x: nx, z: nz };
  }

  private disposeChunk(chunk: StreamedChunk): void {
    this.scene.remove(chunk.group);
    for (const g of chunk.disposables) g.dispose();
  }

  dispose(): void {
    for (const ch of this.chunks.values()) this.disposeChunk(ch);
    this.chunks.clear();
    this.terrainMat.dispose();
    this.trunkGeo.dispose();
    this.trunkMat.dispose();
    this.boughGeo.dispose();
    this.foliageMat.dispose();
    this.shrubGeo.dispose();
    this.shrubMat.dispose();
    this.boulderGeo.dispose();
    this.boulderMat.dispose();
  }

  getActiveChunkCount(): number {
    return this.chunks.size;
  }
}
