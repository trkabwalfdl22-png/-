import * as THREE from 'three';
import type { OutcropDefinition } from '../types/game';
import { drawPureEmblem, loadPureEmblemCanvas } from './logoUtils';
import { terrainHeightAt } from './terrain';
import type { ProceduralTextures } from './textures';

export interface AnimatedFlag {
  group: THREE.Group;
  clothMesh: THREE.Mesh;
  basePositions: Float32Array;
  phase: number;
}

/** Atmospheric sky dome with Rayleigh/Mie horizon scattering, sun corona, and layered sunlit FBM cumulus & cirrus clouds */
export function createSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uTime: { value: number };
    uCloudCover: { value: number };
  };
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#285e96') },
    uHorizonColor: { value: new THREE.Color('#bed3e2') },
    uGroundColor: { value: new THREE.Color('#8c7f6b') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.45).normalize() },
    uSunColor: { value: new THREE.Color('#fff2d2') },
    uTime: { value: 0 },
    uCloudCover: { value: 0.35 },
  };

  const geo = new THREE.SphereGeometry(520, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uCloudCover;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          s += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float h = dir.y;
        float absH = max(0.0, h);

        // Rayleigh atmospheric zenith-to-horizon gradient
        vec3 sky = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(uHorizonColor, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.55));

        // Mie forward scattering halo around sun + crisp solar disc
        float sunDot = max(dot(dir, sunDir), 0.0);
        float mieWide = pow(sunDot, 5.0) * 0.16;
        float mieCore = pow(sunDot, 36.0) * 0.36;
        float sunDisc = smoothstep(0.9978, 0.99945, sunDot) * 2.2;
        sky += uSunColor * (mieWide + mieCore + sunDisc);

        // Warm horizon atmospheric glow when sun is low
        float lowSun = clamp(1.0 - sunDir.y * 1.6, 0.0, 1.0);
        float horizonBand = exp(-absH * 7.5);
        sky += uSunColor * pow(sunDot, 2.5) * horizonBand * lowSun * 0.32;

        // Multi-layered sunlit cumulus & high cirrus clouds
        if (h > 0.018) {
          float invH = 1.0 / (h + 0.14);
          vec2 cuv1 = dir.xz * invH * 1.15 + vec2(uTime * 0.006, uTime * 0.0025);
          vec2 cuv2 = dir.xz * invH * 2.35 + vec2(uTime * 0.01, -uTime * 0.004);

          float baseNoise = fbm(cuv1 * 1.45);
          float detailNoise = fbm(cuv2 * 1.8);
          float threshold = mix(0.62, 0.32, clamp(uCloudCover, 0.0, 1.0));
          float cumulus = smoothstep(threshold, threshold + 0.24, baseNoise * 0.72 + detailNoise * 0.28);

          // Self-shadow offset sample toward sun direction for 3D cloud volume lighting
          vec2 sunOffset = sunDir.xz * 0.08;
          float shadowSample = fbm((cuv1 + sunOffset) * 1.45);
          float selfLight = clamp(1.0 - (shadowSample - baseNoise) * 2.6, 0.35, 1.25);

          vec3 cloudShadow = mix(uHorizonColor * 0.72, uTopColor * 0.85, 0.35);
          vec3 cloudLit = mix(vec3(0.99, 0.98, 0.96), uSunColor * 1.12, pow(sunDot, 3.0) * 0.55 + 0.18);
          vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(selfLight * 0.82, 0.0, 1.0));

          float horizonFade = smoothstep(0.018, 0.16, h);
          float cirrus = smoothstep(0.58, 0.86, detailNoise) * 0.22 * (1.0 - cumulus * 0.5);
          float alpha = clamp(cumulus * 0.78 + cirrus, 0.0, 0.92) * horizonFade;

          sky = mix(sky, cloudCol, alpha);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'sky_dome';
  return { mesh, uniforms };
}

