export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  rtl: boolean;
}

export const GLOBAL_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', rtl: false },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', rtl: true },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', rtl: false },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
  { code: 'fr', label: 'French', nativeLabel: 'Français', rtl: false },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', rtl: false },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', rtl: false },
  { code: 'zh', label: 'Chinese', nativeLabel: '中文', rtl: false },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', rtl: false },
];

export function isRtlLanguage(code?: string | null): boolean {
  return code === 'ur' || code === 'ar';
}

export interface UiStrings {
  marketplace: string;
  fresh: string;
  food: string;
  stories: string;
  showroom: string;
  sell: string;
  concierge: string;
  settings: string;
  cart: string;
  signIn: string;
  exploreMarketplace: string;
  premiumBrands: string;
  affordableFinds: string;
  vintoraElite: string;
}

const DICTIONARY: Record<string, UiStrings> = {
  en: {
    marketplace: 'Marketplace',
    fresh: 'Grocery',
    food: 'Food',
    stories: 'Stories',
    showroom: 'Gallery',
    sell: 'Sell',
    concierge: 'Concierge',
    settings: 'Settings',
    cart: 'Cart',
    signIn: 'Sign In',
    exploreMarketplace: 'Explore Marketplace',
    premiumBrands: 'Premium Brands',
    affordableFinds: 'Affordable & Local Finds',
    vintoraElite: 'VINTORA ELITE',
  },
  ur: {
    marketplace: 'مارکیٹ پلیس',
    fresh: 'تازہ گروسری',
    food: 'کھانا',
    stories: 'کہانیاں',
    showroom: 'شوروم',
    sell: 'فروخت کریں',
    concierge: 'کنسیرج',
    settings: 'ترتیبات',
    cart: 'ٹوکری',
    signIn: 'سائن ان',
    exploreMarketplace: 'مارکیٹ پلیس دیکھیں',
    premiumBrands: 'پریمیم برانڈز',
    affordableFinds: 'سستے اور مقامی برانڈز',
    vintoraElite: 'ونٹورا ایلیٹ',
  },
  hi: {
    marketplace: 'मार्केटप्लेस',
    fresh: 'ताज़ा किराना',
    food: 'भोजन',
    stories: 'कहानियाँ',
    showroom: 'शोरूम',
    sell: 'बेचें',
    concierge: 'सहायक',
    settings: 'सेटिंग्स',
    cart: 'कार्ट',
    signIn: 'साइन इन',
    exploreMarketplace: 'मार्केटप्लेस देखें',
    premiumBrands: 'प्रीमियम ब्रांड्स',
    affordableFinds: 'किफ़ायती और स्थानीय',
    vintoraElite: 'विंटोरा एलीट',
  },
  ar: {
    marketplace: 'السوق',
    fresh: 'بقالة طازجة',
    food: 'مطاعم',
    stories: 'قصص',
    showroom: 'صالة العرض',
    sell: 'بع معنا',
    concierge: 'المساعد',
    settings: 'الإعدادات',
    cart: 'السلة',
    signIn: 'تسجيل الدخول',
    exploreMarketplace: 'تصفح السوق',
    premiumBrands: 'علامات فاخرة',
    affordableFinds: 'خيارات محلية ومناسبة',
    vintoraElite: 'فينتورا إيليت',
  },
  fr: {
    marketplace: 'Boutique',
    fresh: 'Frais',
    food: 'Restaurants',
    stories: 'Histoires',
    showroom: 'Showroom',
    sell: 'Vendre',
    concierge: 'Concierge',
    settings: 'Paramètres',
    cart: 'Panier',
    signIn: 'Connexion',
    exploreMarketplace: 'Explorer la boutique',
    premiumBrands: 'Marques Premium',
    affordableFinds: 'Trouvailles locales',
    vintoraElite: 'VINTORA ÉLITE',
  },
  de: {
    marketplace: 'Marktplatz',
    fresh: 'Frisch',
    food: 'Essen',
    stories: 'Stories',
    showroom: 'Showroom',
    sell: 'Verkaufen',
    concierge: 'Concierge',
    settings: 'Einstellungen',
    cart: 'Warenkorb',
    signIn: 'Anmelden',
    exploreMarketplace: 'Marktplatz entdecken',
    premiumBrands: 'Premium-Marken',
    affordableFinds: 'Günstig & Lokal',
    vintoraElite: 'VINTORA ELITE',
  },
  es: {
    marketplace: 'Mercado',
    fresh: 'Fresco',
    food: 'Comida',
    stories: 'Historias',
    showroom: 'Showroom',
    sell: 'Vender',
    concierge: 'Asistente',
    settings: 'Ajustes',
    cart: 'Carrito',
    signIn: 'Iniciar sesión',
    exploreMarketplace: 'Explorar mercado',
    premiumBrands: 'Marcas Premium',
    affordableFinds: 'Opciones locales',
    vintoraElite: 'VINTORA ÉLITE',
  },
  zh: {
    marketplace: '商城',
    fresh: '生鲜',
    food: '美食',
    stories: '故事',
    showroom: '展厅',
    sell: '开店',
    concierge: '购物顾问',
    settings: '设置',
    cart: '购物车',
    signIn: '登录',
    exploreMarketplace: '探索商城',
    premiumBrands: '高端品牌',
    affordableFinds: '平价与本地精选',
    vintoraElite: 'VINTORA 臻选',
  },
  ja: {
    marketplace: 'マーケット',
    fresh: '生鮮食品',
    food: 'グルメ',
    stories: 'ストーリー',
    showroom: 'ショールーム',
    sell: '出品',
    concierge: 'コンシェルジュ',
    settings: '設定',
    cart: 'カート',
    signIn: 'サインイン',
    exploreMarketplace: 'マーケットを見る',
    premiumBrands: 'プレミアムブランド',
    affordableFinds: 'ローカル＆手頃',
    vintoraElite: 'VINTORA エリート',
  },
};

export function getUiStrings(lang?: string | null): UiStrings {
  return DICTIONARY[lang || 'en'] ?? DICTIONARY.en!;
}
