const baseUrl = import.meta.env.BASE_URL || './';
const resolvePublicAsset = (assetPath: string): string =>
  `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}${assetPath.replace(/^\/+/, '')}`;

export const BRANDING = {
  gameTitle: 'مرزهای زمین',
  gameTitleEn: 'GEO FRONTIER',
  subtitle: 'ماجراجویی جهان‌باز اکتشاف، معدن‌کاری و بقا',
  organizationFa: 'انجمن علمی زمین‌شناسی',
  universityFa: 'دانشگاه بین‌المللی امام خمینی (ره)',
  universityShort: 'IKIU',
  exactPersianAttribution:
    '«سازنده: انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)»',
  associationLogoPath: resolvePublicAsset(
    'assets/aistudio/file_00000000328081f4a41ba5a0888c08e9_72f02371.webp'
  ),
  universityLogoPath: resolvePublicAsset(
    'assets/aistudio/file_00000000ade48243ae2da240a61a948d_06e1e4e2.png'
  ) as string | null,
  locationFa: 'قزوین، کوهستان و دشت قزوین',
  datumNote: 'WGS84 / UTM Zone 39N',
} as const;