/** Realistic physical 3D IKIU university flagpole & animated wind-swept cloth flag */
export function createIKIUFlag(
  textures: ProceduralTextures,
  scale = 1,
  phase = 0
): AnimatedFlag {
  const group = new THREE.Group();

  // Octagonal concrete plinth base
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x86847d,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.94,
    metalness: 0.04,
  });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.58, 0.4, 8), plinthMat);
  plinth.position.y = 0.2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xa2acb4, roughness: 0.32, metalness: 0.88 });
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 12), steelMat);
  flange.position.y = 0.44;
  group.add(flange);

  const poleH = 8.4;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.115, poleH, 14), steelMat);
  pole.position.y = 0.4 + poleH / 2;
  pole.castShadow = true;
  group.add(pole);

  // Halyard rope parallel to pole
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, poleH - 0.6, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.9 })
  );
  rope.position.set(0.11, 0.4 + (poleH - 0.6) / 2, 0);
  group.add(rope);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xcfa048, roughness: 0.22, metalness: 0.94 });
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), brassMat);
  finial.position.y = 0.4 + poleH + 0.12;
  group.add(finial);

  const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.1), steelMat);
  cleat.position.set(0.12, 1.55, 0);
  group.add(cleat);

  // High-subdivision double-sided woven cloth flag (2.95 x 1.92 m)
  const fw = 2.95;
  const fh = 1.92;
  const clothGeo = new THREE.PlaneGeometry(fw, fh, 26, 14);
  clothGeo.translate(fw / 2 + 0.065, 0, 0);

  const clothMat = new THREE.MeshStandardMaterial({
    map: textures.flagTexture,
    normalMap: textures.flagNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });

  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.position.y = 0.4 + poleH - fh / 2 - 0.16;
  clothMesh.castShadow = true;
  clothMesh.receiveShadow = true;
  group.add(clothMesh);

  const ringGeo = new THREE.TorusGeometry(0.09, 0.014, 8, 12);
  ringGeo.rotateX(Math.PI / 2);
  const topRing = new THREE.Mesh(ringGeo, brassMat);
  topRing.position.y = clothMesh.position.y + fh / 2 - 0.06;
  const midRing = new THREE.Mesh(ringGeo, brassMat);
  midRing.position.y = clothMesh.position.y;
  const botRing = new THREE.Mesh(ringGeo, brassMat);
  botRing.position.y = clothMesh.position.y - fh / 2 + 0.06;
  group.add(topRing, midRing, botRing);

  const basePositions = new Float32Array((clothGeo.attributes.position as THREE.BufferAttribute).array);
  group.scale.setScalar(scale);
  return { group, clothMesh, basePositions, phase };
}

export function animateFlagCloth(flag: AnimatedFlag, time: number, windStrength = 1): void {
  const pos = flag.clothMesh.geometry.attributes.position as THREE.BufferAttribute;
  const base = flag.basePositions;
  const t = time * (2.5 + windStrength * 0.5) + flag.phase;

  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const u = Math.max(0, Math.min(1, (bx - 0.065) / 2.95));
    const wave1 = Math.sin(u * 4.8 - t) * 0.2 * u;
    const wave2 = Math.sin(u * 9.8 - t * 1.85 + by * 1.6) * 0.065 * u * u;
    const droop = -u * u * 0.07;
    pos.setZ(i, (wave1 + wave2) * windStrength);
    pos.setY(i, by + droop);
  }
  pos.needsUpdate = true;
}

let cachedMountainBannerTex: THREE.CanvasTexture | null = null;

function getMountainBannerTexture(): THREE.CanvasTexture {
  if (cachedMountainBannerTex) return cachedMountainBannerTex;
  const W = 1536;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const loaded: { assoc: HTMLCanvasElement | null; univ: HTMLCanvasElement | null } = {
    assoc: null,
    univ: null,
  };

  const render = () => {
    // Natural warm matte ivory fabric background (zero glare, zero text!)
    ctx.fillStyle = '#ece7da';
    ctx.fillRect(0, 0, W, H);

    // Subtle crisp navy & gold perimeter frame
    ctx.strokeStyle = '#14222d';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, W - 22, H - 22);
    ctx.strokeStyle = '#b98234';
    ctx.lineWidth = 8;
    ctx.strokeRect(32, 32, W - 64, H - 64);

    // Giant full pure geometric emblems side-by-side filling ~85% of the banner height
    const emblemSize = 690;
    const cy = H / 2;
    if (loaded.assoc && loaded.univ) {
      drawPureEmblem(ctx, loaded.assoc, W * 0.275, cy, emblemSize);
      drawPureEmblem(ctx, loaded.univ, W * 0.725, cy, emblemSize);
      // Clean thin vertical gold divider between the two emblems
      ctx.fillStyle = '#b98234';
      ctx.fillRect(W / 2 - 4, 115, 8, H - 230);
    } else if (loaded.assoc) {
      drawPureEmblem(ctx, loaded.assoc, W / 2, cy, 760);
    } else if (loaded.univ) {
      drawPureEmblem(ctx, loaded.univ, W / 2, cy, 760);
    }

    // Subtle woven fabric horizontal grain
    ctx.fillStyle = 'rgba(20,34,45,0.025)';
    for (let y = 40; y < H - 40; y += 8) {
      ctx.fillRect(40, y, W - 80, 2);
    }
    tex.needsUpdate = true;
  };

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  render();

  void loadPureEmblemCanvas('assoc', 512, '#ece7da').then((c) => {
    loaded.assoc = c;
    render();
  });
  void loadPureEmblemCanvas('univ', 512, '#ece7da').then((c) => {
    loaded.univ = c;
    render();
  });

  cachedMountainBannerTex = tex;
  return tex;
}

