import { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ClipboardCheck,
  Coins,
  Columns2,
  FlaskConical,
  Hammer,
  Microscope,
  Sparkles,
} from 'lucide-react';
import type { CollectedSample, LabWorkstationId, SamplePrepStage } from '../types/game';

interface LabStationProps {
  samples: CollectedSample[];
  fundsUsd: number;
  initialStation?: LabWorkstationId;
  onRegisterSample: (sampleId: string) => void;
  onPrepSample: (sampleId: string, stage: SamplePrepStage) => void;
  onAnalyzeSample: (sampleId: string) => void;
  onMagneticTest: (sampleId: string) => void;
  onInspectMicroscope: (sampleId: string) => void;
  onSellSample: (sampleId: string) => void;
  onUpdateSampleNote: (sampleId: string, note: string) => void;
}

export function LabStation({
  samples,
  fundsUsd,
  initialStation = 'registration',
  onRegisterSample,
  onPrepSample,
  onAnalyzeSample,
  onMagneticTest,
  onInspectMicroscope,
  onSellSample,
  onUpdateSampleNote,
}: LabStationProps) {
  const [selectedId, setSelectedId] = useState<string | null>(samples[0]?.id ?? null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareId, setCompareId] = useState<string | null>(samples[1]?.id ?? null);
  const [stationTab, setStationTab] = useState<LabWorkstationId>(initialStation);

  useEffect(() => {
    setStationTab(initialStation);
    setCompareMode(initialStation === 'interpretation' && samples.length >= 2);
  }, [initialStation, samples.length]);

  const activeSample = samples.find((s) => s.id === selectedId) ?? samples[0] ?? null;
  const secondSample = samples.find((s) => s.id === compareId) ?? null;

  if (samples.length === 0) {
    return (
      <div className="bg-[#192128] border border-white/10 rounded-md p-6 text-center text-xs text-[#a9b2ba] leading-relaxed">
        مخزن نمونه‌های آزمایشگاه خالی است. در صحرا به یک رخنمون نزدیک شوید، با چکش زمین‌شناسی ضربه بزنید، تکه سنگ جداشده را بردارید و برچسب بزنید، سپس به یکی از میزهای آزمایشگاه بازگردید.
      </div>
    );
  }

  const stationLabels: Record<LabWorkstationId, string> = {
    registration: 'میز پذیرش و ثبت نمونه',
    prep: 'ایستگاه برش و آماده‌سازی',
    microscope: 'ایستگاه میکروسکوپ پتروگرافی',
    xrf: 'دستگاه طیف‌سنجی XRF',
    interpretation: 'رایانه تفسیر و مقایسه دو نمونه',
    storage: 'کابینت بایگانی و ارزش‌گذاری',
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* نوار شفاف علمی */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#101519] border border-white/10 rounded-md px-3 py-2 text-[11px] text-[#b9c3cb]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[#e0a854] font-semibold">ایستگاه فعال:</span>
          <span className="text-[#f2efe8] font-bold">{stationLabels[stationTab]}</span>
          <span className="text-[#69747e] mx-1">|</span>
          <span>ثبت</span>
          <span>←</span>
          <span>آماده‌سازی</span>
          <span>←</span>
          <span>میکروسکوپ / XRF</span>
          <span>←</span>
          <span>تفسیر و بایگانی</span>
        </div>
        <span className="text-[10px] text-[#98a2aa]">
          نتایج آنالیز شبیه‌سازی‌شده علمی جهت آموزش
        </span>
      </div>

      {compareMode && samples.length >= 2 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#e0a854]">مقایسه دو نمونه در رایانه تفسیر زمین‌شناسی</span>
            <button
              onClick={() => setCompareMode(false)}
              className="px-2.5 py-1 rounded bg-[#1b242c] border border-white/12 text-xs cursor-pointer"
            >
              بازگشت به ایستگاه‌ها
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <CompareCard label="نمونه اول" samples={samples} selected={activeSample} onSelect={setSelectedId} />
            <CompareCard label="نمونه دوم" samples={samples} selected={secondSample} onSelect={setCompareId} />
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-4">
          {/* فهرست نمونه‌ها */}
          <div className="space-y-2 md:col-span-1 max-h-[58vh] overflow-y-auto geo-scroll pl-1">
            {samples.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-right p-3 rounded-md border transition-colors cursor-pointer ${
                  activeSample?.id === s.id
                    ? 'bg-[#222e38] border-[#c89143]'
                    : 'bg-[#192128] border-white/10 hover:bg-[#1f2931]'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tech text-[#e0a854] font-semibold">{s.id}</span>
                  <span className={s.sold ? 'text-[#98a2aa]' : s.labAnalyzed ? 'text-[#6bd0b0]' : s.registeredInLab ? 'text-[#4ea8bf]' : 'text-[#b9c3cb]'}>
                    {s.sold ? 'فروخته‌شده' : s.labAnalyzed ? 'آنالیز شده' : s.registeredInLab ? 'ثبت‌شده' : 'خام صحرایی'}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#f2efe8] mt-1">{s.customLabel || s.rockName}</div>
                <div className="text-[11px] text-[#98a2aa]">
                  <span className="font-mono-tech">{s.outcropCode}</span> · {s.category}
                </div>
              </button>
            ))}
          </div>

          {/* محتوای ۶ ایستگاه کاری آزمایشگاه */}
          {activeSample && (
            <div className="md:col-span-2 bg-[#182026] border border-white/10 rounded-md p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <div className="text-xs text-[#e0a854]">
                    <span className="font-mono-tech">{activeSample.id}</span> · {activeSample.outcropName}
                  </div>
                  <h3 className="text-lg font-bold text-[#f5f2eb]">{activeSample.customLabel || activeSample.rockName}</h3>
                  <div className="text-[11px] text-[#98a2aa] mt-0.5 font-mono-tech" dir="ltr">
                    {activeSample.gps.lat} {activeSample.gps.lon} · {activeSample.gps.elev}m
                  </div>
                </div>
                <span className="text-[11px] text-[#6bd0b0] font-semibold">
                  {activeSample.economicClass || 'در انتظار تفسیر'}
                </span>
              </div>

              {/* تب ۶ ایستگاه */}
              <div className="flex flex-wrap gap-1 bg-[#101519] p-1 rounded border border-white/10">
                <StationTabBtn active={stationTab === 'registration'} icon={ClipboardCheck} label="ثبت نمونه" onClick={() => setStationTab('registration')} />
                <StationTabBtn active={stationTab === 'prep'} icon={Hammer} label="برش و آماده‌سازی" onClick={() => setStationTab('prep')} />
                <StationTabBtn active={stationTab === 'microscope'} icon={Microscope} label="میکروسکوپ" onClick={() => setStationTab('microscope')} />
                <StationTabBtn active={stationTab === 'xrf'} icon={FlaskConical} label="XRF" onClick={() => setStationTab('xrf')} />
                <StationTabBtn active={stationTab === 'interpretation'} icon={Columns2} label="تفسیر و مقایسه" onClick={() => setStationTab('interpretation')} />
                <StationTabBtn active={stationTab === 'storage'} icon={Archive} label="بایگانی و فروش" onClick={() => setStationTab('storage')} />
              </div>

              {stationTab === 'registration' && (
                <div className="space-y-3 text-xs">
                  <p className="text-[#b4bdc4] leading-relaxed">
                    در میز پذیرش، نمونه صحرایی را به‌صورت رسمی در سامانه آزمایشگاه زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره) ثبت کنید.
                  </p>
                  {activeSample.registeredInLab ? (
                    <div className="bg-[#13191e] border border-[#4fa287]/50 rounded p-3 text-[#6bd0b0]">
                      این نمونه با کد <span className="font-mono-tech">{activeSample.id}</span> در آزمایشگاه ثبت و آماده آماده‌سازی است.
                    </div>
                  ) : (
                    <button
                      onClick={() => onRegisterSample(activeSample.id)}
                      className="px-4 py-2.5 bg-[#4fa287] hover:bg-[#5eb79a] text-[#0e1613] font-bold rounded flex items-center gap-2 cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      ثبت رسمی نمونه در پذیرش آزمایشگاه
                    </button>
                  )}
                </div>
              )}

              {stationTab === 'prep' && (
                <div className="space-y-3 text-xs">
                  <p className="text-[#b4bdc4] leading-relaxed">
                    پیش از آنالیز عنصری یا مشاهده میکروسکوپی، نمونه را در دستگاه خردایش یا برش مقطع نازک آماده کنید.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <button
                      disabled={activeSample.prepStage === 'crushed' || activeSample.prepStage === 'thin_section'}
                      onClick={() => onPrepSample(activeSample.id, 'crushed')}
                      className="p-3 rounded-md border border-white/12 bg-[#13191e] hover:bg-[#1e2830] disabled:opacity-45 text-right cursor-pointer"
                    >
                      <div className="font-bold text-[#f2efe8]">خردایش و پودرسازی (XRF)</div>
                      <div className="text-[11px] text-[#98a2aa] mt-0.5">
                        هزینه: <span className="font-mono-tech text-[#e0a854]">$40</span>
                      </div>
                    </button>
                    <button
                      disabled={activeSample.prepStage === 'thin_section'}
                      onClick={() => onPrepSample(activeSample.id, 'thin_section')}
                      className="p-3 rounded-md border border-white/12 bg-[#13191e] hover:bg-[#1e2830] disabled:opacity-45 text-right cursor-pointer"
                    >
                      <div className="font-bold text-[#f2efe8]">برش مقطع نازک ۳۰ میکرونی</div>
                      <div className="text-[11px] text-[#98a2aa] mt-0.5">
                        هزینه: <span className="font-mono-tech text-[#e0a854]">$75</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {stationTab === 'xrf' && (
                <div className="space-y-3">
                  {!activeSample.labAnalyzed ? (
                    <div className="space-y-3">
                      <p className="text-xs text-[#b4bdc4] leading-relaxed">
                        آنالیز طیف‌سنجی <span className="ltr-tech">XRF</span> رومیزی ترکیب عناصر اصلی و فلزات اقتصادی را اندازه‌گیری می‌کند. موجودی: <span className="font-mono-tech text-[#6bd0b0]">${fundsUsd.toLocaleString()}</span>
                      </p>
                      <button
                        onClick={() => onAnalyzeSample(activeSample.id)}
                        className="px-4 py-2.5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] text-xs font-bold rounded flex items-center gap-2 cursor-pointer"
                      >
                        <FlaskConical className="w-4 h-4" />
                        اجرای آنالیز ژئوشیمیایی (<span className="font-mono-tech">$200</span>)
                      </button>
                    </div>
                  ) : (
                    activeSample.assay && (
                      <div dir="ltr" className="grid sm:grid-cols-2 gap-x-5 gap-y-2 text-xs font-mono-tech">
                        <AssayBar label="Cu (%)" value={activeSample.assay.cuPct} max={3.5} color="#4fa287" />
                        <AssayBar label="Au (g/t)" value={activeSample.assay.auPpm} max={3.0} color="#e0a854" />
                        <AssayBar label="Fe (%)" value={activeSample.assay.fePct} max={28} color="#d96a53" />
                        <AssayBar label="Ag (g/t)" value={activeSample.assay.agPpm} max={60} color="#c2c8ce" />
                        <AssayBar label="Pb (%)" value={activeSample.assay.pbPct} max={4.0} color="#7c92a6" />
                        <AssayBar label="Zn (%)" value={activeSample.assay.znPct} max={4.5} color="#8a7cb8" />
                        <AssayBar label="Mo (ppm)" value={activeSample.assay.moPpm} max={240} color="#6ba3be" />
                        <AssayBar label="SiO2 (%)" value={activeSample.assay.sio2Pct} max={95} color="#b7a78e" />
                      </div>
                    )
                  )}
                </div>
              )}

              {stationTab === 'microscope' && (
                <div className="space-y-3">
                  {!activeSample.microscopeInspected ? (
                    <button
                      onClick={() => onInspectMicroscope(activeSample.id)}
                      className="px-4 py-2.5 bg-[#4ea8bf] hover:bg-[#61bdd4] text-[#0e1619] text-xs font-bold rounded flex items-center gap-2 cursor-pointer"
                    >
                      <Microscope className="w-4 h-4" />
                      مشاهده مقطع نازک زیر میکروسکوپ (<span className="font-mono-tech">$60</span>)
                    </button>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="w-28 h-28 rounded-full border-4 border-[#2e3942] shrink-0 overflow-hidden bg-[#1a1f24]">
                        <svg viewBox="0 0 100 100" className="w-full h-full">
                          <circle cx="50" cy="50" r="50" fill="#2c3138" />
                          <polygon points="10,20 42,14 55,38 22,52" fill="#c8b99e" opacity="0.72" />
                          <polygon points="56,12 88,26 78,56 48,40" fill="#6b808c" opacity="0.7" />
                          <polygon points="18,58 52,50 60,84 26,88" fill="#a87c4f" opacity="0.65" />
                          <polygon points="62,56 90,62 82,92 56,82" fill="#4fa287" opacity="0.62" />
                          <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.28)" strokeWidth="0.6" />
                          <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.28)" strokeWidth="0.6" />
                        </svg>
                      </div>
                      <div className="flex-1 space-y-2 text-xs">
                        <div className="font-bold text-[#e0a854] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> گزارش پتروگرافی
                        </div>
                        <p className="text-[#cfd5da] leading-relaxed">
                          {activeSample.petrographyReport || activeSample.description}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {stationTab === 'interpretation' && (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => onMagneticTest(activeSample.id)}
                      className="px-3 py-1.5 bg-[#7a8f9e] hover:bg-[#91a7b7] text-[#10161a] font-bold rounded flex items-center gap-1.5 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      تست پذیرفتاری مغناطیسی
                    </button>
                    {samples.length >= 2 && (
                      <button
                        onClick={() => setCompareMode(true)}
                        className="px-3 py-1.5 bg-[#c89143] hover:bg-[#e0a854] text-[#11161a] font-bold rounded flex items-center gap-1.5 cursor-pointer"
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        مقایسه دو نمونه
                      </button>
                    )}
                  </div>
                  {activeSample.magneticTestDone && (
                    <div className="bg-[#13191e] border border-white/10 rounded p-3">
                      پذیرفتاری مغناطیسی: <span className="font-mono-tech text-[#e0a854]">{activeSample.magneticSusceptibility?.toFixed(2)} × 10⁻³ SI</span>
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] text-[#98a2aa] block mb-1">یادداشت تفسیر زمین‌شناس</label>
                    <textarea
                      rows={3}
                      value={activeSample.playerNote}
                      onChange={(e) => onUpdateSampleNote(activeSample.id, e.target.value)}
                      className="w-full bg-[#12181d] border border-white/15 rounded px-2.5 py-1.5 text-xs text-[#f2efe8] focus:outline-none focus:border-[#c89143]"
                    />
                  </div>
                </div>
              )}

              {stationTab === 'storage' && (
                <div className="space-y-3 text-xs">
                  <p className="text-[#b4bdc4] leading-relaxed">
                    نمونه‌های آنالیزشده را می‌توانید در بایگانی دانشگاه نگه دارید یا برای تأمین بودجه اکتشاف به فروش برسانید.
                  </p>
                  {activeSample.sold ? (
                    <div className="text-[#98a2aa]">این نمونه قبلاً به فروش رسیده است.</div>
                  ) : (
                    <button
                      onClick={() => onSellSample(activeSample.id)}
                      className="px-4 py-2 bg-[#4fa287] hover:bg-[#5eb89b] text-[#0e1714] rounded font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Coins className="w-4 h-4" />
                      فروش نمونه (<span className="font-mono-tech">${activeSample.estimatedValueUsd ?? 180}</span>)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CompareCard({
  label,
  samples,
  selected,
  onSelect,
}: {
  label: string;
  samples: CollectedSample[];
  selected: CollectedSample | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="bg-[#182026] border border-white/12 rounded-md p-3 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#e0a854]">{label}</span>
        <select
          value={selected?.id ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className="bg-[#101519] border border-white/15 rounded px-2 py-1 text-xs text-[#f2efe8]"
        >
          {samples.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} — {s.customLabel || s.rockName}
            </option>
          ))}
        </select>
      </div>
      {selected?.assay ? (
        <div dir="ltr" className="space-y-1.5 font-mono-tech">
          <AssayBar label="Cu (%)" value={selected.assay.cuPct} max={3.5} color="#4fa287" />
          <AssayBar label="Au (g/t)" value={selected.assay.auPpm} max={3.0} color="#e0a854" />
          <AssayBar label="Pb (%)" value={selected.assay.pbPct} max={4.0} color="#7c92a6" />
          <AssayBar label="Zn (%)" value={selected.assay.znPct} max={4.5} color="#8a7cb8" />
        </div>
      ) : (
        <div className="text-[#98a2aa] text-[11px]">برای مقایسه عنصری، ابتدا آنالیز XRF انجام دهید.</div>
      )}
    </div>
  );
}

function StationTabBtn({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof Hammer;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
        active ? 'bg-[#c89143] text-[#11161a] font-bold' : 'text-[#b9c3cb] hover:text-white'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

function AssayBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 text-[#aeb7bf]">{label}</span>
      <div className="flex-1 h-2 bg-white/10 rounded overflow-hidden">
        <div className="h-full rounded" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="w-12 text-right text-[#f2efe8]">{value < 10 ? value.toFixed(2) : value.toFixed(1)}</span>
    </div>
  );
}
