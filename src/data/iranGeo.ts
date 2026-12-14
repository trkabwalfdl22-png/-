// Approximate national outline of Iran [longitude, latitude] for scientific geospatial framing
export const IRAN_BORDER_COORDS: Array<[number, number]> = [
  [44.1, 39.38], [44.78, 39.71], [45.45, 38.92], [46.5, 38.9], [47.4, 39.42],
  [48.05, 39.66], [48.62, 38.88], [48.88, 38.4], [49.02, 37.6], [49.95, 37.38],
  [51.4, 36.7], [53.2, 36.85], [53.92, 37.1], [54.0, 37.55], [55.3, 38.0],
  [56.4, 38.05], [57.3, 37.85], [58.4, 37.6], [59.7, 37.1], [61.2, 36.55],
  [61.18, 35.62], [60.6, 34.4], [60.85, 33.4], [60.9, 31.4], [61.78, 30.85],
  [61.7, 29.8], [62.9, 28.4], [63.28, 27.15], [62.2, 26.2], [61.5, 25.15],
  [59.8, 25.4], [57.8, 25.65], [57.05, 26.6], [56.3, 27.18], [55.1, 26.65],
  [53.4, 26.85], [52.1, 27.8], [50.85, 28.9], [50.15, 29.95], [49.1, 30.2],
  [48.55, 29.95], [48.0, 30.5], [47.7, 31.0], [47.65, 32.3], [46.15, 33.15],
  [45.55, 33.9], [45.65, 34.8], [46.1, 35.4], [45.8, 36.1], [44.8, 37.25],
  [44.3, 38.2], [44.1, 39.38],
];

export interface IranReferenceCity {
  nameFa: string;
  nameEn: string;
  lat: number;
  lon: number;
  provinceFa: string;
}

export const IRAN_REFERENCE_CITIES: IranReferenceCity[] = [
  { nameFa: 'تهران', nameEn: 'Tehran', lat: 35.6892, lon: 51.389, provinceFa: 'تهران' },
  { nameFa: 'قزوین', nameEn: 'Qazvin', lat: 36.2688, lon: 50.0041, provinceFa: 'قزوین' },
  { nameFa: 'تبریز', nameEn: 'Tabriz', lat: 38.0962, lon: 46.2738, provinceFa: 'آذربایجان شرقی' },
  { nameFa: 'مشهد', nameEn: 'Mashhad', lat: 36.2605, lon: 59.6168, provinceFa: 'خراسان رضوی' },
  { nameFa: 'اصفهان', nameEn: 'Isfahan', lat: 32.6539, lon: 51.666, provinceFa: 'اصفهان' },
  { nameFa: 'شیراز', nameEn: 'Shiraz', lat: 29.5918, lon: 52.5837, provinceFa: 'فارس' },
  { nameFa: 'اهواز', nameEn: 'Ahvaz', lat: 31.3183, lon: 48.6706, provinceFa: 'خوزستان' },
  { nameFa: 'کرمانشاه', nameEn: 'Kermanshah', lat: 34.3142, lon: 47.065, provinceFa: 'کرمانشاه' },
  { nameFa: 'کرمان', nameEn: 'Kerman', lat: 30.2839, lon: 57.0834, provinceFa: 'کرمان' },
  { nameFa: 'بندرعباس', nameEn: 'Bandar Abbas', lat: 27.1832, lon: 56.2666, provinceFa: 'هرمزگان' },
  { nameFa: 'زاهدان', nameEn: 'Zahedan', lat: 29.4963, lon: 60.8629, provinceFa: 'سیستان و بلوچستان' },
  { nameFa: 'رشت', nameEn: 'Rasht', lat: 37.2808, lon: 49.5832, provinceFa: 'گیلان' },
  { nameFa: 'یزد', nameEn: 'Yazd', lat: 31.8974, lon: 54.3569, provinceFa: 'یزد' },
  { nameFa: 'همدان', nameEn: 'Hamadan', lat: 34.7989, lon: 48.515, provinceFa: 'همدان' },
];

export const IRAN_PROVINCES: string[] = [
  'تهران',
  'البرز',
  'قزوین',
  'آذربایجان شرقی',
  'آذربایجان غربی',
  'اردبیل',
  'گیلان',
  'مازندران',
  'گلستان',
  'خراسان رضوی',
  'خراسان شمالی',
  'خراسان جنوبی',
  'سمنان',
  'قم',
  'مرکزی',
  'همدان',
  'زنجان',
  'کردستان',
  'کرمانشاه',
  'ایلام',
  'لرستان',
  'خوزستان',
  'چهارمحال و بختیاری',
  'اصفهان',
  'یزد',
  'فارس',
  'بوشهر',
  'کهگیلویه و بویراحمد',
  'هرمزگان',
  'کرمان',
  'سیستان و بلوچستان',
  'منطقه مرزی / پیرامونی',
];
