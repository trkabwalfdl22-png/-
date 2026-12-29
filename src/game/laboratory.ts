import * as THREE from 'three';
import type { LabWorkstationId } from '../types/game';
import type { ProceduralTextures } from './textures';

export interface LabStationAnchor {
  id: LabWorkstationId;
  title: string;
  subtitle: string;
  actionLabel: string;
  localX: number;
  localZ: number;
}

export interface LabBuildingResult {
  group: THREE.Group;
  width: number;
  depth: number;
  wallBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  stations: LabStationAnchor[];
}

/**
 * Physically Enterable 3D Geological Research Laboratory Building
 * - Open wide front doorway: player walks straight INSIDE!
 * - 6 real interactive 3D workstations arranged along the interior walls & central island
 * - Clear windows, warm/cool overhead laboratory lighting, official IKIU roof signboard
 */
export function createEnterableLaboratory(textures: ProceduralTextures): LabBuildingResult {
  const group = new THREE.Group();
  const width = 12.0;
  const depth = 8.4;
  const wallH = 3.6;
  const thick = 0.28;

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.65, metalness: 0.05 });
  const wallExtMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xe2e4e6,
    roughness: 0.55,
    metalness: 0.28,
  });
  const wallIntMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.85, metalness: 0.05 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e2830, roughness: 0.42, metalness: 0.68 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xaad8e6,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  const benchTopMat = new THREE.MeshStandardMaterial({ color: 0x2a333b, roughness: 0.4, metalness: 0.32 });
  const benchBaseMat = new THREE.MeshStandardMaterial({ color: 0xcfd4d9, roughness: 0.72, metalness: 0.15 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9fa8b0, roughness: 0.28, metalness: 0.85 });
  const accentAmber = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.4, metalness: 0.2 });
  const accentTeal = new THREE.MeshStandardMaterial({ color: 0x3b8f79, roughness: 0.45, metalness: 0.15 });

  // Ground foundation slab (player steps up slightly — no blocking wall!)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.24, depth + 0.8), floorMat);
  floor.position.set(0, 0.12, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle floor ramp in front of open doorway (south side: +Z)
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.1), trimMat);
  ramp.position.set(0, 0.07, depth / 2 + 0.45);
  ramp.rotation.x = 0.1;
  group.add(ramp);

  // Solid Back Wall (North: -Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, wallH, thick), wallExtMat);
  backWall.position.set(0, 0.24 + wallH / 2, -depth / 2 + thick / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Side Walls (East / West)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH, depth), wallExtMat);
  leftWall.position.set(-width / 2 + thick / 2, 0.24 + wallH / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH, depth), wallExtMat);
  rightWall.position.set(width / 2 - thick / 2, 0.24 + wallH / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Front Wall split with WIDE 2.6m OPEN doorway in center (so player walks right in!)
  const doorHalfW = 1.3;
  const frontSegW = width / 2 - doorHalfW;
  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, wallH, thick), wallExtMat);
  frontLeft.position.set(-(doorHalfW + frontSegW / 2), 0.24 + wallH / 2, depth / 2 - thick / 2);
  frontLeft.castShadow = true;
  group.add(frontLeft);

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, wallH, thick), wallExtMat);
  frontRight.position.set(doorHalfW + frontSegW / 2, 0.24 + wallH / 2, depth / 2 - thick / 2);
  frontRight.castShadow = true;
  group.add(frontRight);

  // Door lintel above open entrance
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW * 2, wallH - 2.45, thick), trimMat);
  lintel.position.set(0, 0.24 + 2.45 + (wallH - 2.45) / 2, depth / 2 - thick / 2);
  group.add(lintel);

  // Side glass observation windows
  for (const wx of [-3.6, 3.6]) {
    const winPane = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 0.08), glassMat);
    winPane.position.set(wx, 0.24 + 1.85, depth / 2 + 0.01);
    group.add(winPane);
  }

  // Interior subtle wall wainscoting panel
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(width - 0.6, 0.95, 0.08), wallIntMat);
  wainscot.position.set(0, 0.24 + 0.48, -depth / 2 + 0.32);
  group.add(wainscot);

  // Roof slab + trim + Official IKIU exterior signboard
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.28, depth + 0.7), trimMat);
  roof.position.set(0, 0.24 + wallH + 0.14, 0);
  roof.castShadow = true;
  group.add(roof);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.52, 0.14),
    new THREE.MeshStandardMaterial({
      map: textures.signTexture,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.25,
    })
  );
  sign.position.set(0, 0.24 + wallH + 1.04, depth / 2 + 0.12);
  sign.castShadow = true;
  group.add(sign);

  // Overhead interior laboratory strip lights + PointLight illuminating workstations
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0xdcf4ff, emissiveIntensity: 1.5 });
  for (const lx of [-3.0, 3.0]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.28), stripMat);
    bar.position.set(lx, 0.24 + wallH - 0.08, 0);
    group.add(bar);
  }
  const intLight = new THREE.PointLight(0xf0f7ff, 12, 18, 1.6);
  intLight.position.set(0, 0.24 + wallH - 0.6, 0);
  group.add(intLight);

  // === 6 PHYSICAL 3D WORKSTATIONS INSIDE THE LABORATORY ===

  const addBench = (x: number, z: number, bw: number, bd: number) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.85, bd), benchBaseMat);
    base.position.y = 0.425;
    const top = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.08, 0.08, bd + 0.08), benchTopMat);
    top.position.y = 0.89;
    g.add(base, top);
    g.position.set(x, 0.24, z);
    group.add(g);
    return g;
  };

  // 1. Sample Registration Desk (front-right inside doorway)
  const regBench = addBench(3.3, 1.7, 2.2, 1.0);
  const regMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.06), trimMat);
  regMonitor.position.set(0.35, 1.22, -0.15);
  const regScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.34),
    new THREE.MeshBasicMaterial({ color: 0x3b8f79 })
  );
  regScreen.position.set(0.35, 1.22, -0.115);
  const regTray = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.42), accentAmber);
  regTray.position.set(-0.45, 1.0, 0);
  regBench.add(regMonitor, regScreen, regTray);

  // 2. Sample Preparation & Rock Saw Area (back-left)
  const prepBench = addBench(-4.0, -2.5, 2.4, 1.15);
  const sawBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.72), accentAmber);
  sawBase.position.set(-0.45, 1.15, 0);
  const sawBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), metalMat);
  sawBlade.rotation.z = Math.PI / 2;
  sawBlade.position.set(-0.45, 1.4, 0);
  const crusher = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.6, 0.6), metalMat);
  crusher.position.set(0.58, 1.22, 0);
  prepBench.add(sawBase, sawBlade, crusher);

  // 3. Petrographic Microscope Workstation (back-center)
  const microBench = addBench(0, -2.7, 2.4, 1.15);
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.44), trimMat);
  mBase.position.set(-0.2, 0.97, 0);
  const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.14), metalMat);
  mArm.position.set(-0.2, 1.25, -0.12);
  const mStage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14), trimMat);
  mStage.position.set(-0.2, 1.18, 0.04);
  const mTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.34, 10), trimMat);
  mTube.rotation.x = 0.48;
  mTube.position.set(-0.2, 1.45, 0.04);
  const slideBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.26), accentTeal);
  slideBox.position.set(0.5, 0.97, 0.1);
  microBench.add(mBase, mArm, mStage, mTube, slideBox);

  // 4. XRF Analytical Spectrometer Workstation (back-right)
  const xrfBench = addBench(4.0, -2.5, 2.4, 1.15);
  const xrfUnit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.72), wallExtMat);
  xrfUnit.position.set(0, 1.28, -0.05);
  const xrfGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.28),
    new THREE.MeshBasicMaterial({ map: textures.xrfScreen })
  );
  xrfGlow.position.set(0.2, 1.32, 0.32);
  const xrfLid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), accentAmber);
  xrfLid.position.set(-0.3, 1.66, 0);
  xrfBench.add(xrfUnit, xrfGlow, xrfLid);

  // 5. Geological Interpretation Computer & Core Table (front-left inside)
  const compBench = addBench(-3.4, 1.7, 2.2, 1.0);
  const cMon1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.06), trimMat);
  cMon1.position.set(-0.3, 1.24, -0.18);
  const cScr1 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.38),
    new THREE.MeshBasicMaterial({ color: 0x326278 })
  );
  cScr1.position.set(-0.3, 1.24, -0.145);
  const coreBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.42), new THREE.MeshStandardMaterial({ color: 0x8f6f4a, roughness: 0.88 }));
  coreBox.position.set(0.5, 1.0, 0.1);
  compBench.add(cMon1, cScr1, coreBox);

  // 6. Sample Storage Rack (against left wall)
  const rack = new THREE.Group();
  for (let shelf = 0; shelf < 4; shelf++) {
    const sMesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 2.3), metalMat);
    sMesh.position.y = 0.35 + shelf * 0.62;
    rack.add(sMesh);
    for (let bx = -0.7; bx <= 0.75; bx += 0.7) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.36, 0.48),
        shelf % 2 === 0 ? accentAmber : accentTeal
      );
      box.position.set(0, 0.56 + shelf * 0.62, bx);
      rack.add(box);
    }
  }
  rack.position.set(-5.25, 0.24, -0.2);
  group.add(rack);

  // Wall collision AABBs in LOCAL coordinates (leaving the 2.6m front doorway OPEN!)
  const wallBoxes = [
    { minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: -depth / 2 + thick }, // back
    { minX: -width / 2, maxX: -width / 2 + thick, minZ: -depth / 2, maxZ: depth / 2 },  // left
    { minX: width / 2 - thick, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2 },    // right
    { minX: -width / 2, maxX: -doorHalfW, minZ: depth / 2 - thick, maxZ: depth / 2 },   // front left
    { minX: doorHalfW, maxX: width / 2, minZ: depth / 2 - thick, maxZ: depth / 2 },     // front right
  ];

  const stations: LabStationAnchor[] = [
    {
      id: 'registration',
      title: 'میز ثبت و پذیرش نمونه',
      subtitle: 'ثبت رسمی نمونه‌های صحرایی در پایگاه آزمایشگاه',
      actionLabel: 'ثبت و کدگذاری نمونه‌ها',
      localX: 3.3,
      localZ: 1.7,
    },
    {
      id: 'prep',
      title: 'واحد برش و آماده‌سازی',
      subtitle: 'خردایش، پودرسازی و تهیه مقطع نازک ۳۰ میکرونی',
      actionLabel: 'آماده‌سازی نمونه',
      localX: -4.0,
      localZ: -2.5,
    },
    {
      id: 'microscope',
      title: 'ایستگاه میکروسکوپ پتروگرافی',
      subtitle: 'بررسی بافت، کانی‌شناسی و مقطع نازک پلاریزان',
      actionLabel: 'مشاهده زیر میکروسکوپ',
      localX: 0,
      localZ: -2.7,
    },
    {
      id: 'xrf',
      title: 'دستگاه طیف‌سنجی XRF آزمایشگاهی',
      subtitle: 'آنالیز دقیق‌تر عناصر فلزی و اکسیدهای اصلی',
      actionLabel: 'اجرای آنالیز XRF',
      localX: 4.0,
      localZ: -2.5,
    },
    {
      id: 'interpretation',
      title: 'رایانه تفسیر زمین‌شناسی',
      subtitle: 'مقایسه دو نمونه، تفسیر اقتصادی و ارزش‌گذاری',
      actionLabel: 'باز کردن سیستم تفسیر',
      localX: -3.4,
      localZ: 1.7,
    },
    {
      id: 'storage',
      title: 'قفسه بایگانی نمونه‌ها',
      subtitle: 'مدیریت موجودی و فروش نمونه‌های آنالیز شده',
      actionLabel: 'مدیریت بایگانی نمونه',
      localX: -5.25,
      localZ: -0.2,
    },
  ];

  return { group, width, depth, wallBoxes, stations };
}
