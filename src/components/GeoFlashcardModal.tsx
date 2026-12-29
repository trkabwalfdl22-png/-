import { useState } from 'react';
import { Award, Camera, CheckCircle2, Compass, Gem, Layers, Sparkles, X } from 'lucide-react';
import { REGION_LABELS } from '../data/geology';
import type { PendingSpecimenLabel } from '../types/game';
import realIgneousImg from '../assets/images/real_rock_igneous_1798488648015.jpg';
import realBasaltImg from '../assets/images/real_rock_basalt_1798488647762.jpg';
import realSedimentaryImg from '../assets/images/real_rock_sedimentary_1798488649236.jpg';
import realOreImg from '../assets/images/real_ore_copper_pyrite_1798488648414.jpg';
import realCrystalImg from '../assets/images/real_mineral_crystal_1798488649405.jpg';
import realFossilImg from '../assets/images/real_dinosaur_fossil_1798488649722.jpg';

interface GeoFlashcardModalProps {
  pending: PendingSpecimenLabel;
  onConfirm: (customLabel: string, note: string) => void;
  onCancel: () => void;
}

function resolveSpecimenPhoto(pending: PendingSpecimenLabel): { src: string; caption: string } {
  const text = `${pending.rockName} ${pending.formula ?? ''} ${pending.lithology} ${pending.category}`.toLowerCase();

  if (pending.category === 'فسیل' || pending.specimenShape === 'fossil' || text.includes('فسیل') || text.includes('دایناسور')) {
    return { src: realFossilImg, caption: 'تصویر واقعی فسیل در ماتریس سنگ رسوبی' };
  }

  if (
    pending.category === 'کانسنگ' ||
    pending.specimenShape === 'ore' ||
    text.includes('کالکوپیریت') ||
    text.includes('پیریت') ||
    text.includes('سولفید') ||
    text.includes('طلا') ||
    text.includes('مس') ||
    text.includes('cufe') ||
    text.includes('fes')
  ) {
    return { src: realOreImg, caption: 'تصویر واقعی کانسنگ فلزی (کالکوپیریت / پیریت)' };
  }

  if (pending.category === 'کانی' || pending.specimenShape === 'crystal') {
    return { src: realCrystalImg, caption: 'تصویر واقعی بلور کانی طبیعی' };
  }

  if (
    pending.region === 'volcanic' ||
    text.includes('بازالت') ||
    text.includes('آتشفشانی') ||
    text.includes('اسکوریا') ||
    text.includes('پومیس')
  ) {
    return { src: realBasaltImg, caption: 'تصویر واقعی سنگ آتشفشانی بازالت' };
  }

  if (
    pending.lithology === 'رسوبی' ||
    pending.lithology === 'آبرفتی' ||
    pending.category === 'خاک' ||
    pending.category === 'رسوب آبراهه‌ای' ||
    text.includes('ماسه‌سنگ') ||
    text.includes('تراورتن') ||
    text.includes('آهک') ||
    text.includes('دولومیت') ||
    text.includes('کنگلومرا') ||
    text.includes('شیل') ||
    text.includes('مارن')
  ) {
    return { src: realSedimentaryImg, caption: 'تصویر واقعی سنگ رسوبی لایه‌بندی‌شده' };
  }

  return { src: realIgneousImg, caption: 'تصویر واقعی سنگ آذرین / دگرگونی' };
}

