import { HEADER_REGION_XPATH } from './header.locator';
import { OfferLocator } from './offer.locator';
import type { Site } from '../../config/site';

/**
 * Shop L0 tile: clickable leaf View with a one-line name.
 * Not the header title (inside a Button), BNB tabs (two lines) or a chip row.
 */
const L0_CATEGORY_XPATH =
  `//android.view.View[not(*) and @clickable='true' and @content-desc != ''
  and not(contains(@content-desc, '\n')) and not(../android.widget.Button)
  and not(ancestor::android.widget.Button) and not(ancestor::android.widget.HorizontalScrollView)]`;

/**
 * L1 row: clickable ImageView with a one-line name, directly under a plain View, with no labelled ancestor.
 * No ScrollView condition: a short list (AU Wearables, 4 rows) has none. Checked on GB, US, AU.
 * On a PF nothing matches: "Filters (0)" sits directly in the ScrollView, card images/ratings are inside a labelled card.
 */
const L1_CATEGORY_XPATH =
  `//android.widget.ImageView[@clickable='true' and @content-desc != '' and not(contains(@content-desc, '\n'))
  and parent::android.view.View and not(ancestor::*[@content-desc != ''])]`;

/** XPath string literal that also works when the text has a quote ("Men's"). */
function xpathLiteral(text: string): string {
  if (!text.includes("'")) return `'${text}'`;
  if (!text.includes('"')) return `"${text}"`;
  return `concat('${text.split("'").join(`', "'", '`)}')`;
}

const MOBILE_L0 = `//android.widget.ImageView[
  @content-desc='Mobiles' or
  @content-desc='Mobile' or
  @content-desc='Phones' or
  @content-desc='Mobilité' or
  @content-desc='Mobiel' or
  @content-desc='Urządzenia mobilne' or
  @content-desc='Mobil' or
  @content-desc='Di Động' or
  @content-desc='โทรศัพท์มือถือ' or
  @content-desc='行動裝置' or
  @content-desc='Mobilní zařízení' or
  @content-desc='智能手機及平板電腦' or
  @content-desc='Mobile & Tablets' or
  @content-desc='Mobile & Tabletss' or
  @content-desc='Móviles' or
  @content-desc='Telefoane' or
  @content-desc='الهاتف المحمول' or
  @content-desc='الأجهزة الجوالة' or
  @content-desc='手机/平板' or
  @content-desc='スマートフォン' or
  @content-desc='Dispositivos móviles']
  | //android.view.View[
  @content-desc='Mobiles' or
  @content-desc='Mobile' or
  @content-desc='Phones' or
  @content-desc='Mobilité' or
  @content-desc='Mobiel' or
  @content-desc='Urządzenia mobilne' or
  @content-desc='Mobil' or
  @content-desc='Di Động' or
  @content-desc='สมาร์ทโฟน' or
  @content-desc='行動裝置' or
  @content-desc='Mobilní zařízení' or
  @content-desc='智能手機 및 平板電腦' or
  @content-desc='Mobile & Tablets' or
  @content-desc='Mobile & Tabletss' or
  @content-desc='Móviles' or
  @content-desc='Telefoane' or
  @content-desc='الهاتف المحمول' or
  @content-desc='الأجهزة الجوالة' or
  @content-desc='手机/平板' or
  @content-desc='スマートフォン' or
  @content-desc='Mobiless' or
  @content-desc='מובייל' or
  @content-desc='智能手機及平板電腦' or
  @content-desc='流動產品' or
  @content-desc='Dispositivos móviles']`;

const WEARABLE_L0 = `//*[@class = 'android.view.View' and (
  @content-desc = '穿戴式裝置' or
  @content-desc = 'Wearables' or
  @content-desc = '智能穿戴' or
  @content-desc = '智能穿戴设备' or
  @content-desc = '可穿戴式裝置' or
  @content-desc = 'Watches'
)]`;

