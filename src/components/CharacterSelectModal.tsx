import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Lock, Shield, Sparkles, UserCheck, X } from 'lucide-react';
import {
  CHARACTER_PRESETS,
  HAIRSTYLE_LABELS,
  OUTFIT_CATALOG,
  OUTFIT_COLOR_SWATCHES,
  SKIN_TONE_SWATCHES,
} from '../data/characters';
import { animateHumanRig, createHumanRig } from '../game/characterMesh';
import type { CharacterCustomization, HairStyleId, OutfitStyle } from '../types/game';

interface CharacterSelectModalProps {
  character: CharacterCustomization;
  unlockedOutfitIds: string[];
  credits: number;
  rareGems: number;
  level: number;
  onUpdateCharacter: (next: CharacterCustomization) => void;
  onUnlockOutfit: (outfitId: string, costCredits: number, costGems: number, label: string) => void;
  onStartWithCharacter?: () => void;
  onClose: () => void;
}

export function CharacterSelectModal({
  character,
  unlockedOutfitIds,
  credits,
  rareGems,
  level,
  onUpdateCharacter,
  onUnlockOutfit,
  onStartWithCharacter,
  onClose,
}: CharacterSelectModalProps) {
  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const [yawPreview, setYawPreview] = useState(0.35);
  const draggingRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const yawRef = useRef(yawPreview);
  yawRef.current = yawPreview;

  const activePreset =
    CHARACTER_PRESETS.find((p) => p.id === character.presetId) ?? CHARACTER_PRESETS[0];

  // Real-time interactive 3D Three.js character turntable preview
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 300;
    const height = mount.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#10171d');

    const camera = new THREE.PerspectiveCamera(36, width / Math.max(1, height), 0.1, 30);
    camera.position.set(0, 1.15, 3.35);
    camera.lookAt(0, 0.96, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight('#c4dff2', '#3a332b', 1.15);
    const keyLight = new THREE.DirectionalLight('#fff2da', 2.0);
    keyLight.position.set(2.5, 4.2, 3.0);
    const rimLight = new THREE.DirectionalLight('#6bd0b0', 0.85);
    rimLight.position.set(-2.5, 2.2, -2.5);
    scene.add(hemi, keyLight, rimLight);

    // Pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.12, 28),
      new THREE.MeshStandardMaterial({ color: '#1b262f', roughness: 0.45, metalness: 0.65 })
    );
    pedestal.position.y = -0.06;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.015, 8, 36),
      new THREE.MeshStandardMaterial({ color: '#c89143', emissive: '#6e4d1c', roughness: 0.3 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(pedestal, ring);

    const rig = createHumanRig({
      skinToneHex: character.skinToneHex,
      outfitColorHex: character.outfitColorHex,
      accentColorHex: character.accentColorHex,
      hairStyle: character.hairStyle,
      outfitStyle: character.outfitStyle,
      heightScale: character.heightScale,
      shoulderScale: character.shoulderScale,
      showBackpack: character.showBackpack,
      showHelmet: character.showHelmet,
    });
    scene.add(rig.root);

    let rafId = 0;
    let start = performance.now();
    const renderLoop = () => {
      const now = performance.now();
      const elapsed = (now - start) / 1000;
      if (!draggingRef.current.active) {
        yawRef.current += 0.005;
      }
      rig.root.rotation.y = yawRef.current;
      animateHumanRig(rig, elapsed, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 300;
      const h = Math.max(1, mount.clientHeight || 380);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      renderer.dispose();
    };
  }, [character]);

  const selectPreset = (presetId: CharacterCustomization['presetId']) => {
    const preset = CHARACTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const def = preset.defaultCustomization;
    const specUnlocked = unlockedOutfitIds.includes('outfit_specialized');
    const keepCustomName = character.displayName.trim().length > 0 &&
      !CHARACTER_PRESETS.some((p) => p.defaultCustomization.displayName === character.displayName.trim());
    onUpdateCharacter({
      ...def,
      displayName: keepCustomName ? character.displayName : def.displayName,
      outfitStyle: def.outfitStyle === 'specialized' && !specUnlocked ? 'exploration' : def.outfitStyle,
    });
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-5 bg-[#090d11]/88">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#141a1f] border border-white/15 rounded-lg overflow-hidden text-[#ece9e1]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#10161b]">
          <div>
            <h2 className="text-base sm:text-xl font-bold text-[#f5f2eb]">
              انتخاب و شخصی‌سازی شخصیت
            </h2>
            <p className="text-[11px] text-[#9aa5ae]">
              پروفایل سه‌بعدی، پوشش و تجهیزات کاراکتر شما ذخیره می‌شود و در دنیای بازی اعمال می‌گردد.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-[#e0a854] font-semibold">سطح {level}</span>
            <span className="text-[#6bd0b0] font-mono-tech">{credits.toLocaleString()} اعتبار</span>
            <span className="text-[#c58af9] font-mono-tech">{rareGems} گوهر</span>
            <button
              onClick={onClose}
              className="p-2 rounded bg-white/8 hover:bg-white/15 text-[#f2efe8] cursor-pointer"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid lg:grid-cols-12 gap-5">
          {/* Right Column: Live 3D Viewport */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div
              className="relative rounded-md border border-white/12 bg-[#10171d] h-[340px] sm:h-[400px] overflow-hidden cursor-grab active:cursor-grabbing"
              onMouseDown={(e) => {
                draggingRef.current = { active: true, lastX: e.clientX };
              }}
              onMouseMove={(e) => {
                if (!draggingRef.current.active) return;
                const dx = e.clientX - draggingRef.current.lastX;
                draggingRef.current.lastX = e.clientX;
                setYawPreview((y) => y + dx * 0.015);
              }}
              onMouseUp={() => {
                draggingRef.current.active = false;
              }}
              onMouseLeave={() => {
                draggingRef.current.active = false;
              }}
            >
              <div ref={previewMountRef} className="w-full h-full" />
              <div className="absolute bottom-2.5 right-3 left-3 flex items-center justify-between text-[11px] bg-[#0e1419]/88 border border-white/10 rounded px-3 py-1.5 pointer-events-none">
                <span className="font-bold text-[#f5f2eb]">{character.displayName}</span>
                <span className="text-[#e0a854]">برای چرخش بکشید</span>
              </div>
            </div>

            <div className="rounded-md border border-white/10 bg-[#182026] p-3 text-xs space-y-1.5">
              <div className="font-bold text-[#e0a854] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                {activePreset.role}
              </div>
              <p className="text-[#cfd5da] leading-relaxed">{activePreset.bio}</p>
              <div className="text-[#6bd0b0] font-semibold text-[11px] pt-0.5">
                مزیت تخصصی: {activePreset.traitLabel}
              </div>
            </div>
          </div>

          {/* Left Column: Presets + Customization */}
          <div className="lg:col-span-7 space-y-4">
            {/* Character Selection Cards */}
            <div>
              <h3 className="text-xs font-bold text-[#e0a854] mb-2">۱. انتخاب کاراکتر پایه</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {CHARACTER_PRESETS.map((p) => {
                  const selected = p.id === character.presetId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => selectPreset(p.id)}
                      className={`p-3 rounded-md border text-right cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#212d36] border-[#c89143]'
                          : 'bg-[#171e24] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#f2efe8]">
                        <span>{p.name}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#e0a854]" />}
                      </div>
                      <div className="text-[11px] text-[#9aa5ae] mt-0.5">{p.role}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name & Skin Tone */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#b9c3cb] mb-1">نام نمایشی اکتشاف‌گر</label>
                <input
                  type="text"
                  maxLength={24}
                  value={character.displayName}
                  onChange={(e) =>
                    onUpdateCharacter({ ...character, displayName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded bg-[#0f1419] border border-white/15 text-xs text-[#f5f2eb]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#b9c3cb] mb-1.5">رنگ پوست</label>
                <div className="flex items-center gap-2 pt-1">
                  {SKIN_TONE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => onUpdateCharacter({ ...character, skinToneHex: hex })}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        character.skinToneHex === hex ? 'border-[#e0a854] scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={hex}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Outfit Style & Unlocks */}
            <div>
              <h3 className="text-xs font-bold text-[#e0a854] mb-2">۲. پوشش و تجهیزات</h3>
              <div className="grid sm:grid-cols-3 gap-2">
                {OUTFIT_CATALOG.map((out) => {
                  const unlocked = unlockedOutfitIds.includes(out.id);
                  const active = character.outfitStyle === out.style;
                  return (
                    <div
                      key={out.id}
                      className={`rounded-md border p-2.5 text-xs flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-[#202d34] border-[#c89143]'
                          : 'bg-[#171e24] border-white/10'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-[#f2efe8] flex items-center justify-between gap-1">
                          <span>{out.label}</span>
                          {!unlocked && <Lock className="w-3.5 h-3.5 text-[#e0a854] shrink-0" />}
                        </div>
                        <p className="text-[10px] text-[#98a2aa] mt-1 leading-relaxed">
                          {out.description}
                        </p>
                      </div>
                      {unlocked ? (
                        <button
                          onClick={() =>
                            onUpdateCharacter({
                              ...character,
                              outfitStyle: out.style as OutfitStyle,
                              showHelmet: out.style === 'specialized' ? true : character.showHelmet,
                            })
                          }
                          className={`w-full py-1.5 rounded text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-[#4fa287] text-[#0e1613]'
                              : 'bg-white/10 hover:bg-white/18 text-[#f2efe8]'
                          }`}
                        >
                          {active ? 'انتخاب‌شده' : 'پوشیدن'}
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            onUnlockOutfit(
                              out.id,
                              out.unlockCostCredits,
                              out.unlockCostGems,
                              out.label
                            )
                          }
                          className="w-full py-1.5 rounded bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-[10px] font-bold cursor-pointer"
                        >
                          بازگشایی ({out.unlockCostCredits} + {out.unlockCostGems} گوهر)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Hairstyles & Outfit Colors */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-xs font-semibold text-[#b9c3cb] mb-1.5">مدل مو و کلاه</h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(HAIRSTYLE_LABELS) as HairStyleId[]).map((hs) => (
                    <button
                      key={hs}
                      onClick={() => onUpdateCharacter({ ...character, hairStyle: hs })}
                      className={`px-2.5 py-1.5 rounded border text-[11px] cursor-pointer ${
                        character.hairStyle === hs
                          ? 'bg-[#c89143] border-[#e0a854] text-[#11161a] font-bold'
                          : 'bg-[#171e24] border-white/10 text-[#dce0e4]'
                      }`}
                    >
                      {HAIRSTYLE_LABELS[hs]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#b9c3cb] mb-1.5">رنگ‌بندی لباس</h4>
                <div className="flex flex-wrap gap-2">
                  {OUTFIT_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      onClick={() => onUpdateCharacter({ ...character, outfitColorHex: sw.hex })}
                      title={sw.name}
                      className={`px-2.5 py-1.5 rounded border text-[11px] flex items-center gap-1.5 cursor-pointer ${
                        character.outfitColorHex === sw.hex
                          ? 'border-[#e0a854] bg-[#222d36]'
                          : 'border-white/12 bg-[#171e24]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/30"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <span>{sw.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Proportions & Gear toggles */}
            <div className="grid sm:grid-cols-2 gap-4 bg-[#182026] border border-white/10 rounded-md p-3">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>تناسب قد کاراکتر</span>
                  <span className="font-mono-tech text-[#e0a854]">
                    {Math.round(character.heightScale * 100)}٪
                  </span>
                </div>
                <input
                  type="range"
                  min={0.92}
                  max={1.08}
                  step={0.02}
                  value={character.heightScale}
                  onChange={(e) =>
                    onUpdateCharacter({ ...character, heightScale: Number(e.target.value) })
                  }
                  className="w-full accent-[#c89143]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>عرض شانه و بنیه</span>
                  <span className="font-mono-tech text-[#e0a854]">
                    {Math.round(character.shoulderScale * 100)}٪
                  </span>
                </div>
                <input
                  type="range"
                  min={0.88}
                  max={1.14}
                  step={0.02}
                  value={character.shoulderScale}
                  onChange={(e) =>
                    onUpdateCharacter({ ...character, shoulderScale: Number(e.target.value) })
                  }
                  className="w-full accent-[#c89143]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={character.showBackpack}
                  onChange={(e) =>
                    onUpdateCharacter({ ...character, showBackpack: e.target.checked })
                  }
                  className="accent-[#c89143]"
                />
                نمایش کوله‌پشتی صحرایی
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={character.showHelmet}
                  onChange={(e) =>
                    onUpdateCharacter({ ...character, showHelmet: e.target.checked })
                  }
                  className="accent-[#c89143]"
                />
                نصب کلاه ایمنی اکتشاف
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-white/10 bg-[#10161b] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#98a2aa] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#e0a854]" />
            شخصیت شما به‌صورت خودکار ذخیره می‌شود و در ناوگان نیز نمایش داده خواهد شد.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded bg-white/10 hover:bg-white/16 text-xs font-semibold cursor-pointer"
            >
              تایید و بازگشت
            </button>
            {onStartWithCharacter && (
              <button
                onClick={onStartWithCharacter}
                className="px-5 py-2 rounded bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                ورود به جهان با این شخصیت
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
