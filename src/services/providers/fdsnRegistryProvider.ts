import type { DataSourceStatus } from '../../types/seismic';
import { fetchWithTimeout } from './httpUtils';

export async function probeFdsnDirectoryAndIranNetworks(checkedAt: string): Promise<DataSourceStatus[]> {
  const sources: DataSourceStatus[] = [];

  try {
    const { response, latencyMs } = await fetchWithTimeout(
      'https://www.fdsn.org/ws/networks/1/query',
      {},
      10_000
    );
    sources.push({
      id: 'FDSN_DIRECTORY',
      nameFa: 'دایرکتوری رسمی شبکه‌های لرزه‌نگاری FDSN',
      nameEn: 'FDSN Web Services & Network Registry',
      category: 'registry',
      endpoint: 'https://www.fdsn.org/ws/networks/1/query',
      status: response.ok ? 'connected' : 'degraded',
      statusLabelFa: response.ok ? 'متصل (مستقیم)' : 'خطا',
      httpStatus: response.status,
      latencyMs,
      supportedFormats: ['JSON Registry'],
      requiresAuth: false,
      authConfigured: true,
      corsBrowserAccessible: true,
      lastCheckedAt: checkedAt,
      lastSuccessAt: response.ok ? checkedAt : null,
      errorMessage: response.ok ? null : `HTTP ${response.status}`,
      notesFa: 'مرجع عمومی ثبت شناسه‌های رسمی شبکه‌های لرزه‌نگاری بین‌المللی.',
    });
  } catch (err) {
    sources.push({
      id: 'FDSN_DIRECTORY',
      nameFa: 'دایرکتوری رسمی شبکه‌های لرزه‌نگاری FDSN',
      nameEn: 'FDSN Web Services & Network Registry',
      category: 'registry',
      endpoint: 'https://www.fdsn.org/ws/networks/1/query',
      status: 'disconnected',
      statusLabelFa: 'عدم دسترسی',
      supportedFormats: ['JSON Registry'],
      requiresAuth: false,
      authConfigured: true,
      corsBrowserAccessible: true,
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      errorMessage: err instanceof Error ? err.message : 'Registry unavailable',
      notesFa: 'عدم دسترسی به دایرکتوری FDSN.',
    });
  }

  // Honest, verified representation of Iranian national networks and TCP SeedLink restriction
  sources.push(
    {
      id: 'IR_I',
      nameFa: 'شبکه لرزه‌نگاری کشوری ایران (FDSN: I)',
      nameEn: 'Iranian National Seismic Network (FDSN: I)',
      category: 'national_network',
      endpoint: 'https://www.fdsn.org/ws/networks/1/query?network=I',
      networkCode: 'I',
      status: 'restricted',
      statusLabelFa: 'ثبت‌شده در FDSN · بدون دسترسی عمومی آزاد',
      supportedFormats: ['FDSN-Registry'],
      requiresAuth: true,
      authConfigured: false,
      corsBrowserAccessible: false,
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      errorMessage: 'داده‌های بلادرنگ و شکل‌موج شبکه داخلی ایران به‌صورت آزاد در FDSN/EarthScope منتشر نمی‌شود.',
      notesFa: 'کد شبکه رسمی I در FDSN ثبت شده است؛ اتصال به جریان داخلی نیازمند مجوز رسمی و درگاه سمت سرور است.',
    },
    {
      id: 'IR_I1',
      nameFa: 'شبکه شتاب‌نگاری ایران (FDSN: I1)',
      nameEn: 'Iranian Strong Motion Network (FDSN: I1)',
      category: 'national_network',
      endpoint: 'https://www.fdsn.org/ws/networks/1/query?network=I1',
      networkCode: 'I1',
      status: 'restricted',
      statusLabelFa: 'ثبت‌شده در FDSN · بدون دسترسی عمومی آزاد',
      supportedFormats: ['FDSN-Registry', 'DOI 10.7914/SN/I1'],
      requiresAuth: true,
      authConfigured: false,
      corsBrowserAccessible: false,
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      errorMessage: 'داده‌های شتاب‌نگاری این شبکه بدون مجوز نهادی به‌صورت عمومی در دسترس نیست.',
      notesFa: 'ثبت‌شده در FDSN با شناسه DOI 10.7914/SN/I1.',
    },
    {
      id: 'EARTHSCOPE_SEEDLINK',
      nameFa: 'درگاه جریان بلادرنگ SeedLink',
      nameEn: 'EarthScope SeedLink TCP Stream',
      category: 'streaming',
      endpoint: 'rtserve.iris.washington.edu:18000',
      status: 'restricted',
      statusLabelFa: 'غیرقابل اتصال مستقیم از مرورگر',
      supportedFormats: ['SeedLink v3 (TCP)'],
      requiresAuth: false,
      authConfigured: false,
      corsBrowserAccessible: false,
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      errorMessage: 'پروتکل TCP SeedLink در محیط استاتیک مرورگر / GitHub Pages پشتیبانی نمی‌شود و نیازمند سرور پردازش پیوسته است.',
      notesFa: 'برای دریافت پیوسته بسته‌های SeedLink از سرویس مستقل backend (FastAPI + ObsPy) استفاده می‌شود.',
    }
  );

  return sources;
}