const SMARTPHONE_L1 = `//*[@class = 'android.view.View']/descendant::*[@class = 'android.widget.ImageView' and (
  @content-desc='Smartphones' or
  @content-desc='Smartphone' or
  @content-desc='Smartphones Galaxy' or
  @content-desc='Téléphones Intelligents' or
  @content-desc='Mobile' or
  @content-desc='Smartfony' or
  @content-desc='Mobiltelefoner' or
  @content-desc='Galaxy mobiltelefoner' or
  @content-desc='Mobiler' or
  @content-desc='Di Động' or
  @content-desc='สมาร์ทโฟน' or
  @content-desc='智能手機' or
  @content-desc='智能手机' or
  @content-desc='Chytré telefony' or
  @content-desc='Okostelefonok' or
  @content-desc='Telefoane' or
  @content-desc='Akıllı Telefonlar' or
  @content-desc='Galaxy Smartphone' or
  @content-desc='Galaxy S' or
  @content-desc='هواتف ذكية' or
  @content-desc='الجوالات الذكية' or
  @content-desc='智慧手機' or
  @content-desc='Galaxy Akıllı Telefon' or
  @content-desc='Điện thoại thông minh' or
  @content-desc='Galaxyスマートフォン' or
  @content-desc='Téléphones intelligents Galaxy' or
  @content-desc='Galaxy Smartphones' or
  @content-desc='Galaxy okostelefonok' or
  @content-desc='Smartfony Galaxy' or
  @content-desc='Telefoane Galaxy' or
  @content-desc='أجهزة Galaxy الجوالة' or
  @content-desc='Galaxy chytré telefony' or
  @content-desc='هاتف Galaxy الذكي' or
  @content-desc='Galaxy 智能手機' or
  @content-desc='Điện thoại thông minh Galaxy'
)]`;

const WATCH_L1 = `//android.widget.ImageView[
  contains(@content-desc, 'Watches') or
  @content-desc='Chytré hodinky' or
  @content-desc='Smartwatches' or
  @content-desc='Smartwatche' or
  @content-desc='Smartwatch' or
  @content-desc='Relojes' or
  @content-desc='Montres' or
  @content-desc='Okosórák' or
  @content-desc='الساعات' or
  @content-desc='الساعة' or
  @content-desc='Klockor' or
  @content-desc='智慧手錶' or
  @content-desc=' นาฬิกา' or
  @content-desc='Akıllı Saatler' or
  @content-desc='Đồng Hồ Thông Minh' or
  @content-desc='手錶' or
  @content-desc='智能手表' or
  @content-desc='ساعة Galaxy' or
  @content-desc='Galaxyウォッチ' or
  contains(@content-desc, 'Watch')
]`;

const VIEW_ALL_L1 = `//android.widget.ImageView[
  @content-desc="See All Phones" or
  @content-desc="See All TVs" or
  @content-desc="See All Watches"
]`;

export type ShopCategory = 'mobile' | 'watch';

interface ShopCategoryPath {
  L0: string;
  L1: string;
}

const DEFAULT_CATEGORY_PATH: Record<ShopCategory, ShopCategoryPath> = {
  mobile: { L0: MOBILE_L0, L1: SMARTPHONE_L1 },
  watch: { L0: MOBILE_L0, L1: WATCH_L1 },
};

const SITE_CATEGORY_PATH: Record<string, Partial<Record<ShopCategory, ShopCategoryPath>>> = {
  HK: { watch: { L0: WEARABLE_L0, L1: WATCH_L1 } },
  HK_EN: { watch: { L0: WEARABLE_L0, L1: WATCH_L1 } },
  MX: { watch: { L0: WEARABLE_L0, L1: WATCH_L1 } },
  CN: { watch: { L0: WEARABLE_L0, L1: WATCH_L1 } },
  US: {
    mobile: { L0: MOBILE_L0, L1: VIEW_ALL_L1 },
    watch: { L0: WEARABLE_L0, L1: VIEW_ALL_L1 },
  },
};

export type ShopMenu = keyof NonNullable<Site['shopMenuList']>;

export const SHOP_SUB_MENUS = [
  'supportHome',
  'shopQnA',
  'contact',
  'services',
  'samsungLive',
  'whatsappContact',
  'scheduleRepair',
  'serviceCenterLocator',
  'warrantyInformation',
  'outOfWarrantyRepair',
  'sparePartsCost',
  'selfHelpGuide',
  'repairServicePurchase',
] as const;

export type ShopSubMenu = (typeof SHOP_SUB_MENUS)[number];

export type ShopMenuPage = Exclude<ShopMenu, 'customerSupport'> | ShopSubMenu;

export class ShopLocator {

  categoryPath(siteCode: string, category: ShopCategory): ShopCategoryPath {
    return SITE_CATEGORY_PATH[siteCode.toUpperCase()]?.[category] ?? DEFAULT_CATEGORY_PATH[category];
  }