export function GeoFlashcardModal({ pending, onConfirm, onCancel }: GeoFlashcardModalProps) {
  const [label, setLabel] = useState(pending.defaultLabel);
  const [note, setNote] = useState('');

  const isFossil = pending.category === 'فسیل';
  const photo = resolveSpecimenPhoto(pending);
  const mohsVal = pending.hardnessMohs ?? (isFossil ? 4.5 : 5.5);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/78 flex items-center justify-center p-2 sm:p-4 overflow-hidden"
    >
      <div className="w-full max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[calc(100dvh-32px)] flex flex-col rounded-xl border border-[#c89143]/65 bg-[#12181e] text-[#f2efe8] shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className={`shrink-0 px-3 py-2.5 sm:px-4 sm:py-3 border-b border-white/10 flex items-center justify-between gap-2 ${
            isFossil ? 'bg-[#2a2114]' : 'bg-[#172128]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isFossil ? 'bg-[#e0a854]/25 text-[#ffd166]' : 'bg-[#4fa287]/25 text-[#6bd0b0]'
              }`}
            >
              {isFossil ? <Award className="w-4 h-4 sm:w-5 sm:h-5" /> : <Gem className="w-4 h-4 sm:w-5 sm:h-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] text-[#e0a854] font-semibold truncate">
                {isFossil ? 'فلش‌کارت علمی دیرینه‌شناسی (فسیل دایناسور)' : 'فلش‌کارت علمی نمونه زمین‌شناسی'}
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#f7f4ec] truncate">{pending.rockName}</h2>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 rounded hover:bg-white/10 text-[#9ba8b2] shrink-0 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body (internally scrollable so card never cuts off) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4">
          {/* Real Specimen Photograph */}
          <div className="sm:col-span-5 flex flex-col gap-2">
            <div className="relative h-32 sm:h-auto sm:aspect-[4/3] w-full max-h-48 rounded-lg border border-white/15 bg-[#0b1014] overflow-hidden">
              <img
                src={photo.src}
                alt={pending.rockName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1.5 flex items-center gap-1.5 text-[10px] text-[#f2efe8]">
                <Camera className="w-3 h-3 text-[#e0a854] shrink-0" />
                <span className="truncate">{photo.caption}</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0d1216] p-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9aa8b2]">کد نمونه:</span>
                <span className="font-mono-tech text-[#e0a854]">{pending.outcropCode}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9aa8b2]">منطقه:</span>
                <span className="text-[#ece9e1] truncate">{REGION_LABELS[pending.region]}</span>
              </div>
              {pending.estimatedValueUsd ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9aa8b2]">ارزش تخمینی:</span>
                  <span className="font-mono-tech font-bold text-[#6bd0b0]">
                    ${pending.estimatedValueUsd.toLocaleString()}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Scientific Metadata Grid */}
          <div className="sm:col-span-7 flex flex-col gap-2.5">
            {/* Era Banner */}
            {(pending.dinosaurEra || pending.era) && (
              <div className="rounded-lg border border-[#e0a854]/55 bg-[#292012] px-2.5 py-1.5 flex items-center gap-2 text-[11px] sm:text-xs">
                <Sparkles className="w-3.5 h-3.5 text-[#ffd166] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[#d6b67d]">دوران زمین‌شناسی / سن: </span>
                  <span className="font-bold text-[#ffe59e]">{pending.dinosaurEra || pending.era}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <InfoCell label="رده‌بندی / نوع" value={pending.category} />
              <InfoCell label="سنگ‌شناسی" value={pending.lithology} />
              {pending.formula && <InfoCell label="فرمول شیمیایی" value={pending.formula} ltr />}
              {pending.luster && <InfoCell label="جلا" value={pending.luster} />}
              {pending.streak && <InfoCell label="رنگ خاکه" value={pending.streak} />}
              {pending.crystalHabit && <InfoCell label="شکل بلور" value={pending.crystalHabit} />}
            </div>

            {/* Mohs Hardness Bar */}
            {!isFossil && (
              <div className="rounded-lg border border-white/10 bg-[#0d1216] px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#9aa8b2] flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-[#c89143]" /> سختی موس (Mohs)
                  </span>
                  <span className="font-mono-tech font-bold text-[#f2efe8]">{mohsVal} / 10</span>
                </div>
                <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-[#e0a854] to-[#4fa287]"
                    style={{ width: `${Math.min(100, mohsVal * 10)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="rounded-lg border border-white/10 bg-[#0d1216] p-2 text-[11px] sm:text-xs leading-relaxed text-[#d7dce0]">
              {pending.description}
              {pending.formationEnv && (
                <div className="mt-1.5 pt-1.5 border-t border-white/8 text-[10px] sm:text-[11px] text-[#a7c2b9] flex items-start gap-1.5">
                  <Compass className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#6bd0b0]" />
                  <span>محیط تشکیل: {pending.formationEnv}</span>
                </div>
              )}
            </div>

            {/* Field Note Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9aa8b2]">
                برچسب ثبت در کوله‌پشتی
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full rounded bg-[#0c1116] border border-white/15 px-2.5 py-1.5 text-xs text-[#f2efe8] focus:outline-none focus:border-[#e0a854]"
                />
              </label>
              <label className="text-[11px] text-[#9aa8b2]">
                یادداشت میدانی (اختیاری)
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مشاهدات صحرایی..."
                  className="mt-1 w-full rounded bg-[#0c1116] border border-white/15 px-2.5 py-1.5 text-xs text-[#f2efe8] focus:outline-none focus:border-[#e0a854]"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer (always pinned visible inside screen) */}
        <div className="shrink-0 px-3 py-2.5 sm:px-4 sm:py-3 bg-[#0e1419] border-t border-white/10 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-2 rounded-md border border-white/15 text-xs text-[#cfd5da] hover:bg-white/5 cursor-pointer"
          >
            انصراف
          </button>
          <button
            onClick={() => onConfirm(label.trim() || pending.defaultLabel, note.trim())}
            className="px-3.5 py-2 rounded-md bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            ثبت نمونه در کوله‌پشتی و موزه
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoCell({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="rounded border border-white/8 bg-[#0d1216] px-2.5 py-1.5">
      <div className="text-[10px] text-[#8e9ca6]">{label}</div>
      <div
        dir={ltr ? 'ltr' : 'rtl'}
        className={`text-xs font-semibold text-[#ece9e1] truncate ${ltr ? 'font-mono-tech text-right' : ''}`}
      >
        {value}
      </div>
    </div>
  );
}
