# مستندات رابط‌های برنامه‌نویسی (REST & WebSocket API)

توجه: رابط کاربری وب به‌صورت پیش‌فرض از سرویس‌های عمومی بدون کلید (USGS و EarthScope) مستقیماً در مرورگر استفاده می‌کند و برای استقرار روی GitHub Pages نیازی به سرور واسط ندارد. در صورت اجرای سرور توسعه `server.ts` یا `backend/`، مسیرهای زیر نیز فعال هستند:

## REST Endpoints

- `GET /api/health` — بررسی سلامت سرویس
- `GET /api/dashboard` — دریافت شاخص‌های تجمیعی داشبورد، وضعیت همه منابع داده و وضعیت موتور EEW
- `GET /api/sources` — فهرست و وضعیت زنده تمامی منابع داده
- `POST /api/sources/refresh` — آزمون مجدد تمامی درگاه‌ها و بروزرسانی کش
- `GET /api/events?window=1h|24h|7d|30d&minMag=&maxDepth=&province=` — جستجوی رخدادهای لرزه‌ای در محدوده ایران
- `GET /api/stations` — فهرست ایستگاه‌های کشف‌شده به همراه مختصات، ارتفاع و کانال‌ها
- `GET /api/waveform?network=II&station=UOSS&channel=BHZ&location=00&durationSec=120&endOffsetMinutes=60` — دریافت و تحلیل شکل‌موج واقعی miniSEED و محاسبه STA/LTA و طیف DFT
- `GET /api/eew/status` — وضعیت فعلی موتور هشدار سریع چندایستگاهی
- `POST /api/eew/travel-time` — محاسبه زمان رسیدن موج P و S بر اساس فاصله رومرکزی و عمق
- `GET /api/notifications/config` — بررسی پشتیبانی اعلان مرورگر
- `POST /api/notifications/subscribe` — ثبت ترجیحات منطقه جغرافیایی هشدار مرورگر

## WebSocket Endpoint

- `WS /ws/telemetry` — ارسال رویدادهای `telemetry:init`، `telemetry:update` و `telemetry:refresh`
