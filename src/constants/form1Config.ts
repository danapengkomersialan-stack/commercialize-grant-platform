import type { IndustrySector, MalaysianState, OrganizationCategory } from '../types/grant.ts';

export const JOTFORM_FORM_1_ID = '263282989040060';
export const JOTFORM_FORM_1_URL = 'https://mranti.jotform.com/263282989040060';
export const JOTFORM_FORM_1_TITLE =
  'BORANG PRA-SARINGAN DANA PENGKORMERSIALAN: SEMAKAN KRITERIA KELAYAKAN';

export const MAX_DP_FUNDING_RM = 1000000;

export const ORGANIZATION_CATEGORIES: {
  value: OrganizationCategory;
  labelEn: string;
}[] = [
  { value: 'Syarikat Pemula (Startup)', labelEn: 'Startup Company' },
  { value: 'PKS', labelEn: 'SME (PKS)' },
  {
    value: 'Syarikat Terbitan Universiti atau Institusi Penyelidikan',
    labelEn: 'University / Research Institute Spin-off',
  },
  { value: 'Pasukan Penyelidik', labelEn: 'Research Team' },
];

export const JOTFORM_STATES: {
  raw: string;
  normalized: MalaysianState;
}[] = [
  { raw: 'Johor', normalized: 'Johor' },
  { raw: 'Kedah', normalized: 'Kedah' },
  { raw: 'Kelantan', normalized: 'Kelantan' },
  { raw: 'Melaka', normalized: 'Melaka' },
  { raw: 'Negeri Sembilan', normalized: 'Negeri Sembilan' },
  { raw: 'Pahang', normalized: 'Pahang' },
  { raw: 'Perak', normalized: 'Perak' },
  { raw: 'Perlis', normalized: 'Perlis' },
  { raw: 'Pulau Pinang', normalized: 'Penang' },
  { raw: 'Selangor', normalized: 'Selangor' },
  { raw: 'Terengganu', normalized: 'Terengganu' },
  { raw: 'Sarawak', normalized: 'Sarawak' },
  { raw: 'Sabah', normalized: 'Sabah' },
  { raw: 'Wilayah Persekutuan Kuala Lumpur', normalized: 'Kuala Lumpur' },
  { raw: 'Labuan', normalized: 'Labuan' },
  { raw: 'Putrajaya', normalized: 'Putrajaya' },
];

export function normalizeMalaysianState(input?: string): MalaysianState {
  if (!input) return 'Selangor';
  const clean = input.trim().toLowerCase();
  if (clean.includes('pulau pinang') || clean === 'penang') return 'Penang';
  if (clean.includes('kuala lumpur') || clean === 'kl') return 'Kuala Lumpur';
  const found = JOTFORM_STATES.find(
    (s) => s.raw.toLowerCase() === clean || s.normalized.toLowerCase() === clean
  );
  return found ? found.normalized : 'Selangor';
}

export const JOTFORM_INDUSTRIES: string[] = [
  'Pertanian',
  'Seni & Kraf',
  'Gaya Hidup & Fesyen',
  'Tenaga Boleh Baharu',
  'Perundingan & Perkhidmatan',
  'E-Dagang',
  'Pendidikan',
  'Hiburan',
  'Kewangan dan Perbankan',
  'Makanan & Minuman',
  'Permainan (Gaming)',
  'Perubatan dan Penjagaan Kesihatan',
  'Automotif',
  'Aeroangkasa',
  'Bioteknologi',
  'Bahan Kimia dan Petrokimia',
  'Hartanah',
  'Pelancongan dan Hospitaliti',
  'Pembinaan',
  'Teknologi Maklumat (IT) dan Penyumberan Luar Proses Perniagaan (BPO)',
  'Perundangan dan Undang-undang',
  'Media dan Hiburan',
  'Sukan & Rekreasi',
  'Logistik dan Pengangkutan',
  'Pekerjaan & Sumber Manusia (HR)',
  'Pemasaran Acara & Pengiklanan',
  'Alam Sekitar dan Teknologi Hijau',
  'Sosial',
  'Keselamatan',
  'Elektrik dan Elektronik',
  'Jentera dan Peralatan',
  'Tekstil dan Pakaian',
  'Minyak dan Gas',
  'Telekomunikasi',
  'Industri Halal',
];