/**
 * Giant pole-less ceremonial banner draped directly over a mountainside slope,
 * clearly readable both from the main base camp and from high overhead in the sky.
 */
export function createMountainBanner(
  textures: ProceduralTextures,
  centerX: number,
  centerZ: number,
  width: number,
  height: number,
  faceTargetX: number,
  faceTargetZ: number,
  drapeOffsetY = 0.95
): THREE.Group {
  const group = new THREE.Group();
  const yaw = Math.atan2(faceTargetX - centerX, faceTargetZ - centerZ);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const segX = 32;
  const segZ = 22;
  const geo = new THREE.PlaneGeometry(width, height, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    // Rotate local (lx, lz) around Y by yaw (matches Three.js right-handed rotation)
    const wx = centerX + lx * cosY + lz * sinY;
    const wz = centerZ - lx * sinY + lz * cosY;

    // Gentle edge taper down toward the rock so the giant banner hugs the slope cleanly
    const ex = Math.abs(lx) / (width * 0.5);
    const ez = Math.abs(lz) / (height * 0.5);
    const edgeDist = Math.max(0, 1 - Math.max(ex, ez));
    const lift = 0.25 + Math.min(1, edgeDist * 6) * drapeOffsetY;

    const wy = terrainHeightAt(wx, wz) + lift;
    pos.setXYZ(i, wx, wy, wz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const bannerTex = getMountainBannerTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    normalMap: textures.flagNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const bannerMesh = new THREE.Mesh(geo, mat);
  bannerMesh.receiveShadow = true;
  group.add(bannerMesh);

  // Subtle low ground-level stone anchor blocks at the 4 corners (NO flagpole!)
  const anchorMat = new THREE.MeshStandardMaterial({ color: 0x1e2c36, roughness: 0.85, metalness: 0.25 });
  const anchorGeo = new THREE.BoxGeometry(1.5, 0.55, 1.5);
  for (const [cx, cz] of [
    [-width * 0.5, -height * 0.5],
    [width * 0.5, -height * 0.5],
    [-width * 0.5, height * 0.5],
    [width * 0.5, height * 0.5],
  ]) {
    const ax = centerX + cx * cosY + cz * sinY;
    const az = centerZ - cx * sinY + cz * cosY;
    const ay = terrainHeightAt(ax, az) + 0.15;
    const anchor = new THREE.Mesh(anchorGeo, anchorMat);
    anchor.position.set(ax, ay, az);
    anchor.rotation.y = yaw;
    group.add(anchor);
  }

  return group;
}

/** Composite Geological Field Laboratory shipping-container module with PBR normal maps */
export function createLabContainer(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x6c6b66,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.94,
  });
  for (const sx of [-2.9, 0, 2.9]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 4.15), padMat);
    pad.position.set(sx, 0.2, 0);
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    color: 0xeeebe3,
    roughness: 0.54,
    metalness: 0.34,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.95, 3.6), bodyMat);
  body.position.y = 0.4 + 1.475;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a252f, roughness: 0.4, metalness: 0.72 });
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(7.44, 0.2, 3.84), trimMat);
  roofCap.position.y = 0.4 + 2.95 + 0.1;
  roofCap.castShadow = true;
  group.add(roofCap);

  const cornerGeo = new THREE.BoxGeometry(0.2, 3.1, 0.2);
  for (const cx of [-3.58, 3.58]) {
    for (const cz of [-1.78, 1.78]) {
      const c = new THREE.Mesh(cornerGeo, trimMat);
      c.position.set(cx, 0.4 + 1.5, cz);
      group.add(c);
    }
  }

  const signMat = new THREE.MeshStandardMaterial({
    map: textures.signTexture,
    roughness: 0.42,
    metalness: 0.15,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.28, 0.09), signMat);
  sign.position.set(0, 4.02, 1.89);
  sign.castShadow = true;
  group.add(sign);

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: 0.45, metalness: 0.58 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.25, 0.12), doorMat);
  door.position.set(-1.9, 0.4 + 1.125, 1.81);
  group.add(door);

  const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.2, 0.65), trimMat);
  step1.position.set(-1.9, 0.1, 2.22);
  step1.receiveShadow = true;
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.2, 0.44), trimMat);
  step2.position.set(-1.9, 0.3, 2.04);
  group.add(step1, step2);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9cd0de,
    emissive: 0x3b6c7a,
    emissiveIntensity: 0.4,
    roughness: 0.1,
    metalness: 0.48,
  });
  for (const wx of [0.55, 2.15]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.08, 0.1), trimMat);
    frame.position.set(wx, 0.4 + 1.65, 1.8);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), glassMat);
    pane.position.set(wx, 0.4 + 1.65, 1.81);
    group.add(frame, pane);
  }

  const hvac = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.56, 0.88),
    new THREE.MeshStandardMaterial({ color: 0xb2b8bc, roughness: 0.52, metalness: 0.42 })
  );
  hvac.position.set(2.1, 3.88, -0.3);
  hvac.castShadow = true;
  group.add(hvac);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.8, 8), trimMat);
  mast.position.set(-3.1, 4.85, -1.2);
  group.add(mast);

  const lampBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xffdf9a, emissive: 0xffb84d, emissiveIntensity: 1.15 })
  );
  lampBar.position.set(-1.9, 2.86, 1.98);
  group.add(lampBar);

  return group;
}