  /** Shop L0 tiles ("Mobile", "Phones", "スマートフォン"): call on the Shop page only. */
  get L0Categories() {
    return $$(L0_CATEGORY_XPATH);
  }

  /** L1 rows on an L0 page ("Refrigerators"). Empty on a PF, so an L0 that opens a PF directly has none. */
  get L1Categories() {
    return $$(L1_CATEGORY_XPATH);
  }

  /** The L0 tile or L1 row with this name (surrounding spaces / line breaks ignored). */
  category(depth: 'L0' | 'L1', name: string) {
    const literal = xpathLiteral(name.trim().replace(/\s+/g, ' '));
    return $(`(${depth === 'L0' ? L0_CATEGORY_XPATH : L1_CATEGORY_XPATH})[normalize-space(@content-desc)=${literal}]`);
  }

  /**
   * Header title of a category page (L1 list or PF): GB Button "Samsung\nAppliances" (second line), US View "Home Appliances".
   * normalize-space drops a trailing line break (DE "Samsung\nStaubsauger Zubehör\n"). List rows and chips with the same text are not titles.
   */
  categoryTitle(name: string) {
    const literal = xpathLiteral(name.trim().replace(/\s+/g, ' '));
    return $(
      `//*[normalize-space(@content-desc)=${literal} or normalize-space(substring-after(@content-desc, '\n'))=${literal}]` +
        `[not(ancestor::android.widget.ScrollView or ancestor::android.widget.HorizontalScrollView)]`
    );
  }

  get studentStore() {
    return $(`//android.view.View[
      @content-desc = 'student store' or
      @content-desc = 'education shop' or
      @content-desc = 'education store' or
      @content-desc = 'samsung education store' or
      @content-desc = 'magasin étudiant' or
      @content-desc = 'beneficios estudiantes' or
      @content-desc = 'tienda estudiantes' or
      @content-desc = 'tienda para estudiantes' or
      @content-desc = 'samsung 教育商店' or
      @content-desc = 'pelajar' or
      @content-desc = 'tienda samsung para estudiantes' or
      @content-desc = 'student' or
      @content-desc = 'tienda oficial para estudiantes' or
      @content-desc = 'sklep samsung dla edukacji' or
      @content-desc = 'loja educação' or
      @content-desc = 'متجر الطالب' or
      @content-desc = 'ร้านค้าสำหรับนักเรียน-นักศึกษา' or
      @content-desc = 'eğitim indirim programı mağazası' or
      @content-desc = '進入教育優惠商店' or
      @content-desc = 'cửa hàng giáo dục' or
      @content-desc = 'educationショップ' or
      @content-desc = 'byt till samsung student shop'
    ]`);
  }

  get corporateStore() {
    return $(`//android.view.View[
      @content-desc = 'corporate store' or
      @content-desc = 'corporate shop' or
      @content-desc = 'samsung government store' or
      @content-desc = 'متجر موظفي الشركات' or
      @content-desc = 'tienda para alianzas corporativas' or
      @content-desc = 'samsung 合作夥伴商店' or
      @content-desc = 'samsung partnership store' or
      @content-desc = 'samsung ksa corporate' or
      @content-desc = 'iş ortaklarına özel mağaza' or
      @content-desc = 'ưu đãi doanh nghiệp'
    ]`);
  }

  get vipStore() {
    return $(`//android.view.View[
      @content-desc = 'vip store' or
      @content-desc = 'متجر vip'
    ]`);
  }

  get inStoreMode() {
    return $(`//android.view.View[
      @content-desc = 'in-store mode' or 
      @content-desc = 'โหมด in-store' or
      @content-desc = 'chế độ cửa hàng'
    ]`);
  }

  get samsungPlus() {
    return $(`//android.view.View[@content-desc = 'samsung +']`);
  }

  get samsungCarePlus() {
    return $(`//android.view.View[@content-desc = 'samsung care+']`);
  }

  get samsungLive() {
    return $(`//android.view.View[
      @content-desc='Samsung Live' or
      @content-desc = 'samsung live' or
      @content-desc = 'samsung en direct' or
      @content-desc = 'live shop' or
      @content-desc = 'samsung live shopping' or
      @content-desc = 'élő közvetítések' or
      @content-desc = 'liveshop' or
      @content-desc = 'samsung live shop'
    ]`);
  }

