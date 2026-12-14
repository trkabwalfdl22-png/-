# معماری سیستم SEISMO IRAN

## ۱. جداسازی لایه‌ها
1. **Frontend (`src/`, مستقل و سازگار با GitHub Pages):** اپلیکیشن React + TypeScript + Vite با پشتیبانی کامل PWA، نقشه **Leaflet + OpenStreetMap**، دریافت مستقیم داده‌های عمومی USGS و EarthScope در مرورگر، و رمزگشای باینری miniSEED سمت مرورگر (`src/utils/browserMseedParser.ts`) بدون نیاز به هیچ کلید API یا سرور اجباری.
2. **Optional Live Gateway (`server.ts` + `server/`):** سرور اختیاری Express + WebSocket (`ws`) بر روی پورت `3000` برای محیط‌های سرورمحور جهت تجمیع فراداده و آزمایش درگاه TCP SeedLink.
3. **Optional Continuous Processing Backend (`backend/`):** سرویس مستقل اختیاری FastAPI مجهز به **ObsPy**، **NumPy**، **SciPy** و **Scikit-learn** برای اتصال مداوم به جریان‌های SeedLink، فیلتر میان‌گذر، آشکارسازی چندایستگاهی موج P، مکان‌یابی اولیه، برآورد بزرگا و محاسبه زمان رسیدن موج S.
4. **Client-Side Persistence & Cache (`src/services/clientStorage.ts`):** نگهداری تنظیمات غیرحساس کاربر در `localStorage` و کش شفاف داده‌های اخیر و لایه‌های GeoJSON در `IndexedDB` (با معماری ماژولار و سازگار با اتصال آتی سرور بدون نیاز به پایگاه داده خارجی).

## ۲. جریان پردازش هشدار سریع چندایستگاهی (EEW)
1. **Ingest:** دریافت بسته‌های بلادرنگ miniSEED از ایستگاه‌های مجاز.
2. **Preprocess & P-Pick:** حذف DC، فیلتر میان‌گذر `1–15 Hz` و اجرای `classic_sta_lta`.
3. **Coincidence & Noise Rejection:** هم‌بستگی زمانی در حداقل ۳ ایستگاه هم‌جوار و امتیازدهی طبقه‌بند یادگیری ماشین (`MLPhaseClassifier`).
4. **Preliminary Source Estimation:** محاسبه کانون اولیه با اختلاف زمان رسیدن موج P و برآورد بزرگا.
5. **S-Wave Warning:** محاسبه زمان رسیدن موج مخرب S با نسبت سرعت $V_p / V_s$ و ارسال هشدار برای نواحی جغرافیایی متأثر.