/** Composite Expedition HQ or Sleeping Canvas Tent with woven normal map */
export function createExpeditionTent(textures: ProceduralTextures, isHQ = false): THREE.Group {
  const group = new THREE.Group();
  const w = isHQ ? 5.8 : 3.8;
  const d = isHQ ? 4.4 : 3.1;
  const wallH = isHQ ? 1.8 : 1.15;
  const peakH = isHQ ? 3.25 : 2.2;

  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x363b3e, roughness: 0.92, metalness: 0.04 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.16, d + 0.45), tarpMat);
  floor.position.y = 0.08;
  floor.receiveShadow = true;
  group.add(floor);

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0.16);
  shape.lineTo(-w / 2, wallH);
  shape.lineTo(0, peakH);
  shape.lineTo(w / 2, wallH);
  shape.lineTo(w / 2, 0.16);
  shape.closePath();

  const tentGeo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  tentGeo.translate(0, 0, -d / 2);

  const canvasMat = new THREE.MeshStandardMaterial({
    map: textures.canvasTent,
    normalMap: textures.tentNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: isHQ ? 0xd8c6a6 : 0xc06632,
    roughness: 0.92,
    metalness: 0.0,
  });
  const tentBody = new THREE.Mesh(tentGeo, canvasMat);
  tentBody.castShadow = true;
  tentBody.receiveShadow = true;
  group.add(tentBody);

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.96 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(isHQ ? 1.45 : 0.95, wallH * 0.9, 0.08), doorMat);
  door.position.set(0, 0.16 + wallH * 0.45, d / 2 + 0.03);
  group.add(door);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x677078, roughness: 0.38, metalness: 0.8 });
  for (const px of [-w / 2 - 0.12, w / 2 + 0.12]) {
    for (const pz of [-d / 2 + 0.25, d / 2 - 0.25]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), poleMat);
      stake.position.set(px * 1.16, 0.24, pz);
      stake.rotation.z = px > 0 ? -0.3 : 0.3;
      group.add(stake);
    }
  }

  if (isHQ) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.06, 0.26, d + 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1a2630, roughness: 0.85 })
    );
    stripe.position.y = wallH - 0.25;
    group.add(stripe);

    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa630, emissiveIntensity: 1.4 })
    );
    lantern.position.set(0.95, wallH + 0.12, d / 2 + 0.2);
    group.add(lantern);
  }

  return group;
}