export function normalizeOrganizationCategory(input?: string): OrganizationCategory {
  if (!input) return 'Syarikat Pemula (Startup)';
  const val = input.trim().toLowerCase();
  if (val.includes('pemula') || val.includes('startup')) {
    return 'Syarikat Pemula (Startup)';
  }
  if (val === 'pks' || val.includes('sme') || val.includes('small and medium') || val.includes('perusahaan kecil')) {
    return 'PKS';
  }
  if (
    val.includes('universiti') ||
    val.includes('university') ||
    val.includes('penyelidikan') ||
    val.includes('research institute') ||
    val.includes('spin-off') ||
    val.includes('spinoff')
  ) {
    return 'Syarikat Terbitan Universiti atau Institusi Penyelidikan';
  }
  if (val.includes('pasukan') || val.includes('research team')) {
    return 'Pasukan Penyelidik';
  }
  return 'Syarikat Pemula (Startup)';
}

export function parseYesNoBilingual(val: any, fallback: 'Ya' | 'Tidak' = 'Ya'): 'Ya' | 'Tidak' {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val ? 'Ya' : 'Tidak';
  const clean = String(val).trim().toLowerCase();
  if (
    clean === 'tidak' ||
    clean === 'no' ||
    clean === 'n' ||
    clean === 'false' ||
    clean === '0' ||
    clean.startsWith('tidak') ||
    clean.startsWith('no ')
  ) {
    return 'Tidak';
  }
  if (
    clean === 'ya' ||
    clean === 'yes' ||
    clean === 'y' ||
    clean === 'true' ||
    clean === '1' ||
    clean.startsWith('ya') ||
    clean.startsWith('yes')
  ) {
    return 'Ya';
  }
  return fallback;
}

export const BILINGUAL_SHAREHOLDING_ROW_ALIASES: {
  key: 'malaysianIndividual' | 'foreignIndividual' | 'corporate';
  aliases: string[];
}[] = [
  {
    key: 'malaysianIndividual',
    aliases: [
      'pemegang saham individu warganegara malaysia',
      'malaysian individual shareholder',
      'malaysian citizen individual',
      'local individual',
    ],
  },
  {
    key: 'foreignIndividual',
    aliases: [
      'pemegang saham individu warga asing',
      'foreign individual shareholder',
      'non-malaysian individual',
      'foreign citizen',
    ],
  },
  {
    key: 'corporate',
    aliases: [
      'pemegang saham korporat',
      'corporate shareholder',
      'company shareholder',
    ],
  },
];

export const BILINGUAL_BUDGET_CATEGORY_ALIASES: {
  canonical: (typeof DP_BUDGET_CATEGORIES)[number];
  labelEn: string;
  aliases: string[];
}[] = [
  {
    canonical: 'Pembangunan Projek',
    labelEn: 'Project Development',
    aliases: ['pembangunan projek', 'project development'],
  },
  {
    canonical: 'Pengkomersialan',
    labelEn: 'Commercialization',
    aliases: ['pengkomersialan', 'commercialization', 'commercialisation'],
  },
  {
    canonical: 'Pelesenan dan Pensijilan',
    labelEn: 'Licensing and Certification',
    aliases: ['pelesenan dan pensijilan', 'licensing and certification', 'licensing & certification'],
  },
  {
    canonical: 'Pembantu Penyelidik Siswazah (GRA)',
    labelEn: 'Graduate Research Assistant (GRA)',
    aliases: ['pembantu penyelidik siswazah', 'graduate research assistant', '(gra)'],
  },
  {
    canonical: 'Pemecut Pengkomersialan Berstruktur (SCA)',
    labelEn: 'Structured Commercialization Accelerator (SCA)',
    aliases: ['pemecut pengkomersialan berstruktur', 'structured commercialization accelerator', 'structured commercialisation accelerator', '(sca)'],
  },
  {
    canonical: 'Perkhidmatan Inovasi (IS)',
    labelEn: 'Innovation Services (IS)',
    aliases: ['perkhidmatan inovasi', 'innovation services', 'innovation service', '(is)'],
  },
];