  get moreSamsungApps() {
    return $(`//android.view.View[
      @content-desc = "more samsung apps" or
      @content-desc = "المزيد من تطبيقات سامسونج" or
      @content-desc = "weitere samsung-apps" or
      @content-desc = "meer samsung apps" or
      @content-desc = "plus d'applis samsung" or
      @content-desc = "plus d’applications samsung" or
      @content-desc = "más aplicaciones samsung" or
      @content-desc = "更多三星应用" or
      @content-desc = "více aplikací samsung" or
      @content-desc = "weitere samsung apps" or
      @content-desc = "更多 samsung 應用程式" or
      @content-desc = "több samsung alkalmazás" or
      @content-desc = "samsung apps lainnya" or
      @content-desc = "altre app di samsung" or
      @content-desc = "mas apps de samsung" or
      @content-desc = "más apps de samsung" or
      @content-desc = "więcej aplikacji samsung" or
      @content-desc = "mais  apps samsung" or
      @content-desc = "mai multe aplicații samsung" or
      @content-desc = "fler appar från samsung" or
      @content-desc = "แอปอื่นๆ จากซัมซุง" or
      @content-desc = "diğer samsung uygulamaları" or
      @content-desc = "更多三星的app" or
      @content-desc = "các ứng dụng khác của samsung" or
      @content-desc="apps   services"
    ]`);
  }

  get offer() {
    return $(`//android.view.View[@content-desc = "ofertas"]`);
  }

  get customerSupport() {
    return $(`//*[@class='android.view.View'
      and (
      (contains(@content-desc, 'support') and contains(@content-desc, 'Collapsed'))
      or (contains(@content-desc, 'الدعم') and contains(@content-desc, 'منهار'))
      or (contains(@content-desc, 'support') and contains(@content-desc, 'Zusammengebrochen'))
      or (contains(@content-desc, 'support') and contains(@content-desc, 'Ingestort'))
      or (contains(@content-desc, 'assistance') and contains(@content-desc, 'Effondré'))
      or (contains(@content-desc, 'aide') and contains(@content-desc, 'Effondré'))
      or (contains(@content-desc, 'soporte') and contains(@content-desc, 'Colapsado'))
      or (contains(@content-desc, 'podpora') and contains(@content-desc, 'Zřícený'))
      or (contains(@content-desc, 'asistencia técnica') and contains(@content-desc, 'Colapsado'))
      or (contains(@content-desc, 'guide et solutions') and contains(@content-desc, 'Effondré'))
      or (contains(@content-desc, '支援') and contains(@content-desc, '崩塌'))
      or (contains(@content-desc, 'támogatás') and contains(@content-desc, 'Összeomlott'))
      or (contains(@content-desc, 'dukungan') and contains(@content-desc, 'Runtuh'))
      or (contains(@content-desc, 'supporto') and contains(@content-desc, 'Crollato'))
      or (contains(@content-desc, 'pomoc') and contains(@content-desc, 'Zawalony'))
      or (contains(@content-desc, 'suporte') and contains(@content-desc, 'Colapsado'))
      or (contains(@content-desc, 'asistenţă') and contains(@content-desc, 'Prăbușit'))
      or (contains(@content-desc, 'support') and contains(@content-desc, 'Kollapsad'))
      or (contains(@content-desc, 'สนับสนุน') and contains(@content-desc, 'ยุบตัว'))
      or (contains(@content-desc, 'destek') and contains(@content-desc, 'Çökmüş'))
      or (contains(@content-desc, 'hỗ trợ') and contains(@content-desc, 'Sụp đổ'))
      or (contains(@content-desc, 'שירות לקוחות') and contains(@content-desc, 'Collapsed'))
      or (contains(@content-desc, 'カスタマーサポート') and contains(@content-desc, 'Collapsed'))
      or contains(@content-desc, 'digital service center')
      or @content-desc = '售后服务'
      )
    ]`);
  }

  get supportHome() {
    return $(`//android.view.View[
      @content-desc='Support Home' or
      @content-desc='Support' or
      @content-desc='الصفحة الرئيسية للدعم' or
      @content-desc='Support-Startseite' or
      @content-desc='Accueil assistance' or
      @content-desc='Accueil de l’assistance' or
      @content-desc='Soporte en casa' or
      @content-desc='Domácí stránka Podpora' or
      @content-desc='支援首頁' or
      @content-desc='Terméktámogatás kezdőoldala' or
      @content-desc='Bantuan Utama' or
      @content-desc='Supporto' or
      @content-desc='Soporte' or
      @content-desc='Strona główna Obsługi klienta' or
      @content-desc='Home do Apoio' or
      @content-desc='Asistență acasă' or
      @content-desc='Produktsupport' or
      @content-desc='หน้าหลักของบริการช่วยเหลือ' or
      @content-desc='Samsung Destek Ana Sayfası' or
      @content-desc='Trang chủ hỗ trợ' or
      normalize-space(translate(@content-desc, ' ', ' '))="עמוד שירות" or
      @content-desc='カスタマーサポート　トップ' or
      @content-desc='Service'
    ]`);
  }