/** Composite 4x4 Geological Expedition Truck with authentic door branding */
export function createExpeditionTruck(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const bodyWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf1eee7,
    roughness: 0.32,
    metalness: 0.15,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1f262c, roughness: 0.52, metalness: 0.48 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.94, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xaab1b6, roughness: 0.3, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223440, roughness: 0.08, metalness: 0.72 });
  const doorDecalMat = new THREE.MeshStandardMaterial({
    map: textures.truckDoorTexture,
    roughness: 0.36,
    metalness: 0.1,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 4.7), darkTrim);
  chassis.position.y = 0.66;
  chassis.castShadow = true;
  group.add(chassis);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.68, 1.55), bodyWhite);
  hood.position.set(0, 1.12, 1.48);
  hood.castShadow = true;
  group.add(hood);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.06, 1.38, 1.8), bodyWhite);
  cab.position.set(0, 1.46, 0.0);
  cab.castShadow = true;
  cab.receiveShadow = true;
  group.add(cab);

  const leftDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.68), doorDecalMat);
  leftDoor.position.set(-1.036, 1.14, 0.08);
  leftDoor.rotation.y = -Math.PI / 2;
  const rightDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.68), doorDecalMat);
  rightDoor.position.set(1.036, 1.14, 0.08);
  rightDoor.rotation.y = Math.PI / 2;
  group.add(leftDoor, rightDoor);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.66, 1.68), bodyWhite);
  bed.position.set(0, 1.12, -1.58);
  bed.castShadow = true;
  group.add(bed);

  const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.46), darkTrim);
  bedLiner.position.set(0, 1.42, -1.58);
  group.add(bedLiner);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 0.08), glassMat);
  windshield.position.set(0, 1.76, 0.88);
  windshield.rotation.x = -0.22;
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 1.26), glassMat);
  sideWin.position.set(0, 1.78, -0.02);
  group.add(windshield, sideWin);

  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 1.45), darkTrim);
  rack.position.set(0, 2.22, -0.05);
  group.add(rack);
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.46, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xc89143, roughness: 0.72, metalness: 0.1 })
  );
  crate.position.set(-0.32, 1.68, -1.52);
  crate.castShadow = true;
  group.add(crate);

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.1, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xe69a28, emissive: 0xc47b16, emissiveIntensity: 0.65 })
  );
  beacon.position.set(0, 2.28, 0.55);
  group.add(beacon);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.34, 0.24), darkTrim);
  bumper.position.set(0, 0.78, 2.34);
  group.add(bumper);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff5d8, emissive: 0xffe094, emissiveIntensity: 0.8 });
  for (const hx of [-0.68, 0.68]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), headMat);
    lamp.position.set(hx, 1.12, 2.27);
    group.add(lamp);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelPositions: Array<[number, number, number]> = [
    [-0.98, 0.46, 1.48],
    [0.98, 0.46, 1.48],
    [-0.98, 0.46, -1.48],
    [0.98, 0.46, -1.48],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.position.set(wx, wy, wz);
    group.add(w, r);
  }

  return group;
}

