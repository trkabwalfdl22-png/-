import React from 'react';
import { BookOpen, Database, Layers, Server, ShieldCheck } from 'lucide-react';
import type { DataSourceStatus } from '../types/seismic';

interface AboutProjectProps {
  sources: DataSourceStatus[];
}

export const AboutProject: React.FC<AboutProjectProps> = ({ sources }) => {
  return (
    <div className="space-y-6 animate-view-enter">
      <section className="seismic-panel rounded-2xl p-6 sm:p-8 space-y-4 bg-gradient-to-l from-white via-[#F8FBFF] to-[#EEF5FF]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-blue-200/80 bg-white p-1 shadow-xs flex items-center justify-center overflow-hidden">
              <img
                src="./assets/aistudio/file_00000000ade48243ae2da240a61a948d_06e1e4e2.png"
                alt="لوگوی رسمی دانشگاه بین‌المللی امام خمینی (ره)"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-blue-200/80 bg-white p-1 shadow-xs flex items-center justify-center overflow-hidden">
              <img
                src="./assets/aistudio/file_00000000328081f4a41ba5a0888c08e9_72f02371.webp"
                alt="لوگوی رسمی انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="space-y-1.5 min-w-0">
            <span className="font-mono-tech text-xs font-semibold text-sky-700">
              لرزه‌نگار ایران · SEISMO IRAN · IKIU GEOLOGICAL SCIENCES
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B1B36]">
              لرزه‌نگار ایران (SEISMO IRAN)
            </h2>
            <p className="text-sm font-medium text-blue-800">
              سامانه هوشمند پایش، تحلیل خطر و هشدار سریع لرزه‌ای · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-4xl">
          «لرزه‌نگار ایران» (SEISMO IRAN) یک پلتفرم علمی متن‌باز با معماری ماژولار است که در قالب پروژه علمی–تخصصی انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره) برای پایش ایستگاه‌های لرزه‌نگاری فلات ایران، تحلیل آماری و ارزیابی خطر لرزه‌ای (گوتنبرگ–ریشتر، انرژی تابشی، ژرفای کانونی، قانون اموری و مقایسه تاریخی)، تحلیل شکل‌موج‌های واقعی miniSEED، نمایش ۲بعدی و سه‌بعدی و چارچوب شبیه‌سازی هشدار سریع موج P/S توسعه یافته است. لرزه‌نگار ایران به‌صورت کامل بر پایه سرویس‌های عمومی بدون نیاز به کلید API (USGS، EarthScope، FDSN و OpenStreetMap + Leaflet) اجرا می‌شود و بدون نیاز به سرور یا متغیر محیطی قابل استقرار است.
        </p>
      </section>

      {/* Architecture Layers */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <Layers className="w-4 h-4 text-blue-700" />
            <span>رابط کاربری مستقل (GitHub Pages)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            React 19، TypeScript، Tailwind CSS راست‌به‌چپ با فونت Vazirmatn، نقشه Leaflet + OpenStreetMap، نمایش سه‌بعدی Three.js، نمودارهای Plotly.js و رمزگشای miniSEED درون مرورگر.
          </p>
        </div>

        <div className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <Server className="w-4 h-4 text-teal-600" />
            <span>سرویس پردازش اختیاری (Backend)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            درگاه Express + WebSocket برای محیط توسعه و سرویس مستقل Python FastAPI + ObsPy + NumPy + SciPy + Scikit-learn برای جریان‌های پیوسته SeedLink.
          </p>
        </div>

        <div className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <Database className="w-4 h-4 text-sky-600" />
            <span>ذخیره‌سازی محلی مرورگر (IndexedDB)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            ذخیره تنظیمات کاربر، لایه‌های گسل GeoJSON بارگذاری‌شده و کش شفاف داده‌های اخیر درون مرورگر، بدون نیاز به سرور پایگاه داده خارجی.
          </p>
        </div>

        <div className="seismic-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>بدون کلید API و کاملاً شفاف</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            عدم نیاز به هیچ‌گونه کلید پولی، توکن دسترسی یا متغیر محیطی اجباری؛ نمایش صادقانه وضعیت دسترسی شبکه‌ها و داده‌های کش‌شده.
          </p>
        </div>
      </div>

      {/* Project Identity & Institutional Profile */}
      <section className="seismic-panel rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0B1B36]">
            معرفی پروژه و تیم توسعه · لرزه‌نگار ایران (SEISMO IRAN)
          </h3>
          <span className="font-mono-tech text-[11px] font-semibold text-blue-700" dir="ltr">
            لرزه‌نگار ایران | SEISMO IRAN
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
          <div className="rounded-xl bg-[#F4F8FF] border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-[#0B1B36]">نام رسمی سامانه</div>
            <p>لرزه‌نگار ایران (نام انگلیسی: SEISMO IRAN)</p>
          </div>
          <div className="rounded-xl bg-[#F4F8FF] border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-[#0B1B36]">نهاد علمی و توسعه‌دهنده</div>
            <p>انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره) — IKIU Geological Sciences</p>
          </div>
          <div className="rounded-xl bg-[#F4F8FF] border border-blue-100 p-4 space-y-1">
            <div className="font-bold text-[#0B1B36]">دامنه علمی پروژه</div>
            <p>ژئوفیزیک و لرزه‌شناسی مهندسی، تحلیل خطر فلات ایران، پایش پس‌لرزه‌ها و مصورسازی سه‌بعدی</p>
          </div>
        </div>
      </section>

      {/* Configured Data Sources Reference */}
      <section className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
          <BookOpen className="w-4 h-4 text-blue-700" />
          <span>سرویس‌های لرزه‌نگاری عمومی و ثبت‌شده</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sources.map((src) => (
            <div key={src.id} className="rounded-xl bg-[#F4F8FF] border border-blue-100 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0B1B36]">{src.nameFa}</span>
                <span className="font-mono-tech text-[10px] font-semibold text-blue-700">{src.id}</span>
              </div>
              <div className="font-mono-tech text-[11px] text-slate-500 truncate" dir="ltr">
                {src.endpoint}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{src.notesFa}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
