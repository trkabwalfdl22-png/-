# SEISMO IRAN — سامانه هوشمند پایش و هشدار سریع زمین‌لرزه ایران

**سازمان رسمی:** انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)  
**English Organization:** Geological Sciences Student Association — Imam Khomeini International University (IKIU)

---

## معرفی پروژه

**SEISMO IRAN** یک پلتفرم ماژولار، علمی و مبتنی بر داده‌های واقعی برای پایش برخط زمین‌لرزه‌های فلات ایران، کشف خودکار ایستگاه‌های لرزه‌نگاری FDSN، تحلیل شکل‌موج‌های باینری miniSEED با الگوریتم‌های پردازش سیگنال (STA/LTA و طیف فرکانسی)، و معماری موتور هشدار سریع چندایستگاهی موج P است.

**این سامانه بدون نیاز به هیچ‌گونه کلید API، توکن دسترسی یا فایل `.env` به‌صورت کامل اجرا می‌شود و مستقیماً روی GitHub Pages قابل استقرار است.**

### ویژگی‌های کلیدی پیاده‌سازی‌شده
- **داشبورد فرماندهی علمی (RTL / فارسی با فونت Vazirmatn و اعداد Tabular)**
- **نقشه تعاملی لرزه‌ای ایران (Leaflet + OpenStreetMap):** نمایش رومرکز زلزله‌ها بر اساس بزرگا و عمق، ایستگاه‌های لرزه‌نگاری کشف‌شده، لایه پایه تیره علمی / استاندارد OSM / توپوگرافی، فیلترهای جغرافیایی و زمانی، و بارگذاری لایه GIS معتبر گسل‌های فعال (تنها در صورت ارائه GeoJSON تأییدشده).
- **مدیریت متمرکز منابع داده عمومی:** پایش وضعیت واقعی اتصال USGS GeoJSON Feed، USGS FDSN Event Service، EarthScope Station/Dataselect، دایرکتوری FDSN و ثبت صادقانه وضعیت شبکه‌های ملی ایران (`I` و `I1`) بدون هیچ‌گونه داده‌سازی.
- **حالت مستقل مرورگر (GitHub Pages Ready):** دریافت مستقیم داده‌های عمومی USGS/EarthScope از مرورگر، رمزگشایی باینری miniSEED درون مرورگر و نگهداری تنظیمات و کش محلی در `IndexedDB` / `localStorage` با برچسب شفاف در زمان اختلال شبکه، بدون نیاز به هیچ پایگاه داده خارجی.
- **کاوشگر ایستگاه‌ها و رخدادها:** جستجو و فیلتر بازه‌های زمانی ۱ ساعته، ۲۴ ساعته، ۷ روزه و ۳۰ روزه، بزرگا، عمق و استان.
- **تحلیل علمی شکل‌موج (Plotly.js + رمزگشای miniSEED):** دریافت داده‌های واقعی Steim-1/Steim-2 از EarthScope Dataselect و رسم سری زمانی، تابع مشخصه STA/LTA و طیف فرکانسی DFT.
- **معماری موتور هشدار سریع چندایستگاهی و PWA:** معماری ماژولار محاسبه زمان رسیدن موج P و S، اعلان‌های بومی مرورگر و قابلیت اتصال اختیاری به سرویس پردازش سیگنال FastAPI/ObsPy.

---

## ساختار مخزن

```text
├── src/                      # رابط کاربری React + TypeScript + Leaflet + Plotly.js
├── src/services/             # لایه ماژولار دریافت مستقیم داده‌های عمومی و کش IndexedDB/localStorage
├── server.ts                 # درگاه زنده اختیاری Node/Express + WebSocket برای توسعه محلی
├── server/                   # ماژول‌های TypeScript دریافت FDSN/USGS، رمزگشای miniSEED و STA/LTA
├── backend/                  # سرویس مستقل اختیاری و بدون پایگاه داده Python FastAPI + ObsPy
├── public/                   # آیکون‌های PWA و پوشه بارگذاری لوگوهای رسمی (/public/logos/)
├── docs/                     # مستندات معماری، منابع داده و API
└── .github/workflows/        # استقرار خودکار در GitHub Pages
```

---

## راه‌اندازی محلی (بدون نیاز به هیچ کلید API یا فایل `.env`)

### اجرای سریع فرانت‌اند (حالت ایستا / GitHub Pages)
```bash
git clone <YOUR_REPO_URL>
cd seismo-iran
npm install
npm run build
npm run preview
```

### اجرای کامل با سرور توسعه محلی
```bash
npm install
npm run dev
```
سپس نشانی `http://localhost:3000` را در مرورگر باز کنید.

> **لوگوهای رسمی:** فایل‌های اصلی لوگوی دانشگاه و انجمن علمی را در مسیر `public/logos/ikiu-logo.png` و `public/logos/geology-association-logo.png` قرار دهید.

---

## استقرار در GitHub Pages (بدون پایگاه داده و بدون سرور اجباری)
- وب‌سایت ایستا (`npm run build` -> `dist/`) به‌صورت کامل از طریق گردش‌کار `.github/workflows/deploy-pages.yml` روی **GitHub Pages** اجرا می‌شود و تمامی صفحات، نقشه Leaflet/OSM، داده‌های USGS/EarthScope، نمودارهای شکل‌موج و ذخیره تنظیمات در `IndexedDB` / `localStorage` بدون نیاز به پایگاه داده خارجی، سرور یا کلید API کار می‌کنند.
- برای پردازش پیوسته جریان‌های TCP/SeedLink در آینده می‌توان سرویس بدون پایگاه داده `backend/` (Python FastAPI + ObsPy) را به‌صورت مجزا اجرا کرد (`uvicorn app.main:app --host 0.0.0.0 --port 8000`).