/** Composite Abandoned Mining Adit with stratified rock buttresses, weathered timber portal, rails & ore cart */
export function createMineAdit(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.woodGrain,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    color: 0x8f7153,
    roughness: 0.92,
  });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x6a432f, roughness: 0.78, metalness: 0.58 });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockDetail,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.8, 1.8),
    roughnessMap: textures.rockRoughness,
    color: 0x5c5b55,
    roughness: 0.95,
  });

  const sculptRock = (geo: THREE.BufferGeometry, seed: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const strata = 0.85 + 0.16 * Math.sin(vy * 3.2 + seed);
      const rough = 0.84 + 0.24 * Math.sin(vx * 1.9 + vz * 2.1 + seed * 1.7);
      p.setXYZ(i, vx * rough * strata, vy * (0.9 + 0.12 * Math.cos(vx * 2)), vz * rough);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const leftButtress = new THREE.Mesh(sculptRock(new THREE.IcosahedronGeometry(3.2, 2), 1.1), rockMat);
  leftButtress.position.set(-3.4, 2.1, -0.8);
  leftButtress.scale.set(1.05, 1.15, 1.2);
  leftButtress.castShadow = true;
  leftButtress.receiveShadow = true;

  const rightButtress = new THREE.Mesh(sculptRock(new THREE.IcosahedronGeometry(3.1, 2), 2.7), rockMat);
  rightButtress.position.set(3.4, 2.0, -0.6);
  rightButtress.scale.set(1.02, 1.1, 1.22);
  rightButtress.castShadow = true;
  rightButtress.receiveShadow = true;

  const topArch = new THREE.Mesh(sculptRock(new THREE.IcosahedronGeometry(3.9, 2), 4.2), rockMat);
  topArch.position.set(0, 5.1, -1.5);
  topArch.scale.set(1.55, 0.72, 1.15);
  topArch.castShadow = true;
  group.add(leftButtress, rightButtress, topArch);

  const darkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 3.25, 2.2),
    new THREE.MeshBasicMaterial({ color: 0x090b0d })
  );
  darkMesh.position.set(0, 1.62, -0.9);
  group.add(darkMesh);

  for (const px of [-1.45, 1.45]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.4, 0.36), timberMat);
    post.position.set(px, 1.7, 0.42);
    post.castShadow = true;
    const postBack = post.clone();
    postBack.position.z = -0.35;
    group.add(post, postBack);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.4, 0.44), timberMat);
  lintel.position.set(0, 3.4, 0.42);
  lintel.castShadow = true;
  group.add(lintel);

  for (const rx of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 9.5), rustMat);
    rail.position.set(rx, 0.1, 3.4);
    group.add(rail);
  }
  for (let i = 0; i < 10; i++) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.2), timberMat);
    sleeper.position.set(0, 0.04, -0.5 + i * 0.92);
    group.add(sleeper);
  }

  const cartGroup = new THREE.Group();
  cartGroup.position.set(0, 0.16, 4.9);
  const cartTub = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 1.7), rustMat);
  cartTub.position.y = 0.7;
  cartTub.castShadow = true;
  cartGroup.add(cartTub);
  const oreHeap = new THREE.Mesh(
    sculptRock(new THREE.IcosahedronGeometry(0.62, 1), 6.2),
    new THREE.MeshStandardMaterial({
      color: 0x3b8c71,
      normalMap: textures.rockNormal,
      roughness: 0.62,
      metalness: 0.38,
    })
  );
  oreHeap.position.set(0, 1.12, 0);
  oreHeap.scale.set(0.95, 0.55, 1.15);
  cartGroup.add(oreHeap);
  const cwGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12);
  cwGeo.rotateZ(Math.PI / 2);
  for (const wx of [-0.55, 0.55]) {
    for (const wz of [-0.5, 0.5]) {
      const cw = new THREE.Mesh(cwGeo, rustMat);
      cw.position.set(wx, 0.2, wz);
      cartGroup.add(cw);
    }
  }
  group.add(cartGroup);

  return group;
}

export function createSolarStation(): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x7c868e, roughness: 0.38, metalness: 0.82 });
  const panelMat = new THREE.MeshPhysicalMaterial({
    color: 0x16304d,
    roughness: 0.14,
    metalness: 0.65,
    clearcoat: 0.92,
  });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 10), metalMat);
  post.position.y = 0.95;
  post.castShadow = true;
  group.add(post);

  const panelFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.09, 1.5), metalMat);
  panelFrame.position.y = 1.92;
  panelFrame.rotation.x = 0.42;
  panelFrame.castShadow = true;
  const panelFace = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.05, 1.38), panelMat);
  panelFace.position.y = 0.04;
  panelFrame.add(panelFace);
  group.add(panelFrame);

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.54, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xedeae2, roughness: 0.55 })
  );
  box.position.set(0.32, 1.15, 0.22);
  group.add(box);

  return group;
}