  get shopQnA() {
    return $(`//android.view.View[
      @content-desc="Online Shop FAQ's" or
      @content-desc="FAQ الخاصة بالتسوّق" or
      @content-desc="Shop FAQ" or
      @content-desc="Preguntas Frecuentes" or
      @content-desc="FAQ sobre la compra" or
      @content-desc="E-shop podpora" or
      @content-desc="FAQs Tienda online" or
      @content-desc="FAQ Shop" or
      @content-desc="網上商店常見問題" or
      @content-desc="Online Shop FAQ" or
      @content-desc="Webáruház GYIK" or
      @content-desc="FAQ Toko" or
      @content-desc="Samsung Shop FAQ" or
      @content-desc="FAQ - Sklepu internetowego" or
      @content-desc="FAQs Loja Online" or
      @content-desc="Întrebări frecvente magazin online" or
      @content-desc="คำถามที่พบบ่อย" or
      @content-desc="Mağaza Hakkında SSS" or
      @content-desc="三星商城常見問題" or
      @content-desc="Shop FAQs" or
      @content-desc="FAQ Hỗ trợ mua trực tuyến" or
      normalize-space(translate(@content-desc, ' ', ' '))="שאלות נפוצות – חנות" or
      @content-desc="オンラインショップ FAQs" or
      @content-desc="Online Shop FAQs"
    ]`);
  }

  get contact() {
    return $(`//android.view.View[
      @content-desc='Contact us' or
      @content-desc='اتصل بنا' or
      @content-desc='Kontaktiere uns' or
      @content-desc='Contact opnemen' or
      @content-desc='Contactez-nous' or
      @content-desc='Nous contacter' or
      @content-desc='Contáctanos' or
      @content-desc='Kontaktuj nás' or
      @content-desc='Kontakt zum Service' or
      @content-desc='Contacta con nosotros' or
      @content-desc='聯絡我們' or
      @content-desc='Elérhetőség' or
      @content-desc='Hubungi Kami' or
      @content-desc='Contattaci' or
      @content-desc='Kontakt z nami' or
      @content-desc='Contacte-nos' or
      @content-desc='Contactează-ne' or
      @content-desc='Kontakta oss' or
      @content-desc='ติดต่อเรา' or
      normalize-space(translate(@content-desc, ' ', ' '))='Bize Ulaşın' or
      @content-desc='Liên Hệ' or
      normalize-space(translate(@content-desc, ' ', ' '))="יצירת קשר" or
      @content-desc='お問い合わせ' or
      @content-desc='Contact'
    ]`);
  }

  get services() {
    return $(`//*[@class = 'android.view.View' and (@content-desc = 'Services' or @content-desc = 'services')]`);
  }

  get whatsappContact() {
    return $(`//*[@content-desc = 'Contact Us On Whatsapp']`);
  }

  get scheduleRepair() {
    return $(`//*[@content-desc = 'Schedule a Repair']`);
  }

  get serviceCenterLocator() {
    return $(`//*[@content-desc = 'Service Center Locator']`);
  }

  get warrantyInformation() {
    return $(`//*[@content-desc = 'General Warranty Information']`);
  }

  get outOfWarrantyRepair() {
    return $(`//*[@content-desc = 'Out-Of-Warranty Repair']`);
  }

  get sparePartsCost() {
    return $(`//*[@content-desc = 'Phone Spare-parts Cost']`);
  }

  get selfHelpGuide() {
    return $(`//*[@content-desc = 'Self-help & Guide']`);
  }

  get repairServicePurchase() {
    return $(`//*[@content-desc = '購買維修服務' or @content-desc = 'Purchase Repair Service']`);
  }

  customerSupportSubMenu(subMenu: ShopSubMenu) {
    return this[subMenu];
  }

  get whatsappContactPage() {
    return $(`
      //android.webkit.WebView[contains(@text, 'WhatsApp')]
      | //android.widget.Image[@content-desc = 'WhatsApp.com']
    `);
  }

