export interface IranCityRecord {
  id: string;
  nameFa: string;
  nameEn: string;
  provinceFa: string;
  countyFa: string;
  lat: number;
  lon: number;
  populationApprox?: number;
  hazardNoteFa: string;
}

export const IRAN_CITIES_DATABASE: IranCityRecord[] = [
  // Tehran Province
  { id: 'tehran', nameFa: 'تهران', nameEn: 'Tehran', provinceFa: 'تهران', countyFa: 'تهران', lat: 35.6892, lon: 51.3890, hazardNoteFa: 'مجاورت با گسل‌های شمال تهران و مشاء؛ سابقه لرزه‌خیزی تاریخی بالا' },
  { id: 'shemiranat', nameFa: 'شمیرانات', nameEn: 'Shemiranat', provinceFa: 'تهران', countyFa: 'شمیرانات', lat: 35.8150, lon: 51.4340, hazardNoteFa: 'واقع در دامنه‌های جنوبی البرز مرکزی و پهنه گسل شمال تهران' },
  { id: 'rey', nameFa: 'ری', nameEn: 'Rey', provinceFa: 'تهران', countyFa: 'ری', lat: 35.5975, lon: 51.4420, hazardNoteFa: 'منطقه آبرفتی متراکم با سابقه زلزله مخرب تاریخی ری (سال ۲۳۷ هجری)' },
  { id: 'damavand', nameFa: 'دماوند', nameEn: 'Damavand', provinceFa: 'تهران', countyFa: 'دماوند', lat: 35.7153, lon: 52.0650, hazardNoteFa: 'تقاطع گسل مشا با گسل‌های فرعی منطقه آتشفشانی دماوند' },
  { id: 'varamin', nameFa: 'ورامین', nameEn: 'Varamin', provinceFa: 'تهران', countyFa: 'ورامین', lat: 35.3242, lon: 51.6480, hazardNoteFa: 'دشت آبرفتی جنوب تهران در حاشیه گسل پیشوا' },
  { id: 'shahriar', nameFa: 'شهریار', nameEn: 'Shahriar', provinceFa: 'تهران', countyFa: 'شهریار', lat: 35.6578, lon: 51.0430, hazardNoteFa: 'آبرفت ضخیم متراکم؛ تحت تأثیر گسل‌های غرب استان تهران' },
  { id: 'eslamshahr', nameFa: 'اسلام‌شهر', nameEn: 'Eslamshahr', provinceFa: 'تهران', countyFa: 'اسلام‌شهر', lat: 35.5531, lon: 51.2294, hazardNoteFa: 'منطقه پرجمعیت آبرفتی جنوب‌غرب تهران' },

  // Alborz Province
  { id: 'karaj', nameFa: 'کرج', nameEn: 'Karaj', provinceFa: 'البرز', countyFa: 'کرج', lat: 35.8400, lon: 50.9391, hazardNoteFa: 'مجاورت با امتداد غربی گسل شمال تهران و گسل اشتهارد' },
  { id: 'hashtgerd', nameFa: 'هشتگرد', nameEn: 'Hashtgerd', provinceFa: 'البرز', countyFa: 'ساوجبلاغ', lat: 35.9556, lon: 50.6811, hazardNoteFa: 'دشت مهستان در زون انتقالی البرز و ایران مرکزی' },
  { id: 'nazarabad', nameFa: 'نظرآباد', nameEn: 'Nazarabad', provinceFa: 'البرز', countyFa: 'نظرآباد', lat: 35.9525, lon: 50.6064, hazardNoteFa: 'منطقه دشت با پتانسیل لرزه‌خیزی ناشی از گسل‌های پنهان' },

  // Qazvin Province
  { id: 'qazvin', nameFa: 'قزوین', nameEn: 'Qazvin', provinceFa: 'قزوین', countyFa: 'قزوین', lat: 36.2688, lon: 50.0041, hazardNoteFa: 'نزدیک به زون گسلی ابیک-بوئین زهرا و سابقه زمین‌لرزه ۱۳۴۱ بوئین‌زهرا' },
  { id: 'takestan', nameFa: 'تاکستان', nameEn: 'Takestan', provinceFa: 'قزوین', countyFa: 'تاکستان', lat: 35.7725, lon: 50.6989, hazardNoteFa: 'دشت قزوین؛ تحت تأثیر گسل‌های فعال جنوب استان' },
  { id: 'bouinzahra', nameFa: 'بوئین‌زهرا', nameEn: 'Buin Zahra', provinceFa: 'قزوین', countyFa: 'بوئین‌زهرا', lat: 35.7594, lon: 50.0381, hazardNoteFa: 'یکی از لرزه‌خیزترین پهنه‌های استان قزوین با گسل‌های پنهان فعال' },
  { id: 'abyek', nameFa: 'آبیک', nameEn: 'Abyek', provinceFa: 'قزوین', countyFa: 'آبیک', lat: 36.0453, lon: 50.5186, hazardNoteFa: 'حاشیه بزرگراه و دامنه‌های جنوبی البرز غربی' },

  // East Azerbaijan
  { id: 'tabriz', nameFa: 'تبریز', nameEn: 'Tabriz', provinceFa: 'آذربایجان شرقی', countyFa: 'تبریز', lat: 38.0962, lon: 46.2738, hazardNoteFa: 'بسیار خطرخیز؛ واقع در امتداد گسل بزرگ و فعال شمال تبریز (NTF)' },
  { id: 'maragheh', nameFa: 'مراغه', nameEn: 'Maragheh', provinceFa: 'آذربایجان شرقی', countyFa: 'مراغه', lat: 37.3875, lon: 46.2411, hazardNoteFa: 'مجاورت با توده‌های آتشفشانی سهند و گسل‌های حوضه دریاچه ارومیه' },
  { id: 'marand', nameFa: 'مرند', nameEn: 'Marand', provinceFa: 'آذربایجان شرقی', countyFa: 'مرند', lat: 38.4328, lon: 45.7758, hazardNoteFa: 'شمال استان؛ متأثر از سیستم گسلی میشو و مرند' },
  { id: 'mianeh', nameFa: 'میانه', nameEn: 'Mianeh', provinceFa: 'آذربایجان شرقی', countyFa: 'میانه', lat: 37.4208, lon: 47.7089, hazardNoteFa: 'منطقه کوهستانی با سابقه لرزه‌خیزی متوسط تا بالا' },
  { id: 'ahar', nameFa: 'اهر', nameEn: 'Ahar', provinceFa: 'آذربایجان شرقی', countyFa: 'اهر', lat: 38.4795, lon: 47.0673, hazardNoteFa: 'منطقه ارسباران؛ سابقه زلزله مرداد ۱۳۹۱ ورزقان و اهر' },

  // West Azerbaijan
  { id: 'urmia', nameFa: 'ارومیه', nameEn: 'Urmia', provinceFa: 'آذربایجان غربی', countyFa: 'ارومیه', lat: 37.5527, lon: 45.0760, hazardNoteFa: 'حوضه دریاچه ارومیه؛ تحت تأثیر گسل‌های غرب حوضه و مرز ترکیه' },
  { id: 'khoy', nameFa: 'خوی', nameEn: 'Khoy', provinceFa: 'آذربایجان غربی', countyFa: 'خوی', lat: 38.5516, lon: 44.9515, hazardNoteFa: 'منطقه لرزه‌خیز شمال‌غرب؛ سابقه زلزله دی‌ماه ۱۴۰۱ خوی' },
  { id: 'mahabad', nameFa: 'مهاباد', nameEn: 'Mahabad', provinceFa: 'آذربایجان غربی', countyFa: 'مهاباد', lat: 36.7631, lon: 45.7222, hazardNoteFa: 'مکوه‌کوهستان‌های زاگرس شمالی' },
  { id: 'bukan', nameFa: 'بوکان', nameEn: 'Bukan', provinceFa: 'آذربایجان غربی', countyFa: 'بوکان', lat: 36.5222, lon: 46.2167, hazardNoteFa: 'جنوب حوضه دریاچه ارومیه و زاگرس ساختاری' },

  // Isfahan Province
  { id: 'isfahan', nameFa: 'اصفهان', nameEn: 'Isfahan', provinceFa: 'اصفهان', countyFa: 'اصفهان', lat: 32.6539, lon: 51.6660, hazardNoteFa: 'پایداری نسبی نسبی بلوک ایران مرکزی؛ لرزه‌خیزی کمتر نسبت به زاگرس اما دارای گسل‌های خفته زفره' },
  { id: 'kashan', nameFa: 'کشان', nameEn: 'Kashan', provinceFa: 'اصفهان', countyFa: 'کاشان', lat: 33.9850, lon: 51.4424, hazardNoteFa: 'حاشیه کویر مرکزی و دامنه‌های شرقی کرکس؛ گسل‌های نطنز و کاشان' },
  { id: 'najafabad', nameFa: 'نجف‌آباد', nameEn: 'Najafabad', provinceFa: 'اصفهان', countyFa: 'نجف‌آباد', lat: 32.6375, lon: 51.3650, hazardNoteFa: 'غرب اصفهان؛ تحت تأثیر گسل‌های درونه و کویر' },
  { id: 'shahreza', nameFa: 'شهرضا', nameEn: 'Shahreza', provinceFa: 'اصفهان', countyFa: 'شهرضا', lat: 32.0069, lon: 51.8706, hazardNoteFa: 'زون انتقالی اصفهان و شمال زاگرس' },

  // Fars Province
  { id: 'shiraz', nameFa: 'شیراز', nameEn: 'Shiraz', provinceFa: 'فارس', countyFa: 'فارس', lat: 29.5918, lon: 52.5837, hazardNoteFa: 'زون چین‌خورده-رانده زاگرس؛ مجاورت با گسل‌های سبزواران و دشت ارژن' },
  { id: 'marvdasht', nameFa: 'مرودشت', nameEn: 'Marvdasht', provinceFa: 'فارس', countyFa: 'مرودشت', lat: 29.8827, lon: 52.8003, hazardNoteFa: 'دشت کر; زاگرس ساختاری' },
  { id: 'jahrom', nameFa: 'جهرم', nameEn: 'Jahrom', provinceFa: 'فارس', countyFa: 'جهرم', lat: 28.5000, lon: 53.5583, hazardNoteFa: 'زاگرس جنوبی با لرزه‌خیزی پیوسته کم‌عمق' },
  { id: 'fasa', nameFa: 'فسا', nameEn: 'Fasa', provinceFa: 'فارس', countyFa: 'فسا', lat: 28.9386, lon: 53.6478, hazardNoteFa: 'کمربند چین‌خورده زاگرس' },
  { id: 'kazerun', nameFa: 'کازرون', nameEn: 'Kazerun', provinceFa: 'فارس', countyFa: 'کازرون', lat: 29.6192, lon: 51.6567, hazardNoteFa: 'در تقاطع با گسل امتدادلغز بسیار مهم کازرون' },

  // Khorasan Razavi
  { id: 'mashhad', nameFa: 'مشهد', nameEn: 'Mashhad', provinceFa: 'خراسان رضوی', countyFa: 'مشهد', lat: 36.2605, lon: 59.6168, hazardNoteFa: 'مجاورت با سیستم گسلیال کشف‌رود و کپه‌داغ' },
  { id: 'neyshabur', nameFa: 'نیشابور', nameEn: 'Neyshabur', provinceFa: 'خراسان رضوی', countyFa: 'نیشابور', lat: 36.2133, lon: 58.7958, hazardNoteFa: 'سابقه زلزله‌های فاجعه‌بار تاریخی (زلزله‌های بزرگ نیشابور در قرون وسطی)' },
  { id: 'sabzevar', nameFa: 'سبزوار', nameEn: 'Sabzevar', provinceFa: 'خراسان رضوی', countyFa: 'سبزوار', lat: 36.2125, lon: 57.6819, hazardNoteFa: 'زون ساختاری سبزوار و گسل‌های درونه' },
  { id: 'torbathydarieh', nameFa: 'تربت حیدریه', nameEn: 'Torbat-e Heydarieh', provinceFa: 'خراسان رضوی', countyFa: 'تربت حیدریه', lat: 35.2753, lon: 59.2211, hazardNoteFa: 'جنوب مشهد؛ لرزه‌خیزی مرتبط با گسل‌های درونه و درود' },

  // Khuzestan Province
  { id: 'ahvaz', nameFa: 'اهواز', nameEn: 'Ahvaz', provinceFa: 'خوزستان', countyFa: 'اهواز', lat: 31.3183, lon: 48.6706, hazardNoteFa: 'دشت آبرفتی خوزستان در حوزه‌پیشانی‌کوهستان زاگرس' },
  { id: 'abadan', nameFa: 'آبادان', nameEn: 'Abadan', provinceFa: 'خوزستان', countyFa: 'آبادان', lat: 30.3392, lon: 48.3043, hazardNoteFa: 'جنوب‌غرب خوزستان؛ لرزه‌خیزی ساختاری بسیار پایین' },
  { id: 'dezful', nameFa: 'دزفول', nameEn: 'Dezful', provinceFa: 'خوزستان', countyFa: 'دزفول', lat: 32.3811, lon: 48.4031, hazardNoteFa: 'دزفول ایمبليكیت پایانه زاگرس' },
  { id: 'khorramshahr', nameFa: 'خرمشهر', nameEn: 'Khorramshahr', provinceFa: 'خوزستان', countyFa: 'خرمشهر', lat: 30.4370, lon: 48.1664, hazardNoteFa: 'دشت ساحلی خلیج فارس' },

  // Fars / Kerman / Hormozgan / Baluchestan & others
  { id: 'kerman', nameFa: 'کرمان', nameEn: 'Kerman', provinceFa: 'کرمان', countyFa: 'کرمان', lat: 30.2839, lon: 57.0834, hazardNoteFa: 'بسیار لرزه‌خیز؛ احاطه‌شده توسط گسل‌های کوهبنان، راور و نایبند' },
  { id: 'sirjan', nameFa: 'سیرجان', nameEn: 'Sirjan', provinceFa: 'کرمان', countyFa: 'سیرجان', lat: 29.4516, lon: 55.6814, hazardNoteFa: 'غرب کرمان؛ گسل‌های شهر بابک و سیرجان' },
  { id: 'bam', nameFa: 'بم', nameEn: 'Bam', provinceFa: 'کرمان', countyFa: 'بم', lat: 29.1060, lon: 58.3570, hazardNoteFa: 'منطقه بسیار حساس؛ محل وقوع زمین‌لرزه فاجعه‌بار دی ۱۳۸۲ بم (گسل بم)' },
  { id: 'rafsanjan', nameFa: 'رفسنجان', nameEn: 'Rafsanjan', provinceFa: 'کرمان', countyFa: 'رفسنجان', lat: 30.4062, lon: 55.9939, hazardNoteFa: 'شمال کرمان در حاشیه دشت کویر' },

  { id: 'bandarabbas', nameFa: 'بندرعباس', nameEn: 'Bandar Abbas', provinceFa: 'هرمزگان', countyFa: 'بندرعباس', lat: 27.1832, lon: 56.2666, hazardNoteFa: 'منطقه فرورانش مکران و قوس گسلی زندان-میناب؛ لرزه‌خیزی مکرر با بزرگی بالا' },
  { id: 'qeshm', nameFa: 'قشم', nameEn: 'Qeshm', provinceFa: 'هرمزگان', countyFa: 'قشم', lat: 26.9582, lon: 56.2718, hazardNoteFa: 'جزیره قشم؛ گسل‌های طاقدیسی خلیج فارس' },

  { id: 'zahedan', nameFa: 'زاهدان', nameEn: 'Zahedan', provinceFa: 'سیستان و بلوچستان', countyFa: 'زاهدان', lat: 29.4963, lon: 60.8629, hazardNoteFa: 'شرق ایران؛ سیستم گسلی نصرت‌آباد و نهبندان' },
  { id: 'chabahar', nameFa: 'چابهار', nameEn: 'Chabahar', provinceFa: 'سیستان و بلوچستان', countyFa: 'چابهار', lat: 25.2919, lon: 60.6430, hazardNoteFa: 'ساحل مکران؛ پتانسیل زمین‌لرزه فرورانشی و سونامی‌زای تاریخی' },

  { id: 'rasht', nameFa: 'رشت', nameEn: 'Rasht', provinceFa: 'گیلان', countyFa: 'رشت', lat: 37.2808, lon: 49.5832, hazardNoteFa: 'دشت آبرفتی گیلان؛ متأثر از زلزله رودبار ۱۳۶۹ و گسل خزر' },
  { id: 'lahijan', nameFa: 'لاهیجان', nameEn: 'Lahijan', provinceFa: 'گیلان', countyFa: 'لاهیجان', lat: 37.2134, lon: 50.0075, hazardNoteFa: 'دامنه‌های البرز شرقی گیلان' },

  { id: 'sari', nameFa: 'ساری', nameEn: 'Sari', provinceFa: 'مازندران', countyFa: 'ساری', lat: 36.5633, lon: 53.0601, hazardNoteFa: 'دشت مازندران؛ گسل خزری و آبرفت ضخیم' },
  { id: 'babol', nameFa: 'بابل', nameEn: 'Babol', provinceFa: 'مازندران', countyFa: 'بابل', lat: 36.5511, lon: 52.6783, hazardNoteFa: 'مرکز مازندران؛ لرزه‌خیزی دشت خزر' },

  { id: 'yazd', nameFa: 'یزد', nameEn: 'Yazd', provinceFa: 'یزد', countyFa: 'یزد', lat: 31.8974, lon: 54.3569, hazardNoteFa: 'پایداری نسبی بلوک مرکزی ایران؛ گسل انار و دهشیر در مجاورت' },

  { id: 'hamadan', nameFa: 'همدان', nameEn: 'Hamadan', provinceFa: 'همدان', countyFa: 'همدان', lat: 34.7989, lon: 48.5150, hazardNoteFa: 'دامنه‌های الوند؛ گسل‌های فعال غرب کشور' },

  { id: 'kermanshah', nameFa: 'کرمانشاه', nameEn: 'Kermanshah', provinceFa: 'کرمانشاه', countyFa: 'کرمانشاه', lat: 34.3142, lon: 47.0650, hazardNoteFa: 'زاگرس مرتفع؛ سابقه زلزله آبان ۱۳۹۶ سرپل ذهاب (مگابود گسل پیشانی)' },

  { id: 'sanandaj', nameFa: 'سنندج', nameEn: 'Sanandaj', provinceFa: 'کردستان', countyFa: 'سنندج', lat: 35.3116, lon: 46.9975, hazardNoteFa: 'سنندج-سیرجان؛ زون دگرگونی و گسل‌های ساختاری' },

  { id: 'khorramabad', nameFa: 'خرم‌آباد', nameEn: 'Khorramabad', provinceFa: 'لرستان', countyFa: 'خرم‌آباد', lat: 33.4878, lon: 48.3558, hazardNoteFa: 'زاگرس غربی و لرستان' },

  { id: 'arak', nameFa: 'اراک', nameEn: 'Arak', provinceFa: 'مرکزی', countyFa: 'اراک', lat: 34.0954, lon: 49.6892, hazardNoteFa: 'منطقه مرکزی ایران؛ گسل‌های تفرش و اراک' },

  { id: 'qom', nameFa: 'قم', nameEn: 'Qom', provinceFa: 'قم', countyFa: 'قم', lat: 34.6416, lon: 50.8746, hazardNoteFa: 'حاشیه حوضه نمک و گسل قم-زفره' },

  { id: 'zanjan', nameFa: 'زنجان', nameEn: 'Zanjan', provinceFa: 'زنجان', countyFa: 'زنجان', lat: 36.6736, lon: 48.4875, hazardNoteFa: 'زون سلطانیه و گسل‌های شمال زنجان' },

  { id: 'ardabil', nameFa: 'اردبیل', nameEn: 'Ardabil', provinceFa: 'اردبیل', countyFa: 'اردبیل', lat: 38.2498, lon: 48.2933, hazardNoteFa: 'شمال‌غرب؛ سابقه زلزله‌های مخرب تاریخی اردبیل' },

  { id: 'gorgan', nameFa: 'گرگان', nameEn: 'Gorgan', provinceFa: 'گلستان', countyFa: 'گرگان', lat: 36.8388, lon: 54.4346, hazardNoteFa: 'فرونشست خزر و دامنه‌های شمالی البرز' },

  { id: 'bojnord', nameFa: 'بجنورد', nameEn: 'Bojnord', provinceFa: 'خراسان شمالی', countyFa: 'بجنورد', lat: 37.4747, lon: 57.3329, hazardNoteFa: 'کپه‌داغ و گسل عشق‌آباد' },

  { id: 'birjand', nameFa: 'بیرجند', nameEn: 'Birjand', provinceFa: 'خراسان جنوبی', countyFa: 'بیرجند', lat: 32.8649, lon: 59.2211, hazardNoteFa: 'گسل‌های شرق ایران (نهبندان، دشت بیاض)' },

  { id: 'semnan', nameFa: 'سمنان', nameEn: 'Semnan', provinceFa: 'سمنان', countyFa: 'سمنان', lat: 35.5729, lon: 53.3971, hazardNoteFa: 'دامنه‌های جنوبی البرز و حاشیه کویر مرکزی' },

  { id: 'ilam', nameFa: 'ایلام', nameEn: 'Ilam', provinceFa: 'ایلام', countyFa: 'ایلام', lat: 33.6374, lon: 46.4227, hazardNoteFa: 'زاگرس غربی و مرز عراق' },

  { id: 'yasuj', nameFa: 'یاسوج', nameEn: 'Yasuj', provinceFa: 'کهگیلویه و بویراحمد', countyFa: 'بویراحمد', lat: 30.6684, lon: 51.5876, hazardNoteFa: 'زاگرس مرتفع و کوهستانی' },

  { id: 'shahrekord', nameFa: 'شهرکرد', nameEn: 'Shahrekord', provinceFa: 'چهارمحال و بختیاری', countyFa: 'شهرکرد', lat: 32.3256, lon: 50.8596, hazardNoteFa: 'ارتفاعات زاگرس مرکزی' },

  { id: 'bushehr', nameFa: 'بوشهر', nameEn: 'Bushehr', provinceFa: 'بوشهر', countyFa: 'بوشهر', lat: 28.9234, lon: 50.8203, hazardNoteFa: 'ساحل خلیج فارس' },
];
