# مستندات منابع داده لرزه‌نگاری (Data Sources)

| شناسه | نام سرویس | نشانی / کد شبکه | وضعیت دسترسی عمومی |
| :--- | :--- | :--- | :--- |
| `USGS_FEED` | خوراک ۲۴ ساعته USGS | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson` | باز (GeoJSON) |
| `USGS_EVENT` | سرویس رویداد FDSNWS USGS | `https://earthquake.usgs.gov/fdsnws/event/1/query` | باز (GeoJSON / QuakeML) |
| `EARTHSCOPE_STATION` | فراداده ایستگاه‌های EarthScope | `https://service.earthscope.org/fdsnws/station/1/query` | باز (StationXML / Text) |
| `EARTHSCOPE_WAVEFORM` | سرویس شکل‌موج EarthScope | `https://service.earthscope.org/fdsnws/dataselect/1/query` | باز برای ایستگاه‌های مجاز (miniSEED) |
| `FDSN_DIRECTORY` | دایرکتوری رسمی شبکه‌های FDSN | `https://www.fdsn.org/ws/networks/1/query` | باز (JSON) |
| `EARTHSCOPE_SEEDLINK` | درگاه جریان بلادرنگ SeedLink | `rtserve.iris.washington.edu:18000` | وابسته به دسترسی TCP پورت ۱۸۰۰۰ |
| `IR_I` | شبکه لرزه‌نگاری کشوری ایران | کد شبکه FDSN: `I` | ثبت‌شده در FDSN؛ بدون دسترسی آزاد بلادرنگ |
| `IR_I1` | شبکه شتاب‌نگاری ایران | کد شبکه FDSN: `I1` (DOI: `10.7914/SN/I1`) | ثبت‌شده در FDSN؛ نیازمند درگاه مجاز نهادی |