/** High-detail stratified, fractured geological outcrop unique to each rock lithology */
export function createOutcropMesh(
  outcrop: OutcropDefinition,
  textures: ProceduralTextures
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { outcropId: outcrop.id };

  const baseMat = new THREE.MeshStandardMaterial({
    map: textures.rockDetail,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.9, 1.9),
    roughnessMap: textures.rockRoughness,
    color: outcrop.colorHex,
    roughness: outcrop.roughness,
    metalness: outcrop.metalness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    map: textures.rockDetail,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    color: outcrop.accentHex,
    roughness: Math.max(0.32, outcrop.roughness - 0.16),
    metalness: Math.min(0.68, outcrop.metalness + 0.18),
  });

  let seed = 0;
  for (let i = 0; i < outcrop.id.length; i++) seed = (seed * 31 + outcrop.id.charCodeAt(i)) % 997;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const strikeRad = (outcrop.strikeDeg * Math.PI) / 180;
  const dipTilt = ((outcrop.dipDeg - 35) * Math.PI) / 180 * 0.28;

  const isLayered =
    outcrop.lithology === 'رسوبی' || outcrop.lithology === 'دگرگونی';

  // Build layered, angular vertex-displaced bedrock blocks (realistic fractures & bedding)
  const blockCount = isLayered ? 5 : 4;
  for (let b = 0; b < blockCount; b++) {
    const segDetail = b === 0 ? 2 : 1;
    const rad =
      b === 0
        ? outcrop.radius * 0.68
        : outcrop.radius * (0.34 + rand() * 0.24);
    const geo = new THREE.IcosahedronGeometry(rad, segDetail);
    const p = geo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < p.count; i++) {
      let vx = p.getX(i);
      let vy = p.getY(i);
      let vz = p.getZ(i);

      // Sharp stratified shelves for sedimentary/metamorphic; angular blocky fractures for igneous/hydrothermal
      const strata = isLayered
        ? 0.8 + 0.22 * Math.floor((vy / rad + 1) * 3) * 0.35
        : 0.84 + 0.22 * Math.sin(vy * 3.8 + vx * 2.1 + b * 1.9);
      const frac = 0.78 + 0.3 * Math.sin(vx * 2.7 + vz * 2.3 + seed + b * 3.1);
      const flattenBottom = vy < -rad * 0.28 ? 0.58 : 1.0;

      vx *= frac * strata * (isLayered ? 1.25 : 1.05);
      vy *= (isLayered ? 0.62 : 0.88) * flattenBottom;
      vz *= frac * (isLayered ? 0.82 : 0.96);

      p.setXYZ(i, vx, vy, vz);
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, b === 1 ? accentMat : baseMat);
    if (b === 0) {
      mesh.position.set(0, outcrop.height * 0.35, 0);
    } else {
      const ang = ((b - 1) / (blockCount - 1)) * Math.PI * 2 + rand() * 0.5;
      const dist = outcrop.radius * (0.42 + rand() * 0.22);
      mesh.position.set(
        Math.cos(ang) * dist,
        outcrop.height * (0.14 + (isLayered ? b * 0.08 : rand() * 0.18)),
        Math.sin(ang) * dist
      );
    }
    mesh.rotation.set(dipTilt * (b % 2 === 0 ? 1 : 0.6), strikeRad + (rand() - 0.5) * 0.35, (rand() - 0.5) * 0.12);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { outcropId: outcrop.id };
    group.add(mesh);
  }

  // Talus apron rubble pieces grounding the outcrop organically into the terrain
  for (let t = 0; t < 6; t++) {
    const r = 0.22 + rand() * 0.28;
    const tGeo = new THREE.IcosahedronGeometry(r, 0);
    const tMesh = new THREE.Mesh(tGeo, t % 3 === 0 ? accentMat : baseMat);
    const ang = (t / 6) * Math.PI * 2 + rand() * 0.4;
    const dist = outcrop.radius * (0.78 + rand() * 0.28);
    tMesh.position.set(Math.cos(ang) * dist, r * 0.35, Math.sin(ang) * dist);
    tMesh.scale.set(1.2, 0.55, 1.0);
    tMesh.rotation.set(rand(), rand(), rand());
    tMesh.castShadow = true;
    tMesh.receiveShadow = true;
    group.add(tMesh);
  }

  // Distinct mineralized vein / seam ribbon cutting across outcrop
  const vein = new THREE.Mesh(
    new THREE.BoxGeometry(outcrop.radius * 1.18, outcrop.height * 0.14, 0.26),
    accentMat
  );
  vein.position.set(0, outcrop.height * 0.42, 0.12);
  vein.rotation.set(0.22, strikeRad, dipTilt * 0.9);
  vein.userData = { outcropId: outcrop.id };
  group.add(vein);

  // Subtle authentic geologist survey stake & ribbon
  const stake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.38, 6),
    new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.7 })
  );
  stake.position.set(outcrop.radius * 0.92, 0.65, outcrop.radius * 0.48);
  stake.rotation.z = 0.07;
  group.add(stake);

  const flagColor =
    outcrop.economicRating === 'هدف عیار بالا'
      ? 0xd65b32
      : outcrop.economicRating === 'آنومالی متوسط'
        ? 0xe0a854
        : 0x4fa287;
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.16, 0.025),
    new THREE.MeshStandardMaterial({
      color: flagColor,
      emissive: flagColor,
      emissiveIntensity: 0.18,
      roughness: 0.6,
    })
  );
  ribbon.position.set(outcrop.radius * 0.92 + 0.14, 1.2, outcrop.radius * 0.48);
  group.add(ribbon);

  return group;
}