export function mapIndustryToMacroSector(industry?: string): IndustrySector {
  if (!industry) return 'Deep Tech & AI';
  const val = industry.trim().toLowerCase();

  if (
    val.includes('pertanian') ||
    val.includes('agriculture') ||
    val.includes('makanan') ||
    val.includes('food') ||
    val.includes('beverage') ||
    val.includes('halal') ||
    val.includes('agritech')
  ) {
    return 'AgriTech & Food Security';
  }
  if (
    val.includes('perubatan') ||
    val.includes('kesihatan') ||
    val.includes('medical') ||
    val.includes('healthcare') ||
    val.includes('bioteknologi') ||
    val.includes('biotech') ||
    val.includes('health')
  ) {
    return 'Digital Health & Biotech';
  }
  if (
    val.includes('tenaga') ||
    val.includes('renewable') ||
    val.includes('energy') ||
    val.includes('alam sekitar') ||
    val.includes('environment') ||
    val.includes('hijau') ||
    val.includes('green') ||
    val.includes('minyak') ||
    val.includes('oil') ||
    val.includes('automotif') ||
    val.includes('automotive') ||
    val.includes('aeroangkasa') ||
    val.includes('aerospace') ||
    val.includes('logistik') ||
    val.includes('logistics') ||
    val.includes('transportation') ||
    val.includes('clean energy')
  ) {
    return 'Clean Energy & Mobility';
  }
  if (
    val.includes('elektrik') ||
    val.includes('elektronik') ||
    val.includes('electrical') ||
    val.includes('electronics') ||
    val.includes('jentera') ||
    val.includes('machinery') ||
    val.includes('equipment') ||
    val.includes('kimia') ||
    val.includes('chemical') ||
    val.includes('petrochemical') ||
    val.includes('pembinaan') ||
    val.includes('construction') ||
    val.includes('tekstil') ||
    val.includes('textile') ||
    val.includes('apparel') ||
    val.includes('manufacturing')
  ) {
    return 'Smart Manufacturing & IoT';
  }
  if (
    val.includes('kewangan') ||
    val.includes('perbankan') ||
    val.includes('finance') ||
    val.includes('banking') ||
    val.includes('e-dagang') ||
    val.includes('e-commerce') ||
    val.includes('ecommerce') ||
    val.includes('media') ||
    val.includes('hiburan') ||
    val.includes('entertainment') ||
    val.includes('permainan') ||
    val.includes('gaming') ||
    val.includes('seni') ||
    val.includes('arts') ||
    val.includes('crafts') ||
    val.includes('gaya hidup') ||
    val.includes('lifestyle') ||
    val.includes('fashion') ||
    val.includes('pemasaran') ||
    val.includes('marketing') ||
    val.includes('advertising') ||
    val.includes('fintech')
  ) {
    return 'Creative Multimedia & FinTech';
  }
  if (
    val.includes('teknologi maklumat') ||
    val.includes('information technology') ||
    val.includes('bpo') ||
    val.includes('telekomunikasi') ||
    val.includes('telecommunication') ||
    val.includes('keselamatan') ||
    val.includes('security') ||
    val.includes('deep tech')
  ) {
    return 'Deep Tech & AI';
  }
  return 'Deep Tech & AI';
}

export const TRL_LEVEL_OPTIONS: {
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  code: string;
  labelMs: string;
  labelEn: string;
  fullJotformValue: string;
}[] = [
  {
    level: 1,
    code: 'TRL 1',
    labelMs: 'Prinsip asas dipenuhi',
    labelEn: 'Basic principles observed',
    fullJotformValue: 'TRL 1: Prinsip asas dipenuhi',
  },
  {
    level: 2,
    code: 'TRL 2',
    labelMs: 'Konsep asas dibangunkan',
    labelEn: 'Technology concept formulated',
    fullJotformValue: 'TRL 2: Konsep asas dibangunkan',
  },
  {
    level: 3,
    code: 'TRL 3',
    labelMs: 'Bukti konsep eksperimental',
    labelEn: 'Experimental proof of concept',
    fullJotformValue: 'TRL 3: Bukti konsep eksperimental',
  },
  {
    level: 4,
    code: 'TRL 4',
    labelMs: 'Disahkan di makmal',
    labelEn: 'Technology validated in lab',
    fullJotformValue: 'TRL 4: Disahkan di makmal',
  },
  {
    level: 5,
    code: 'TRL 5',
    labelMs: 'Disahkan dalam simulasi persekitaran sebenar',
    labelEn: 'Technology validated in relevant environment',
    fullJotformValue: 'TRL 5: Disahkan dalam simulasi persekitaran sebenar',
  },
  {
    level: 6,
    code: 'TRL 6',
    labelMs: 'Digunakan / didemonstrasi dalam persekitaran sebenar',
    labelEn: 'Demonstrated in relevant environment',
    fullJotformValue: 'TRL 6: Digunakan / didemonstrasi dalam persekitaran sebenar',
  },
  {
    level: 7,
    code: 'TRL 7',
    labelMs: 'Beroperasi sepenuhnya dalam persekitaran sebenar',
    labelEn: 'System prototype demonstration in operational environment',
    fullJotformValue: 'TRL 7: Beroperasi sepenuhnya dalam persekitaran sebenar',
  },
  {
    level: 8,
    code: 'TRL 8',
    labelMs: 'Lengkap dan layak digunakan',
    labelEn: 'System complete and qualified',
    fullJotformValue: 'TRL 8: Lengkap dan layak digunakan',
  },
  {
    level: 9,
    code: 'TRL 9',
    labelMs: 'Terbukti dalam persekitaran sebenar (komersil)',
    labelEn: 'Actual system proven in operational environment (commercial)',
    fullJotformValue: 'TRL 9: Terbukti dalam persekitaran sebenar (komersil)',
  },
];

