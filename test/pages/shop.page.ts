import { BasePage } from './base.page';
import { OnboardingPage } from './onboarding.page';
import { LoginPage } from './login.page';
import { SHOP_SUB_MENUS, ShopLocator, ShopCategory, type ShopMenu, type ShopMenuPage, type ShopSubMenu } from '../locators/shop.locator';
import type { LoadedSite } from '../../config/site';
import { flingToStart, flingToEnd, scrollDown, swipeByBoundary, scrollByBoundary, tapAtCoordinates } from '../helpers/gesture.helper'
import {
  switchToNative,
  getDetailedWebViewWindows,
  isOnSite,
  targetPackage,
} from '../helpers/context.helper';
import { closeExternalBrowserIfOpen, forceStopPackage, getBrowserPages } from '../helpers/device.helper';
import { currentSiteCode } from '../helpers/tc-filter.helper';
import {
  clickElement,
  clickIfDisplayed,
  elementsContaining,
  getElementLabel,
  isDisplayedOrFalse,
  waitForDisplayedOrFalse,
} from '../helpers/element.helper';
import { markFailed, markFailedAndStop } from '../helpers/report.helper';
export type CategoryMismatch = string;
export type { ShopMenu };

/** Icon name to expected Android package. */
const MORE_SAMSUNG_APPS = [
  { labels: ['Smart Switch'], packageName: 'com.sec.android.easyMover' },
  { labels: ['SmartThings'], packageName: 'com.samsung.android.oneconnect' },
  { labels: ['Samsung Health', '三星健康', 'Samsung Health (S Health)'], packageName: 'com.sec.android.app.shealth' },
  { labels: ['Bixby'], packageName: 'com.samsung.android.bixby.agent' },
  { labels: ['Samsung Wallet', '三星钱包'], packageName: 'com.samsung.android.spay' },
  { labels: ['Samsung Browser', '三星浏览器', '三星瀏覽器', 'Samsung ブラウザ'], packageName: 'com.sec.android.app.sbrowser' },
  { labels: ['Galaxy Store', '三星应用商店'], packageName: 'com.sec.android.app.samsungapps' },
  { labels: ['PENUP'], packageName: 'com.sec.penup' },
  { labels: ['Samsung Members', '盖乐世社区'], packageName: 'com.samsung.android.voc' },
  { labels: ['Samsung TV Plus'], packageName: 'com.samsung.android.tvplus' },
  {
    labels: ['Samsung Find', 'Samsung Zoeken', 'Buscador de Samsung'],
    packageName: 'com.samsung.android.app.find',
  },
  { labels: ['Samsung Notes'], packageName: 'com.samsung.android.app.notes' },
  { labels: ['Samsung Pass'], packageName: 'com.samsung.android.samsungpass' },
  { labels: ['Samsung Cloud', '三星云', '三星雲端', 'Samsungクラウド'], packageName: 'com.samsung.android.scloud' },
  {
    labels: [
      'Find My Mobile',
      'Find my mobile',
      'البحث عن هاتفي المحمول.',
      'Zoek mijn mobiel',
      'Traçage du mobile',
      'Localizar mi móvil',
      '查找我的手机',
      'Najít moje mobilní zařízení',
      'Buscar mi móvil',
      '尋找我的手機',
      'Mobil megkeresése',
      'Temukan Ponsel Saya',
      'Trova dispositivo personale',
      'Znajdź mój telefon',
      'Buscar meu telefone',
      'Găsire dispozitiv mobil',
      'البحث عن هاتفي المحمول',
      'Hitta min mobila enhet',
      'ค้นหาโทรศัพท์ส่วนตัว',
      'Cihazımı Bul',
      'Tìm di động của bạn',
      'אתר את הנייד שלי',
      '端末リモート追跡',
    ],
    packageName: 'com.samsung.android.fmm',
  },
  {
    labels: [
      'Call & text on other devices',
      'الاتصال وإرسال رسائل نصية على أجهزة أخرى',
      'Anrufe/SMS auf anderen Geräten',
      'Bel/sms op andere apparaten',
      'Appels/SMS sur autres appar.',
      'Appels/textos sur autres appar.',
      'Llamadas/mensajes en otros disp.',
      'Volání a zprávy na dal. zař.',
      'Llamadas/mensajes en otros disp',
      '在其他裝置上通話與收發文字訊息',
      'Hívás és üzenet más eszközön',
      'Chiam. e testo su altri disp.',
      'Poł. i SMS-y na innych urz.',
      'Chamadas e msg noutros disp.',
      'Apel./mes. text pe alte disp.',
      'Ring och skriv på annan enhet',
      'โทรและส่งข้อความบนอุปกรณ์อื่น',
      'Başka cihazlarda arama/mesaj',
      '跨裝置接續通話與簡訊',
      'Gọi & n.tin trên t.bị khác',
      'שיחות וטקסטים במכשירים אחרים',
    ],
    packageName: 'shopApp',
  },
  { labels: ['Samsung Visit in', 'Samsung Visit In'], packageName: 'com.samsung.android.ipsgeofence' },
  {
    labels: [
      'Group Sharing',
      'مشاركة المجموعة',
      'Compartir con grupos',
      '群组分享',
      'Sdílení skupin',
      'Gruppenfreigabe',
      '群組共享',
      'Delen in groep',
      'Udostępnianie grupom',
      'Compartilhamento de grupos',
      'Partajare de grup',
      'Gruppdelning',
      'การแชร์ในกลุ่ม',
      'Grup Paylaşımı',
      'Chia sẻ nhóm',
      'Berbagi Grup',
      'グループ共有',
    ],
    packageName: 'groupSharing',
  },
] as const;