/** First-person animated equipment meshes held in the player's right hand */
export function createFirstPersonTools(textures: ProceduralTextures): Record<'hammer' | 'compass' | 'xrf' | 'lens', THREE.Group> {
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc4cbd1, roughness: 0.22, metalness: 0.94 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x242c33, roughness: 0.4, metalness: 0.8 });
  const gripBlue = new THREE.MeshStandardMaterial({ color: 0x1f4961, roughness: 0.85, metalness: 0.05 });
  const yellowCase = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.42, metalness: 0.15 });

  // 1. Estwing Geological Pick-Hammer
  const hammer = new THREE.Group();
  const hShaft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.42, 0.018), steelMat);
  hShaft.position.y = 0.1;
  const hGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.2, 10), gripBlue);
  hGrip.position.y = -0.02;
  const hHeadCenter = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.11), steelMat);
  hHeadCenter.position.set(0, 0.3, 0);
  const hFlat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.044, 0.085), steelMat);
  hFlat.position.set(0, 0.3, -0.075);
  const hPick = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), steelMat);
  hPick.rotation.x = Math.PI / 2;
  hPick.rotation.y = Math.PI / 4;
  hPick.position.set(0, 0.3, 0.115);
  hammer.add(hShaft, hGrip, hHeadCenter, hFlat, hPick);
  hammer.position.set(0.32, -0.28, -0.48);
  hammer.rotation.set(-0.22, -0.28, 0.18);

  // 2. Brunton Geological Compass
  const compass = new THREE.Group();
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.14), darkMetal);
  const cDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.058, 24),
    new THREE.MeshBasicMaterial({ map: textures.compassDial })
  );
  cDial.rotation.x = -Math.PI / 2;
  cDial.position.y = 0.02;
  const cLid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.015), darkMetal);
  cLid.position.set(0, 0.072, -0.068);
  cLid.rotation.x = -0.22;
  const cMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xbcd4dc, roughness: 0.08, metalness: 0.92 })
  );
  cMirror.position.set(0, 0.072, -0.058);
  cMirror.rotation.x = -0.22;
  compass.add(cBase, cDial, cLid, cMirror);
  compass.position.set(0.24, -0.22, -0.42);
  compass.rotation.set(0.45, -0.18, 0.05);

  // 3. Portable XRF Analyzer
  const xrf = new THREE.Group();
  const xHandle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.22, 0.075), darkMetal);
  xHandle.position.set(0, -0.09, 0.05);
  xHandle.rotation.x = 0.2;
  const xBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.28), yellowCase);
  xBody.position.set(0, 0.04, -0.03);
  const xNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.08, 12), steelMat);
  xNozzle.rotation.x = Math.PI / 2;
  xNozzle.position.set(0, 0.04, -0.2);
  const xScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.088, 0.068),
    new THREE.MeshBasicMaterial({ map: textures.xrfScreen })
  );
  xScreen.position.set(0, 0.058, 0.112);
  xrf.add(xHandle, xBody, xNozzle, xScreen);
  xrf.position.set(0.28, -0.24, -0.46);
  xrf.rotation.set(-0.08, -0.15, 0.04);

  // 4. 10x Triplet Hand Lens (Loupe)
  const lens = new THREE.Group();
  const lCase = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.095), darkMetal);
  lCase.position.set(0, -0.01, 0.04);
  const lRim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 10, 22), steelMat);
  lRim.position.set(0, 0.02, -0.035);
  const lGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.039, 20),
    new THREE.MeshStandardMaterial({
      color: 0xd0edf5,
      transparent: true,
      opacity: 0.42,
      roughness: 0.05,
      metalness: 0.15,
      side: THREE.DoubleSide,
    })
  );
  lGlass.position.set(0, 0.02, -0.035);
  lens.add(lCase, lRim, lGlass);
  lens.position.set(0.22, -0.19, -0.36);
  lens.rotation.set(0.08, -0.22, 0.1);

  return { hammer, compass, xrf, lens };
}