export const CRL_LEVEL_OPTIONS: {
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  code: string;
  labelMs: string;
  labelEn: string;
  fullJotformValue: string;
}[] = [
  {
    level: 1,
    code: 'CRL 1',
    labelMs: 'Hipotesis keperluan pasaran',
    labelEn: 'Market need hypothesis',
    fullJotformValue: 'CRL 1: Hipotesis keperluan pasaran',
  },
  {
    level: 2,
    code: 'CRL 2',
    labelMs: 'Mengenal pasti keperluan khusus pasaran',
    labelEn: 'Specific market needs identified',
    fullJotformValue: 'CRL 2: Mengenal pasti keperluan khusus pasaran',
  },
  {
    level: 3,
    code: 'CRL 3',
    labelMs: 'Maklum balas pasaran pertama diperoleh',
    labelEn: 'First market feedback obtained',
    fullJotformValue: 'CRL 3: Maklum balas pasaran pertama diperoleh',
  },
  {
    level: 4,
    code: 'CRL 4',
    labelMs: 'Masalah atau keperluan disahkan oleh pelanggan',
    labelEn: 'Problem / need validated by customers',
    fullJotformValue: 'CRL 4: Masalah atau keperluan disahkan oleh pelanggan',
  },
  {
    level: 5,
    code: 'CRL 5',
    labelMs: 'Minat dan hubungan dengan pelanggan sasaran terjalin',
    labelEn: 'Interest and engagement with target customers established',
    fullJotformValue: 'CRL 5: Minat dan hubungan dengan pelanggan sasaran terjalin',
  },
  {
    level: 6,
    code: 'CRL 6',
    labelMs: 'Manfaat produk disahkan melalui ujian pelanggan',
    labelEn: 'Product benefits validated via customer testing',
    fullJotformValue: 'CRL 6: Manfaat produk disahkan melalui ujian pelanggan',
  },
  {
    level: 7,
    code: 'CRL 7',
    labelMs: 'Pengujian lanjutan atau jualan percubaan pertama',
    labelEn: 'Extended trials or first pilot sales',
    fullJotformValue: 'CRL 7: Pengujian lanjutan atau jualan percubaan pertama',
  },
  {
    level: 8,
    code: 'CRL 8',
    labelMs: 'Jualan komersial pertama dan usaha jualan berstruktur',
    labelEn: 'First commercial sales & structured sales effort',
    fullJotformValue: 'CRL 8: Jualan komersial pertama dan usaha jualan berstruktur',
  },
  {
    level: 9,
    code: 'CRL 9',
    labelMs: 'Jualan meluas dan berkembang secara berskala',
    labelEn: 'Widespread sales and scalable growth',
    fullJotformValue: 'CRL 9: Jualan meluas dan berkembang secara berskala',
  },
];

export const DEMO_LOCATION_OPTIONS = [
  'Organisasi',
  'Fasiliti',
  'Persekitaran operasi',
];

export const DEMO_WITNESS_OPTIONS = [
  'Pelanggan',
  'Rakan industri',
  'Universiti',
  'Penilai bebas',
  'Lain-lain',
];

export const MARKET_VALIDATION_ACTIVITIES = [
  'Temu bual pelanggan',
  'Ujian prototaip',
  'Ujian pengguna',
  'Projek rintis',
  'Transaksi komersial',
  'Lain-lain',
];