/** URL path of menus that open inside the app WebView, where the native tree shows no page text (e.g. UK). Same English paths in every country. */
export const SHOP_MENU_URL_PATHS: Partial<Record<ShopMenuPage, string[]>> = {
  samsungCarePlus: ['/samsung-care-plus'],
  // CA opens /live-shopping
  samsungLive: ['/samsung-live', '/live-shopping', '/offer/live/'],
  supportHome: ['/support/'],
  contact: ['/support/contact', '#contact', '/info/contactus'],
  shopQnA: ['/shop-faq'],
  // HK_EN Partnership Store opens a WebView sign-in page with no store name in the native tree
  corporateStore: ['/multistore/', 'api.id.me/'],
  // US EPP stores open the ID.me sign-in
  studentStore: ['api.id.me/'],
  scheduleRepair: ['/bookappointment'],
  outOfWarrantyRepair: ['/out-of-warranty-repair-charges'],
  sparePartsCost: ['/spare-part-pricing-list-for-repair'],
  repairServicePurchase: ['/care-pack/'],
};

type CustomerSupportItem = { label: string; subMenu?: ShopSubMenu };

/** Play Store / Galaxy Store — an app-install redirect counts as a pass. */
const STORE_PACKAGES = [
  'com.android.vending',
  'com.sec.android.app.samsungapps',
  'com.sec.android.app.samsungappsmini',
];


/** Same-meaning words between a menu and its page. Landing URLs stay English (`/shop-faq`, `/support/contact`) — do not add per-country labels here. */
export const SAME_MENU_WORDS = [
  ['inbox', 'notification', 'notificações', 'notificação', 'הודעות', 'התראות'],
  ['interest', 'category', 'like', 'intérêt', 'catégorie', 'zajm', 'thich', '兴趣', '興趣', 'erdeklod', 'zainteres', 'interes', 'สนใจ', 'עניי', '興味', 'preferencias', 'اهتمام'],
  ['cookie', 'privacy', 'témoin', 'خصوصية', 'datenschutz', 'donnée', 'privasi', 'soukrom', 'confidential', 'rieng', '隐私', '隱私', '私隱', 'adatved', 'suti', 'prywatn', 'คุกกี้', 'ส่วนตัว', 'integritet'],
  ['location', 'geographique', 'localisation'],
  ['contact', 'اتصل', 'hubungi', 'kontakt', 'lien', '联系', '聯絡', 'ติดต่อ', 'ulas'],
  ['legal', 'قانونية', 'rechtlich', 'utilisation', 'pravni', 'phap', '法律', 'jogi', 'prawn', 'juridic', 'utilizare', 'กฎหมาย', 'กฏหมาย', '服务条款'],
  ['term', 'condition', 'podmink', 'bedingung', 'khoan', '条款', '條款', 'feltetel', 'warunk', 'regulamin', 'conditii', 'ข้อกำหนด', 'เงื่อนไข', 'tnc', 'شروط', 'villkor', 'תנאי'],
  ['license', 'licence', 'رخصة', 'licenc', 'ใบอนุญาต'],
  ['version', 'verze', 'phien', '版本', 'verzio', 'wersja', 'versiun', 'เวอร์ชัน', 'เวอร์ชั่น'],
];

/** Strips combining marks so é/á match e/a. */
export function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** True when `pageName` (title or URL) contains `word`, or a URL token shares a 4-letter stem (Términos → terms-and-conditions). */
export function pageHasWord(pageName: string, word: string): boolean {
  const folded = foldAccents(pageName);
  if (folded.includes(word)) {
    return true;
  }
  if (word.length < 4) {
    return false;
  }
  const stem = word.slice(0, 4);
  return folded.split(/[^a-z0-9]+/).some((token) => token.length >= 4 && (token.startsWith(stem) || word.startsWith(token.slice(0, 4))));
}

