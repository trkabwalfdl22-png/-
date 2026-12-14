export function formatPersianDateTime(iso: string | null | undefined): string {
  if (!iso) return 'نامشخص';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'نامشخص';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Tehran',
  }).format(d);
}

export function formatUtcTime(iso: string | null | undefined): string {
  if (!iso) return '--:--:-- UTC';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--:-- UTC';
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function getMagnitudeStyle(mag: number): {
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  labelFa: string;
} {
  if (mag >= 6.0) {
    return {
      color: '#DC2626',
      bgClass: 'bg-red-50',
      textClass: 'text-red-700',
      borderClass: 'border-red-200',
      labelFa: 'بسیار شدید',
    };
  }
  if (mag >= 5.0) {
    return {
      color: '#EA580C',
      bgClass: 'bg-orange-50',
      textClass: 'text-orange-700',
      borderClass: 'border-orange-200',
      labelFa: 'قوی',
    };
  }
  if (mag >= 4.0) {
    return {
      color: '#D97706',
      bgClass: 'bg-amber-50',
      textClass: 'text-amber-700',
      borderClass: 'border-amber-200',
      labelFa: 'متوسط',
    };
  }
  if (mag >= 3.0) {
    return {
      color: '#0284C7',
      bgClass: 'bg-sky-50',
      textClass: 'text-sky-700',
      borderClass: 'border-sky-200',
      labelFa: 'خفیف',
    };
  }
  return {
    color: '#0D9488',
    bgClass: 'bg-teal-50',
    textClass: 'text-teal-700',
    borderClass: 'border-teal-200',
    labelFa: 'خردلرزه',
  };
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