export const DP_BUDGET_CATEGORIES = [
  'Pembangunan Projek',
  'Pengkomersialan',
  'Pelesenan dan Pensijilan',
  'Pembantu Penyelidik Siswazah (GRA)',
  'Pemecut Pengkomersialan Berstruktur (SCA)',
  'Perkhidmatan Inovasi (IS)',
] as const;

export const FORM1_DECLARATION_ITEMS = [
  {
    key: 'rightToSubmitTech' as const,
    jotformKey: 'q71_hakUntuk',
    title: 'Hak untuk mengemukakan teknologi (Right to Submit Technology)',
    titleEn: 'Right to Submit Technology',
    text: 'Saya mengesahkan bahawa organisasi pemohon mempunyai hak yang sah untuk membangun, mengkomersialkan dan mengemukakan teknologi/inovasi ini bagi permohonan Dana Pengkomersialan (DP).',
  },
  {
    key: 'conflictOfInterest' as const,
    jotformKey: 'q72_konflikKepentingan',
    title: 'Konflik kepentingan (Conflict of Interest)',
    titleEn: 'Conflict of Interest',
    text: 'Saya mengisytiharkan tiada sebarang konflik kepentingan yang tidak didedahkan melibatkan pengurusan, pemegang saham, penilai atau pihak berkaitan dalam permohonan ini.',
  },
  {
    key: 'noDoubleFunding' as const,
    jotformKey: 'q73_tuntutanPembiayaan',
    title: 'Tuntutan pembiayaan berganda (No Double Funding)',
    titleEn: 'No Double Funding Claim',
    text: 'Saya mengesahkan bahawa komponen perbelanjaan yang dipohon di bawah Dana Pengkomersialan (DP) tidak menerima tuntutan atau pembiayaan berganda daripada mana-mana geran kerajaan atau agensi lain.',
  },
  {
    key: 'dueDiligenceConsent' as const,
    jotformKey: 'q74_usahaWajar',
    title: 'Usaha wajar, pemantauan dan pengesahan (Due Diligence & Verification)',
    titleEn: 'Due Diligence, Monitoring & Verification',
    text: 'Saya bersetuju untuk memberikan kerjasama penuh bagi proses usaha wajar, lawatan tapak, pemantauan teknikal/kewangan dan pengesahan dokumen oleh MRANTI atau wakil yang dilantik.',
  },
  {
    key: 'accuracyDeclaration' as const,
    jotformKey: 'q75_pengisytiharanKetepatan',
    title: 'Pengisytiharan ketepatan maklumat (Accuracy Declaration)',
    titleEn: 'Information Accuracy Declaration',
    text: 'Saya mengaku bahawa semua maklumat, peratusan pemilikan saham, tahap TRL/CRL, anggaran kos dan dokumen sokongan yang dikemukakan adalah benar, tepat dan terkini.',
  },
  {
    key: 'pdpaConsent' as const,
    jotformKey: 'q77_persetujuanPdpa',
    title: 'Persetujuan PDPA (Personal Data Protection Act)',
    titleEn: 'PDPA Consent',
    text: 'Saya memberi persetujuan di bawah Akta Perlindungan Data Peribadi (PDPA) 2010 untuk pemprosesan maklumat pemohon dan syarikat bagi tujuan penilaian dan tadbir urus Dana Pengkomersialan.',
  },
  {
    key: 'authorizedSignatory' as const,
    jotformKey: 'q78_penandatanganYang',
    title: 'Penandatangan yang diberi kuasa (Authorized Signatory)',
    titleEn: 'Authorized Signatory',
    text: 'Saya mengesahkan bahawa saya adalah wakil atau penandatangan yang diberi kuasa secara rasmi oleh pihak organisasi pemohon untuk mengemukakan borang pra-saringan ini.',
  },
];

export const COUNTRIES_LIST = [
  'Malaysia',
  'Singapore',
  'Indonesia',
  'Thailand',
  'Vietnam',
  'Philippines',
  'Brunei',
  'Japan',
  'South Korea',
  'China',
  'Taiwan',
  'India',
  'Australia',
  'New Zealand',
  'United Kingdom',
  'United States',
  'Germany',
  'France',
  'Netherlands',
  'Switzerland',
  'United Arab Emirates',
  'Saudi Arabia',
  'Canada',
  'Other',
];