  get scheduleRepairPage() {
    return $(`//android.webkit.WebView[@text = 'Queue Management System' or contains(@text, 'Book Appointment')]`);
  }

  get serviceCenterLocatorPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Find a Samsung Service Center')]`);
  }

  get warrantyInformationPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Samsung Product Warranty Information')]`);
  }

  get outOfWarrantyRepairPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Out of Warranty Repair Charges')]`);
  }

  get repairServicePurchasePage() {
    return $(`//android.widget.TextView[@text = '全部 Care Pack']`);
  }

  get sparePartsCostPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Price of repair parts for Samsung phones')]`);
  }

  get selfHelpGuidePage() {
    return $(`
      //android.webkit.WebView[contains(@text, 'aisearch')]
      | //android.widget.Button[contains(@text, 'Support')]
    `);
  }

  get studentStorePage() {
    return $(`//android.widget.Button[
      contains(@content-desc, 'Education Offers') or
      contains(@content-desc, 'Student Store') or
      contains(@content-desc, 'Student store') or
      contains(@content-desc, 'Samsung Education Shop') or
      contains(@content-desc, 'Samsung Student Store') or
      contains(@content-desc, 'Promotion') or
      contains(@content-desc, 'Sklep Samsung dla Edukacji') or
      contains(@content-desc, '教育優惠7折起')
    ]
    | //android.view.View[
      @content-desc = 'Vérifiez votre courriel d’étudiant' or
      @content-desc = 'Prepárate para la vida en el campus' or
      @content-desc = 'Club Samsung Estudiantes' or
      @content-desc = 'Gear up for  school life' or
      @content-desc = 'Verifikasi email pelajar kamu' or
      @content-desc = 'epp_educationMKV' or
      @content-desc = 'EDU EPP MKV' or
      @content-desc = 'Prepárate para la vida académica' or
      @content-desc = 'Education site' or
      @content-desc = 'ยืนยันอีเมลนักเรียนของคุณ' or
      @content-desc = 'Welcome to Samsung for Education Store' or
      @content-desc = "Welcome to Samsung's Education Store" or
      @content-desc = 'EPPLoginEDU' or
      @content-desc = 'Confirma o teu email de estudante' or
      @content-desc = 'Xác nhận email của bạn' or
      @content-desc = 'メールアドレスを承認する' or
      @content-desc = 'Välkommen till Samsung Student Shop'
    ]
    | ${HEADER_REGION_XPATH}/android.view.View[@content-desc = 'Student Store' or @content-desc = 'Student store']
    | //android.widget.TextView[
      contains(@text, 'Eğitim İndirim Programı’na kaydolmak') or
      @text = 'Sign in to IDMe'
    ]`
  );
  }

  get corporateStorePage() {
    return $(`//android.widget.Button[
        contains(@content-desc, 'Corporate Store') or
        contains(@content-desc, 'Corporate offer') or
        contains(@content-desc, 'Samsung Corporate Shop') or
        contains(@content-desc, 'İş Ortaklarına Özel Mağaza')
      ] 
      | //android.widget.TextView[
        @text = '歡迎來到 Samsung 合作伙伴商店' or
        @text = 'Welcome to Samsung Enterprise Partnership Store' or
        @text = 'Sign in to IDMe'
      ]
      | //android.view.View[
        @content-desc = 'eppsme MKV' or
        @content-desc = 'Partner EPP MKV' or
        @content-desc = 'ยืนยันอีเมลพนักงาน' or
        @content-desc='Xác nhận email của bạn'
      ]
      |
      ${HEADER_REGION_XPATH}/android.view.View[@content-desc = 'Corporate Store']`
    );
  }

  get vipStorePage() {
    return $(
      `${HEADER_REGION_XPATH}/android.view.View/android.widget.Button[contains(@content-desc, 'VIP Offers') or contains(@content-desc, 'VIP offers')]`
    );
  }

  get inStoreModePage() {
    return $(
      `//android.view.View[(
        contains(@content-desc, 'In-Store Mode!') or
        contains(@content-desc, 'โหลด In-Store!') or
        contains(@content-desc, 'Chế độ cửa hàng!')
      ) and .//android.widget.Button ]`
    );
  }

  get samsungPlusPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Samsung +')]`);
  }

  get samsungCarePlusPage() {
    return $(`//android.webkit.WebView[contains(@text, 'Samsung Care+')]`);
  }

  get samsungLivePage() {
    return $(`//android.webkit.WebView[
        contains(@text, 'Samsung Live') or
        contains(@text, 'Live Shopping') or
        contains(@text, 'Live Shop') or
        contains(@text, 'LiveShop')
      ] 
      | ${HEADER_REGION_XPATH}/android.view.View[@content-desc='Samsung Live'] 
      | //android.view.View[@content-desc='Live Shop'] 
      | //android.widget.Button[contains(@content-desc, 'Live Shop')]`
    );
  }

  get offerPage() {
    return new OfferLocator().categoryTabBar;
  }

  get moreSamsungAppsPage() {
    return $(`//android.widget.ImageView[
      contains(@content-desc, 'Samsung Health') or
      contains(@content-desc, '三星健康') or
      contains(@content-desc, 'Samsung Members')
    ]`);
  }

  get supportHomePage() {
    return $(`//android.webkit.WebView[
      contains(@text, 'Product Help & Support') or
      contains(@text, 'مساعدة ودعم المنتج') or
      contains(@text, 'دعم المنتج') or
      contains(@text, 'Hilfe & Support für Produkte') or
      contains(@text, 'Hilfe und Support für Samsung Produkte') or
      contains(@text, 'Hulp en ondersteuning voor producten') or
      contains(@text, 'Aide et assistance produit') or
      contains(@text, 'Aide et assistance : produits') or
      contains(@text, 'Ayuda y soporte del producto') or
      contains(@text, 'Ayuda y soporte') or
      contains(@text, 'Soporte y ayuda con tus productos Samsung') or
      contains(@text, 'Soporte Remoto') or
      contains(@text, 'Podpora a nápověda k produktům') or
      contains(@text, 'Pomoc dotycząca') or
      contains(@text, 'assistência técnica') or
      contains(@text, 'Ajutor și asistență pentru produs') or
      contains(@text, 'Produktdesign och Support') or
      contains(@text, 'ความช่วยเหลือและการสนับสนุนผลิตภัณฑ์ซัมซุง') or
      contains(@text, 'Ürün Yardımı ve Destek') or
      contains(@text, 'Trợ giúp và hỗ trợ sản phẩm') or
      contains(@text, '產品支援') or
      contains(@text, 'Terméktámogatás') or
      contains(@text, 'Samsung Product Helps & Online Support') or
      contains(@text, 'תמיכה')
    ]
    | //android.widget.TextView[contains(@text, 'Supporto')]
    | //android.webkit.WebView[contains(@text, 'Temukan Bantuan & Support Produk')]//.//android.widget.Image[@content-desc='Samsung Support']
    | //android.webkit.WebView[contains(@text, 'Ayuda y soporte')]/.//android.widget.Image[@content-desc='Soporte Samsung']
    | //android.webkit.WebView[contains(@text, 'Contattaci | Supporto ufficiale Samsung')]//.//android.widget.TextView[@text='Contattaci']
    | //android.webkit.WebView[contains(@text, 'Support Home') and @package='com.android.chrome']`
    );
  }

  get shopQnAPage() {
    return $(`//android.webkit.WebView[
      contains(@text, 'Samsung Online Shop Support') or
      contains(@text, 'Shop FAQ') or
      contains(@text, 'Soutien aux achats en ligne Samsung') or
      contains(@text, 'Soporte de la tienda en línea de Samsung') or
      contains(@text, 'Soporte de la Tienda Samsung') or
      contains(@text, 'Samsung podpora e-shopu') or
      contains(@text, 'FAQ Shop - Assistance Samsung Shop') or
      contains(@text, 'Samsung webáruház támogatás') or
      contains(@text, 'FAQ Toko Online Samsung') or
      contains(@text, 'Supporto Samsung Shop') or
      contains(@text, 'Wsparcie sklepu internetowego') or
      contains(@text, 'Suporte Loja Samsung') or
      contains(@text, 'asistenta magazin online') or
      contains(@text, 'FAQ คำถามที่พบบ่อย - Samsung Online Shop') or
      contains(@text, 'Samsung Online Mağaza Desteği') or
      contains(@text, '三星商城常見問題') or
      contains(@text, 'Samsung Online Shop Help & Support FAQs') or
      contains(@text, 'Hỗ trợ cửa hàng trực tuyến Samsung') or
      contains(@text, 'תמיכת Samsung ישראל | Samsung ישראל') or
      contains(@text, 'Sıkça Sorulan Sorular')
    ]
    | //android.widget.TextView[contains(@text, 'Frequently asked questions') and @package='com.android.chrome']
    `);
  }

  get contactPage() {
    return $(`//android.webkit.WebView[
      contains(@text, 'Contact Us') or
      contains(@text, 'help contact us') or
      contains(@text, 'Help&Contact Us') or
      contains(@text, 'Help & Contact Us') or
      contains(@text, 'Kontaktiere uns') or
      contains(@text, 'Neem contact op met onze support afdeling') or
      contains(@text, 'Neem contact op') or
      contains(@text, 'Contactez-nous') or
      contains(@text, 'Ayuda y soporte del producto') or
      contains(@text, 'Ayuda y contacto') or
      contains(@text, 'Ayuda y soporte') or
      contains(@text, 'Contáctanos') or
      contains(@text, 'Kontaktuj nás') or
      contains(@text, 'Samsung Kontakt') or
      contains(@text, 'Atención al Cliente') or
      contains(@text, 'Contact Samsung') or
      contains(@text, 'NZ Online Support and Customer Service') or
      contains(@text, 'Kontakt z nami') or
      contains(@text, 'Contacte-nos') or
      contains(@text, 'Contact | Ajutor și asistență') or
      contains(@text, 'تواصل معنا') or
      contains(@text, 'Contact Us for Support') or
      contains(@text, 'Kontakta oss') or
      contains(@text, 'Contact Us - Call, Email, or Chat with Us Online') or
      contains(@text, 'ช่องทางติดต่อสอบถามเกี่ยวกับผลิตภัณฑ์ซัมซุง') or
      contains(@text, 'Trợ giúp và Liên hệ') or
      contains(@text, 'SAMSUNG | 三星電子 香港') or
      contains(@text, 'Lépj velünk kapcsolatba') or
      contains(@text, "צור קשר")
    ]
    | //android.webkit.WebView[contains(@text, 'Temukan Bantuan & Support Produk')]//.//android.widget.TextView[@text='Chat']
    | //android.webkit.WebView[contains(@text, 'Contattaci | Supporto ufficiale Samsung')]//.//android.widget.TextView[@text='Contattaci']
    | //android.webkit.WebView[contains(@text, 'Ayuda y soporte')]/.//android.view.View[contains(@resource-id, 'contact')]
    | //android.webkit.WebView[contains(@text, 'Contact Us') and @package='com.android.chrome']
    `);
  }

  get servicesPage() {
    return $(`//*[@class = 'android.view.View' and @content-desc = 'Online Support']`);
  }

  shopMenu(menu: ShopMenu) {
    return this[menu];
  }

  footerMenuRows(rowLabel: string) {
    return $$(`//*[./*/android.view.View[@content-desc = "${rowLabel}"]]/*/android.view.View[@content-desc != ""]`);
  }

  shopMenuPage(menu: ShopMenuPage) {
    return this[`${menu}Page`];
  }

  get customerSupportItems() {
    return $$(`
      //android.view.View[@clickable = 'true' and preceding-sibling::android.view.View[@clickable = 'false' and @content-desc != '']]
      | //android.view.View[@content-desc = 'Online Support']//android.widget.ImageView[@clickable = 'true']
    `);
  }

  customerSupportItem(label: string) {
    return $(`
      //android.view.View[@clickable = 'true' and @content-desc = "${label}"]
      | //android.view.View[@content-desc = 'Online Support']//android.widget.ImageView[@clickable = 'true' and @content-desc = "${label}"]
    `);
  }

  moreSamsungAppIcon(name: string) {
    return $(`//android.widget.ImageView[starts-with(@content-desc,'${name}')]`);
  }

  get moreSamsungAppIcons() {
    return $$('//android.widget.ImageView[@content-desc]');
  }

  get countryMenu() {
    return $(`//android.view.View[
      contains(@content-desc, 'country/') or
      contains(@content-desc, 'pays/') or
      contains(@content-desc, 'país/') or
      contains(@content-desc, 'paese/') or
      contains(@content-desc, 'land/') or
      contains(@content-desc, 'negara/') or
      contains(@content-desc, 'البلد') or
      contains(@content-desc, 'الدولة') or
      contains(@content-desc, 'země/') or
      contains(@content-desc, 'ország/') or
      contains(@content-desc, '国/') or
      contains(@content-desc, 'țară/') or
      contains(@content-desc, 'quốc gia/') or
      contains(@content-desc, '國家')
    ]`);
  }
}