/** Words taken from a menu name, plus SAME_MENU_WORDS aliases. Apostrophes split tokens; Arabic ال / لل prefixes are dropped. */
export function getMenuWords(menuName: string): string[] {
  const fillers = ['and', 'for', 'the', 'you', 'your', 'mes'];
  const words: string[] = [];
  for (const raw of foldAccents(menuName).split(/[^\p{L}\p{N}]+/u)) {
    const word = raw.replace(/^(وال|لل|بال|كال|فال|ال)/, '');
    if (word.length > 2 && !fillers.includes(word)) {
      words.push(word.length > 4 ? word.replace(/e?s$/, '') : word);
    }
  }
  const core = words.length > 0 ? words : [foldAccents(menuName).replace(/[\s'"]/g, '')];
  const aliases: string[] = [];
  for (const word of core) {
    const group = SAME_MENU_WORDS.find((names) =>
      names.some((name) => {
        const n = foldAccents(name);
        return n === word || n.startsWith(word) || word.startsWith(n) || (n.length >= 2 && word.includes(n));
      })
    );
    if (group) {
      aliases.push(...group.map(foldAccents));
    }
  }
  return aliases.length > 0 ? [...core, ...aliases] : core;
}

export class ShopPage extends BasePage {
  protected readonly shoplocator = new ShopLocator();
  /** WebView pages open before the last menu click — page checks only read pages opened after it. */
  protected readonly knownPageIds = new Set<string>();
  private readonly knownPageUrls = new Map<string, string>();

  /** Remembers the WebView pages open now, so the next page check only reads what the next click opens. */
  protected async saveWebViewBaseline(): Promise<void> {
    this.knownPageIds.clear();
    this.knownPageUrls.clear();
    for (const page of await getBrowserPages()) {
      this.knownPageIds.add(page.id);
      this.knownPageUrls.set(page.id, page.url.split('?')[0]);
    }
  }

  /**
   * Polls up to 10s until the opened page contains one of the words.
   * A newly opened WebView page (or another app) is judged by its title / URL only; otherwise the native screen elements are searched.
   */
  protected async waitForPageContaining(words: readonly string[]): Promise<{ pass: boolean; actual: string }> {
    let actual = '';
    const pass = await driver
      .waitUntil(
        async () => {
          const pageNames = await this.getOpenedPageNames();
          if (pageNames.length === 0) {
            actual = await this.findElementContaining(words);
            return actual !== '';
          }
          const matched = pageNames.find((name) => words.some((word) => pageHasWord(name, word)));
          actual = `page "${matched ?? pageNames.join(' | ')}"`;
          return matched !== undefined;
        },
        { timeout: 10000, interval: 500 }
      )
      .then(() => true, () => false);
    return { pass, actual: actual || 'no element contains the words' };
  }

  /** Label of the first screen element containing one of the words; BNB tabs are skipped since they show on every page. Accents are folded so Versión matches version. */
  private async findElementContaining(words: readonly string[]): Promise<string> {
    const bnbHome = this.bnbLocator.menu('home');
    const bnbTop = (await bnbHome.isExisting()) ? (await bnbHome.getLocation()).y : Infinity;
    const match = async (element: WebdriverIO.Element): Promise<string> => {
      const { y } = await element.getLocation().catch(() => ({ y: Infinity }));
      if (y >= bnbTop) {
        return '';
      }
      const label = ((await element.getText().catch(() => '')) || (await element.getAttribute('content-desc').catch(() => '')) || '').trim();
      return label && words.some((word) => pageHasWord(label, word)) ? `element "${label.replace(/\n/g, ' / ').trim()}"` : '';
    };
    for (const element of await elementsContaining(words)) {
      const found = await match(element);
      if (found) {
        return found;
      }
    }
    let checked = 0;
    for (const element of await $$('//android.view.View[string-length(@content-desc) > 2] | //android.widget.TextView[string-length(@text) > 2]')) {
      if (++checked > 40) {
        break;
      }
      const found = await match(element);
      if (found) {
        return found;
      }
    }
    return '';
  }

  /** Title and URL of each WebView page opened since the click, plus the package (and Chrome URL) of another app in front; empty for a native page. */
  protected async getOpenedPageNames(): Promise<string[]> {
    const names: string[] = [];
    for (const page of await getBrowserPages()) {
      const url = page.url.split('?')[0];
      if (!this.knownPageIds.has(page.id) || this.knownPageUrls.get(page.id) !== url) {
        names.push(page.title, url);
      }
    }
    const currentPackage = await driver.getCurrentPackage().catch(() => '');
    if (currentPackage !== targetPackage()) {
      names.push(currentPackage);
      const browserUrl = await this.getBrowserUrl();
      if (browserUrl) {
        names.push(browserUrl);
      }
    }
    return names;
  }

  /** URL shown in the Chrome address bar (without query); empty when Chrome is not in front. */
  private async getBrowserUrl(): Promise<string> {
    const urlBar = this.headerLocator.browserUrlBar;
    // isExisting does not wait, so a missing bar costs no implicit wait
    if (!(await urlBar.isExisting())) {
      return '';
    }
    const browserUrl =
      ((await urlBar.getText().catch(() => '')) ||
        (await urlBar.getAttribute('text').catch(() => '')) ||
        (await getElementLabel(urlBar))) ??
      '';
    return browserUrl.trim().split('?')[0] ?? '';
  }

  /** Shop tab -> L0 category -> L1 subcategory, down to the PF list. */
  async openCategory(category: ShopCategory): Promise<void> {
    await this.selectBnbMenu('shop');

    const path = this.shoplocator.categoryPath(currentSiteCode(), category);
    // L0 is required; L1 is optional — some sites land on PF from L0 alone, so L1 is tapped only when present
    await clickElement($(path.L0), { timeout: 15000 });
    await clickIfDisplayed($(path.L1), 5000);
  }

  /** Verifies the L1 list of `category` is shown (the L1 item openCategory taps). */
  async verifyCategoryL1Page(category: ShopCategory): Promise<void> {
    await switchToNative();
    const path = this.shoplocator.categoryPath(currentSiteCode(), category);
    const shown = await waitForDisplayedOrFalse($(path.L1), { timeout: 5000 });
    console.log(`[verifyCategoryL1Page] expected=${category} L1 list actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'PASS' : 'FAIL'}`);
    markFailedAndStop([{ label: `${category} L1 list not shown`, pass: shown }], 'verifyCategoryL1Page');
  }

  /** Verifies the Shop (L0) page is shown by its header title. */
  async verifyShopPage(timeoutMs = 5000): Promise<void> {
    const shown = await driver
      .waitUntil(() => this.isOnShop(), { timeout: timeoutMs, interval: 500 })
      .then(() => true, () => false);
    console.log(`[verifyShopPage] expected=Shop actual=${shown ? 'Shop' : 'not Shop'} result=${shown ? 'PASS' : 'FAIL'}`);
    markFailedAndStop([{ label: 'Shop page not shown', pass: shown }], 'verifyShopPage');
  }

  /** Shop -> first L0 category. */
  async openFirstCategory(): Promise<void> {
    await clickElement(this.shoplocator.L0Categories[0], { timeout: 15000 });
  }

  /**
   * Category names of the current depth: L0 tiles on Shop, L1 rows on an L0 page (empty when the L0 opened a PF).
   * Reads the visible ones, scrolls while new names appear, then flings back to the top so the first one can be tapped.
   */
  async getCategories(depth: 'L0' | 'L1', maxScrolls = 5): Promise<string[]> {
    await switchToNative();
    const items = () => (depth === 'L0' ? this.shoplocator.L0Categories : this.shoplocator.L1Categories);
    // L0 tiles always exist; L1 rows may not (PF), so that wait is short
    await driver
      .waitUntil(async () => (await items().length) > 0, { timeout: depth === 'L0' ? 10000 : 3000, interval: 500 })
      .catch(() => undefined);

    const names: string[] = [];
    let scrolled = false;
    for (let scroll = 0; scroll <= maxScrolls; scroll++) {
      const before = names.length;
      for (const item of await items()) {
        const name = ((await item.getAttribute('content-desc').catch(() => '')) ?? '').trim();
        if (name && name !== 'null' && !names.includes(name)) {
          names.push(name);
        }
      }
      if (names.length === before || scroll === maxScrolls || !(await scrollDown().catch(() => false))) {
        break;
      }
      scrolled = true;
    }
    if (scrolled) {
      await flingToStart();
    }

    if (depth === 'L0') {
      markFailedAndStop([{ label: 'No L0 category was found on the Shop page', pass: names.length > 0 }], 'getCategories');
    }
    console.log(`[getCategories] ${depth}=[ ${names.join(', ')} ]`);
    return names;
  }

  /** Taps the L0 tile / L1 row, scrolling down to it (then from the top once). Records a mismatch when it is not found. */
  async selectCategory(mismatches: CategoryMismatch[], depth: 'L0' | 'L1', name: string): Promise<boolean> {
    await switchToNative();
    const item = this.shoplocator.category(depth, name);
    const scrollTo = async (): Promise<boolean> => {
      for (let scroll = 0; scroll < 3; scroll++) {
        if (await isDisplayedOrFalse(item)) {
          return true;
        }
        if (!(await scrollDown().catch(() => false))) {
          break;
        }
      }
      return isDisplayedOrFalse(item);
    };

    // Back can leave the list scrolled past the item, so look once more from the top
    const shown = (await scrollTo()) || (await flingToStart().then(scrollTo));
    if (!shown) {
      console.log(`[ FAIL ] [selectCategory] ${depth} "${name}" not found`);
      mismatches.push(`${depth} category not found: ${name}`);
      return false;
    }
    await clickElement(item);
    return true;
  }

  /** The category page (L1 list or PF) shows the selected name as its title: L1 when given, else L0. */
  async verifyCategoryTitle(mismatches: CategoryMismatch[], L0Title: string, L1Title?: string): Promise<boolean> {
    const expectedTitle = L1Title ?? L0Title;
    const shown = await waitForDisplayedOrFalse(this.shoplocator.categoryTitle(expectedTitle), { timeout: 5000 });
    console.log(`[verifyCategoryTitle] expected="${expectedTitle}" actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'PASS' : 'FAIL'}`);
    if (!shown) {
      mismatches.push(L1Title ? `L1 title mismatch: ${L0Title} > ${L1Title}` : `L0 title mismatch: ${L0Title}`);
    }
    return shown;
  }

  /**
   * Back to Shop (L0) or to the L1 list of `L0category`, checking only that page's title — up to 3 Backs (BC/PD → PF → L1 takes 2).
   * When it does not arrive, reopens it from the BNB Shop tab and records a mismatch.
   */
  async backTo(mismatches: CategoryMismatch[], target: 'L0' | 'L1', L0category: string): Promise<void> {
    const arrived = () =>
      target === 'L0' ? this.isOnShop() : isDisplayedOrFalse(this.shoplocator.categoryTitle(L0category));
    await switchToNative();
    if ((await arrived()) || (await this.pressBackUntil(arrived, 3))) {
      return;
    }

    console.log(`[ FAIL ] [backTo] ${target} not reached with Back — reopening from Shop`);
    mismatches.push(`Back did not return to ${target}${target === 'L1' ? ` (${L0category})` : ''}. Returned to shop.`);
    await this.selectBnbMenu('shop');
    if (target === 'L1') {
      await this.selectCategory(mismatches, 'L0', L0category);
    }
  }

  /** True when the header title matches the Shop title texts (BasePage.titleTexts.SHOP). */
  async isOnShop(): Promise<boolean> {
    return this.matchesHeaderTitle('SHOP');
  }

  /** Selects Shop on BNB, then verifies the Shop header title. */
  async prepareShopPage(timeoutMs = 5000): Promise<void> {
    await switchToNative();
    if (await this.isOnShop()) {
      return;
    }
    await markFailedAndStop(() => this.selectBnbMenu('shop'), '[prepareShopPage] Shop tab not available on BNB');

    const ready = await driver
      .waitUntil(() => this.isOnShop(), { timeout: timeoutMs, interval: 500 })
      .then(() => true, () => false);
    markFailedAndStop([{ label: 'Shop not shown (header title does not match)', pass: ready }], 'prepareShopPage');
  }

  /** Footer menus the site shows (sites-data shopMenuList). */
  getShopMenus(site: LoadedSite): ShopMenu[] {
    const menuList = site.shopMenuList ?? {};
    return (Object.keys(menuList) as ShopMenu[]).filter((menu) => menuList[menu]);
  }

  /** The Shop footer must have as many menu rows as shopMenuList enables — catches menus added to the app (e.g. AE Samsung Live). */
  async verifyShopMenuCount(site: LoadedSite): Promise<void> {
    await switchToNative();
    const expected = this.getShopMenus(site);
    await flingToEnd();
    const known: string[] = [];
    for (const menu of expected) {
      if (await this.shoplocator.shopMenu(menu).isExisting()) {
        known.push(await getElementLabel(this.shoplocator.shopMenu(menu)));
      }
    }
    let labels: string[] = [];
    if (known.length) {
      for (const row of await this.shoplocator.footerMenuRows(known[0])) {
        labels.push((await row.getAttribute('content-desc')) ?? '');
      }
    }
    // The country row of multi-country apps (and the CA_FR province row) is in the same footer but is not a menu
    const countryRow = (await getElementLabel(this.shoplocator.countryMenu)).toLowerCase();
    labels = labels.filter((label) => label.trim().toLowerCase() !== countryRow && !label.toLowerCase().startsWith('province/'));
    const unexpected = labels.filter((label) => !known.some((name) => name.toLowerCase() === label.toLowerCase()));
    const pass = labels.length === expected.length && !unexpected.length;
    console.log(`[verifyShopMenuCount] expected=${expected.length} [${expected.join(', ')}] actual=${labels.length} [${labels.join(', ')}] unexpected=[${unexpected.join(', ')}] result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'Shop menus differ from site data', pass, detail: `expected ${expected.length}, actual ${labels.length}, not in data: ${unexpected.join(', ') || 'none'}` }], 'verifyShopMenuCount');
  }

  /** Scrolls until the menu is visible and taps it; false (recorded as a failure) when the menu is not on Shop. */
  async selectShopMenu(menu: ShopMenu): Promise<boolean> {
    await switchToNative();
    const menuElement = this.shoplocator.shopMenu(menu);
    await this.scrollUntilMenuVisible(menuElement);
    const clicked = await clickElement(menuElement, { timeout: 3000 }).then(() => true, () => false);
    markFailed([{ label: `menu not found on Shop: ${menu}`, pass: clicked }], 'selectShopMenu');
    return clicked;
  }

  /** The landing page is shown natively, or the app WebView opened the menu's URL. */
  async verifyShopMenuPage(menu: ShopMenuPage): Promise<void> {
    await switchToNative();
    const urlPaths = SHOP_MENU_URL_PATHS[menu] ?? [];
    const siteCode = currentSiteCode();
    let actual = 'not shown';
    const shown = await driver
      .waitUntil(
        async () => {
          if (await isDisplayedOrFalse(this.shoplocator.shopMenuPage(menu))) {
            actual = 'native page';
            return true;
          }
          if (!urlPaths.length) {
            return false;
          }
          // IN support pages open in Chrome instead of the app WebView
          const urls = [await this.getBrowserUrl(), ...(await getDetailedWebViewWindows()).map((window) => window.url)];
          const pathMatched = urls.filter((url) => urlPaths.some((path) => url.includes(path)));
          // A samsung.com page must be this site's (CN once opened the /sec/ support page); language sites may use the base country page (AE_AR → /ae/)
          const url = pathMatched.find(
            (href) => !href.includes('samsung.com') || isOnSite(href, siteCode) || isOnSite(href, siteCode.split('_')[0])
          );
          if (url) {
            actual = url.split('?')[0] ?? url;
            return true;
          }
          if (pathMatched[0]) {
            actual = `other site page ${pathMatched[0].split('?')[0]}`;
          }
          return false;
        },
        { timeout: 10000, interval: 1000 }
      )
      .then(() => true, () => false);
    console.log(`[verifyShopMenuPage] menu=${menu} expected=${menu}Page${urlPaths.length ? ` or ${urlPaths.join(' or ')}` : ''} actual=${actual} result=${shown ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: `${menu}: landing page not shown`, pass: shown, detail: actual }], 'verifyShopMenuPage');
  }

  /** Customer Support items on screen (expanded list or Online Support page), each with the sub-menu its label belongs to. */
  async getCustomerSupportItems(): Promise<CustomerSupportItem[]> {
    await driver
      .waitUntil(async () => (await this.shoplocator.customerSupportItems.length) > 0, { timeout: 5000, interval: 500 })
      .catch(() => undefined);
    const items: CustomerSupportItem[] = [];
    for (const element of await this.shoplocator.customerSupportItems) {
      // Raw label is kept for the click: some items end with spaces (TR, IL)
      const label = (await element.getAttribute('content-desc')) ?? '';
      if (label.trim()) {
        items.push({ label, subMenu: await this.findCustomerSupportSubMenu(label.trim()) });
      }
    }
    console.log(`[getCustomerSupportItems] [ ${items.map((item) => `${item.label}=${item.subMenu ?? 'unmapped'}`).join(', ')} ]`);
    return items;
  }

  /** Sub-menu whose locator matches the item with this label on screen. */
  private async findCustomerSupportSubMenu(label: string): Promise<ShopSubMenu | undefined> {
    for (const subMenu of SHOP_SUB_MENUS) {
      const element = this.shoplocator.customerSupportSubMenu(subMenu);
      if ((await element.isExisting()) && ((await element.getAttribute('content-desc')) ?? '').trim() === label) {
        return subMenu;
      }
    }
    return undefined;
  }

  /** Taps the item with this label; false (recorded as a failure) when it is not found. Re-opens Customer Support if Back closed it. */
  async selectCustomerSupportItem(label: string): Promise<boolean> {
    await switchToNative();
    if ((await this.shoplocator.customerSupportItems.length) === 0) {
      await this.prepareShopPage();
      await this.selectShopMenu('customerSupport');
    }
    const item = this.shoplocator.customerSupportItem(label);
    await this.scrollUntilMenuVisible(item, 3);
    const shown = await isDisplayedOrFalse(item);
    markFailed([{ label: `customerSupport item not found: ${label}`, pass: shown }], 'selectCustomerSupportItem');
    if (!shown) {
      return false;
    }
    await this.saveWebViewBaseline();
    // Tiles only react on their left (icon/label) part — a center tap on a wide row is ignored
    const { x, y } = await item.getLocation();
    const { width, height } = await item.getSize();
    await tapAtCoordinates(Math.round(x + width * 0.2), Math.round(y + height / 2));
    return true;
  }

  /** After a sub-menu click: the list must be gone and the page must contain a word of the menu name. */
  protected async verifyDetailPageOpened(
    menuName: string,
    isListGone: () => Promise<boolean>,
    acceptedNames: readonly string[] = []
  ): Promise<void> {
    // Folded like the page name, so Japanese voiced marks (プ → フ) still match
    const words = [...getMenuWords(menuName), ...acceptedNames.map(foldAccents)];
    const listGone = await isListGone();
    const { pass, actual } = listGone
      ? await this.waitForPageContaining(words)
      : { pass: false, actual: 'still on the sub-menu list' };
    console.log(`[verifyDetailPageOpened] menu="${menuName}" expected=page containing "${words.join('" or "')}" actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: `sub-menu page not opened: ${menuName}`, pass, detail: actual }], 'verifyDetailPageOpened');
  }

  /** The page opened from a Customer Support item; an item not in SHOP_SUB_MENUS fails as a menu new to the app. */
  async verifyCustomerSupportPage(item: CustomerSupportItem): Promise<void> {
    if (!item.subMenu) {
      console.log(`[verifyCustomerSupportPage] item="${item.label}" expected=mapped sub-menu actual=unmapped result=FAIL`);
      markFailed([{ label: `unmapped Customer Support item: ${item.label}`, pass: false }], 'verifyCustomerSupportPage');
      return;
    }
    await this.verifyShopMenuPage(item.subMenu);
  }

  /** External browser/app is closed, otherwise Android Back (skipped when already on Shop). */
  async closeShopMenuPage(): Promise<void> {
    await switchToNative();
    if (await closeExternalBrowserIfOpen()) {
      return;
    }
    if (!(await this.isOnShop())) {
      await driver.back();
    }
  }

  /**
   * Tap each More Samsung Apps icon
   * and check the launched Android package (store packages also pass).
   */
  async verifyMoreSamsungApps(): Promise<void> {
    await switchToNative();
    const shopPackage = targetPackage();
    const names = await this.collectMoreSamsungAppNames();
    console.log(`[verifyMoreSamsungApps] apps=[ ${names.join(', ')} ]`);
    await swipeByBoundary('down', 1);

    for (const name of names) {
      const app = MORE_SAMSUNG_APPS.find((entry) => (entry.labels as readonly string[]).includes(name));
      if (!app) {
        markFailed([{ label: `More Samsung Apps: unmapped app "${name}"`, pass: false }], 'verifyMoreSamsungApps');
        continue;
      }

      const icon = this.shoplocator.moreSamsungAppIcon(name);
      if (!(await isDisplayedOrFalse(icon)) && !(await this.scrollToMoreSamsungApp(icon))) {
        markFailed([{ label: `More Samsung Apps: icon not on screen "${name}"`, pass: false }], 'verifyMoreSamsungApps');
        continue;
      }

      const expected = this.expectedMoreSamsungAppPackages(app.packageName);
      await clickElement(icon, { timeout: 5000 }).catch(() => undefined);
      const actual = await this.launchedPackage(expected, shopPackage);
      const pass = expected.includes(actual) || STORE_PACKAGES.includes(actual);
      console.log(`[verifyMoreSamsungApps] ${name} expected=${expected.join(',')} actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
      markFailed(
        [{ label: `More Samsung Apps: "${name}" did not open its app`, pass, detail: `expected ${expected.join(' / ')}, actual ${actual || 'nothing'}` }],
        'verifyMoreSamsungApps'
      );
      if (actual && actual !== shopPackage) {
        await forceStopPackage(actual);
        await driver
          .waitUntil(async () => (await driver.getCurrentPackage().catch(() => '')) === shopPackage, { timeout: 3000, interval: 300 })
          .catch(() => undefined);
      }
    }

    await swipeByBoundary('down', 1);
  }

  private expectedMoreSamsungAppPackages(packageName: string): string[] {
    if (packageName === 'shopApp') {
      return [targetPackage()];
    }
    if (packageName === 'groupSharing') {
      return ['com.samsung.android.mobileservice', 'com.samsung.android.fmm'];
    }
    return [packageName];
  }

  /** Waits 3s after the tap so the app is fully shown, and up to 5s more if the shop app is still in front. */
  private async launchedPackage(expected: string[], shopPackage: string): Promise<string> {
    await driver.pause(1000);
    let actual = String((await driver.getCurrentPackage().catch(() => '')) ?? '');
    if ((actual && actual !== shopPackage) || expected.includes(shopPackage)) {
      return actual;
    }
    await driver
      .waitUntil(
        async () => {
          actual = String((await driver.getCurrentPackage().catch(() => '')) ?? '');
          return actual !== '' && actual !== shopPackage;
        },
        { timeout: 5000, interval: 500 }
      )
      .catch(() => undefined);
    return actual;
  }

  /** Icon names across the whole More Samsung Apps list (swipes until no new name appears). */
  private async collectMoreSamsungAppNames(maxSwipes = 5): Promise<string[]> {
    const names = new Set<string>();
    for (let swipe = 0; swipe < maxSwipes; swipe += 1) {
      const sizeBefore = names.size;
      for (const icon of await this.shoplocator.moreSamsungAppIcons) {
        const name = String((await icon.getAttribute('content-desc').catch(() => '')) ?? '').split('\n')[0]?.trim();
        if (name) names.add(name);
      }
      await swipeByBoundary('up', 1);
      await driver.pause(1000);
      if (sizeBefore === names.size) break;
    }
    return [...names];
  }

  private async scrollToMoreSamsungApp(icon: ChainablePromiseElement): Promise<boolean> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await swipeByBoundary('up', 1);
      if (await isDisplayedOrFalse(icon)) {
        return true;
      }
    }
    return false;
  }

  /** Opens Shop > Country and confirms `countryName` (e.g. "Chile (Español)"). */
  async changeCountry(countryName: string): Promise<void> {
    await this.prepareShopPage();

    const menu = this.shoplocator.countryMenu;
    if (!(await isDisplayedOrFalse(menu))) {
      await this.scrollUntilMenuVisible(menu);
    }
    await markFailedAndStop(
      () => clickElement(menu, { timeout: 5000 }),
      `[changeCountry] Country menu not found`
    );

    await new OnboardingPage().selectCountry(countryName);
  }

  /** Shop footer country row must show the country name (text before the language parenthesis). */
  async verifyCountry(countryName?: string): Promise<void> {
    // Single-country apps (no countryName in site data) have no country to compare
    if (!countryName) {
      console.log('[verifyCountry] no countryName for this site — skipped');
      return;
    }
    const { pass, expected, actual } = await this.readCountry(countryName);
    console.log(`[verifyCountry] expected="${expected}" actual="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'shop country did not change', pass, detail: `expected "${expected}", actual "${actual}"` }],
      'verifyCountry'
    );
  }

  /** True when the Shop footer country row already shows this country (no country to select). */
  async isCountrySelected(countryName: string): Promise<boolean> {
    const { pass, expected, actual } = await this.readCountry(countryName);
    console.log(`[isCountrySelected] expected="${expected}" actual="${actual}" selected=${pass}`);
    return pass;
  }

  /** Suite setup: switches the app to the site country via Shop > Country when another one is shown, then clears the first-visit screens. */
  async preconditionSiteCountry(countryName?: string): Promise<void> {
    // Single-country apps (CN, IN, US) have no country to select
    if (!countryName || (await this.isCountrySelected(countryName))) {
      console.log('[preconditionSiteCountry] site country already set — skipped');
      return;
    }
    const onboardingPage = new OnboardingPage();
    const loginPage = new LoginPage();
    await this.changeCountry(countryName);
    await onboardingPage.clickAssuranceCancelIfShown();
    await onboardingPage.selectTrustArcCookie('accept');
    await onboardingPage.agreeToPrivacyAndTerms();
    await loginPage.loginOnSelectProfileIfShown();
    await loginPage.skipPurpose(30000);
    await this.dismissOverlays();
    await this.verifyCountry(countryName);
  }

  /** Reads the Shop footer country row and compares it with the country name (text before the language parenthesis). */
  private async readCountry(countryName: string): Promise<{ pass: boolean; expected: string; actual: string }> {
    await this.prepareShopPage();
    const menu = this.shoplocator.countryMenu;
    const shown = (await isDisplayedOrFalse(menu)) || (await this.scrollUntilMenuVisible(menu));
    const expected = countryName.match(/^(.*?)\s\(/)?.[1]?.trim() || countryName.trim();
    const actual = shown ? await getElementLabel(menu) : '';
    return { pass: shown && actual.toLowerCase().includes(expected.toLowerCase()), expected, actual };
  }

  /** Scroll until the footer menu is on screen (displayed, not just in the tree). */
  private async scrollUntilMenuVisible(
    menuElement: ChainablePromiseElement,
    maxScroll = 10
  ): Promise<boolean> {
    for (let i = 0; i < maxScroll; i += 1) {
      if (await waitForDisplayedOrFalse(menuElement, { timeout: 2000 })) {
        return true;
      }
      await scrollByBoundary('down', 1, { left: 250, top: 400, width: 200, height: 800 }, 2);
    }
    return isDisplayedOrFalse(menuElement);
  }
}
