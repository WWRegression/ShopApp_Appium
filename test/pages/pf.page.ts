import { BasePage } from './base.page';
import { PfLocator } from '../locators/pf.locator';
import { BcLocator } from '../locators/bc.locator';
import { PdLocator } from '../locators/pd.locator';
import { switchToNative, getCurrentWebViewPage } from '../helpers/context.helper';
import { scrollByBoundary, scrollDown, scrollListDown } from '../helpers/gesture.helper';
import { currentSiteCode } from '../helpers/tc-filter.helper';
import { normalizeText, isExactTokenMatch, stripMarkerText, normalizeProductName, parsePriceToNumber } from '../helpers/data.helper';
import { clickElement, getElementLabel, isDisplayedOrFalse, scrollUntilVisible, waitForDisplayedOrFalse, readDisplayedText } from '../helpers/element.helper';
import { markFailed, markFailedAndStop, type FieldCheck } from '../helpers/report.helper';
import { ShopPage, type CategoryMismatch } from './shop.page';
import { BcPage } from './bc.page';
import { PdPage } from './pd.page';

export type PfFilterKind = 'price' | 'product' | 'resolution';
export type PfSortKind = 'price' | 'rating';

/** One filter option. `count` is the product total shown on Apply. */
export type PfFilterChoice = { kind: PfFilterKind; value: string; count: number };

/** One sort option. Price sort is high to low. */
export type PfSortChoice = { kind: PfSortKind; value: string };

type PfProduct = { name: string; sku: string; price: number; rating: number; outOfStock: boolean };

/** One node of the native page source, kept to what PF card parsing needs. */
type PfSourceNode = { cls: string; desc: string; top: number; children: PfSourceNode[] };

/** A PF card as read from one screen. `labels` holds the child descs only when the title was missing. */
type PfCardSight = PfProduct & { top: number; titleFrom: string; labels: string[] };

/** SKU and title of the PF card whose wishlist heart was tapped. */
export type PfWishlistItem = { sku: string; deviceName: string };

const FILTER_EXCEPTION_KEYWORDS: Record<string, string[]> = {
  'galaxy z': ['fold', 'flip', 'فولد', 'فليب'],
  fhd: ['flip', 'فليب', 'a57'],
  'fhd+': ['s25'],
  qxga: ['fold', 'فولد'],
};

const PRICE_BELOW_WORDS = ['below', 'under', 'less', 'up to', 'น้อยกว่า', '以下', 'moins', "jusqu'à", '低於', 'legfeljebb', 'do', '<'];

const OUT_OF_STOCK_WORDS = [
  'agotado', 'ausverkauft', 'brak w magazynie', 'esaurito', 'en rupture de stock', 'hàng không bán',
  'inventario', 'není na skladě', 'niet op voorraad', 'nicht auf lager', 'no disponible', 'nincs készleten',
  'rupture de stock', 'slut i lager', 'stoc epuizat', 'stok habis', 'stokta yok', 'stock', 'غير متاح',
  'نفذ من المخزون', '售罄', '缺货', 'สินค้าหมดชั่วคราว', 'אזל במלאי', 'out of stock',
];

export type PfTabTarget = { tab: string } | { product: string };
/** How the spec picks a PF card; matchPfCard only compares text. */
export type PfCardQuery =
  | { mode: 'first'; exclude?: boolean }
  | { mode: 'contains'; text: string }
  | { mode: 'exact'; product: string; exclusiveOnly?: boolean }
  | { mode: 'watch'; device: string; connectivity?: string; caseSize?: string };

/** Cards `first` skips with exclude: bundles / out of stock / multi-device cards, US Re-Newed (opens a PD), and the US Zip Code bar that can match while PF loads. */
const PF_FIRST_EXCLUDE_KEYWORDS = [
  'set',
  'bundle',
  'e-voucher',
  'duo',
  'sin inventario',
  'out of stock',
  'nicht auf lager',
  'esaurito',
  'agotado',
  '缺货',
  '+',
  're-newed',
  'change zip code',
];

/** Site → the "Online Exclusive" phrase shown on PF cards. */
const ONLINE_EXCLUSIVE_TEXT_BY_SITE: Record<string, string> = {
  AE_AR: 'فقط عبر samsung.com',
  BE: 'Online Exclusive',
  BE_FR: 'Online Exclusive',
  NL: 'Online Exclusive',
  CA_FR: 'Uniquement sur Samsung.com',
  PL: 'ekskluzywnym kolorze tylko',
  CL: 'Exclusivo en Samsung.com',
  CN: '专属色',
  CZ: 'Pouze na samsung.cz',
  ES: 'Exclusivo Online',
  FR: 'Couleur exclusive',
  HK: '網上商店限定',
  HU: 'Online exkluzív',
  NZ: 'Online Channel Exclusive',
  IN: 'Special Colour',
  MX: 'Disponible solo en Samsung.com',
  PE: 'Disponible solo en Samsung.com',
  PT: 'Exclusivo Samsung.com',
  TR: "Samsung.com'a özel",
  TW: '三星商城限定',
  VN: 'chỉ có tại Samsung.com',
  JP: 'Samsung.com限定',
  SA: 'حصرياً عبر الإنترنت',
  RO: 'Exclusiv pe Samsung.com',
};

export class PfPage extends BasePage {
  private readonly pflocator = new PfLocator();
  private readonly bcLocator = new BcLocator();
  private readonly pdLocator = new PdLocator();

  shopPage = new ShopPage();
  bcPage = new BcPage();
  pdPage = new PdPage();

  /** Scrolls the PF list, taps the first card matching query and returns its product name. */
  async selectPfCard(query: PfCardQuery, maxScrolls = 30): Promise<string> {
    await switchToNative();

    for (let attempt = 0; attempt < maxScrolls; attempt += 1) {
      for (const card of await this.pflocator.productGrid) {
        const { desc, name } = await this.readPfCard(card);
        // Exclude keywords are checked on the product name: the UK desc holds SKU / rating / price instead
        const text = query.mode === 'first' && query.exclude ? name : desc;
        if (!this.matchPfCard(text, query)) {
          continue;
        }
        console.log(`[selectPfCard] name="${name}"`);
        await driver.pause(1000);
        const image = this.pflocator.pfCardImage(card);
        if (await isDisplayedOrFalse(image)) {
          await image.click();
        } else {
          // Left side of the card, away from Compare / wishlist
          await card.click({ x: Math.round((await card.getSize()).width / 6) });
        }
        return name;
      }
      await scrollDown();
    }

    throw new Error(`PF card not matched: ${JSON.stringify(query)}`);
  }

  /** Taps the first PF card (with exclude, skipping the PF_FIRST_EXCLUDE_KEYWORDS cards) and returns its normalized product name. */
  async selectFirstPfCard(exclude = false): Promise<string | null> {
    if (!(await this.isPfCardDisplayed())) {
      return null;
    }
    return normalizeProductName(await this.selectPfCard({ mode: 'first', exclude }));
  }

  /** Price on the first visible PF card. Does not scroll the list, so a following selectPfCard({ mode: 'first' }) hits the same card. */
  async getFirstCardPrice(): Promise<number> {
    await switchToNative();
    await this.isPfCardDisplayed();
    const [card] = [...(await this.pflocator.productGrid)];
    if (!card) {
      return NaN;
    }
    const cardDesc = ((await card.getAttribute('content-desc').catch(() => '')) ?? '').trim();
    const priceText = this.isPriceLabel(cardDesc)
      ? cardDesc
      : await this.firstContentDesc([...(await this.pflocator.cardPrices(card))]);
    const price = priceText ? this.parseCardPrice(priceText) : NaN;
    console.log(`[getFirstCardPrice] priceText="${priceText}" price=${price}`);
    return price;
  }

  /** desc and product name of a PF card; the name is the title view when the card has one (UK), else the desc. */
  private async readPfCard(card: WebdriverIO.Element): Promise<{ desc: string; name: string }> {
    const raw = ((await card.getAttribute('content-desc').catch(() => '')) ?? '').trim();
    // Appium returns "null" for a card the list has just re-rendered
    const desc = raw === 'null' ? '' : raw;
    // US / CN / IN: the desc is the name and the child view is the Compare / wishlist button
    if (['US', 'CN', 'IN'].includes(currentSiteCode())) {
      return { desc, name: desc };
    }
    const title = this.pflocator.pfCardTitle(card);
    const titleText = (await title.isExisting().catch(() => false))
      ? ((await title.getAttribute('content-desc').catch(() => '')) ?? '').trim()
      : '';
    return { desc, name: titleText || desc };
  }

  private matchPfCard(rawText: string, query: PfCardQuery): boolean {
    const text = normalizeText(rawText);
    if (!text) return false;

    switch (query.mode) {
      case 'first':
        return !query.exclude || !PF_FIRST_EXCLUDE_KEYWORDS.some((keyword) => text.includes(keyword));

      case 'contains':
        return text.includes(normalizeText(query.text));

      case 'watch': {
        const textNoSpace = text.replace(/\s+/g, '');
        const device = normalizeText(query.device).replace(/\s+/g, '');
        const connectivity = query.connectivity ? normalizeText(query.connectivity).replace(/\s+/g, '') : '';
        const caseSize = query.caseSize ? normalizeText(query.caseSize).replace(/\s+/g, '') : '';

        let ok = Boolean(device) && textNoSpace.includes(device);
        if (connectivity) ok = ok && textNoSpace.includes(connectivity);
        if (caseSize) ok = ok && textNoSpace.includes(caseSize);
        return ok;
      }

      case 'exact': {
        const product = normalizeText(query.product);
        if (!query.exclusiveOnly) {
          return isExactTokenMatch(text, product);
        }
        const exclusiveText = normalizeText(this.getOnlineExclusiveText(currentSiteCode()));
        if (!exclusiveText || !text.includes(exclusiveText)) return false;
        return isExactTokenMatch(stripMarkerText(text, exclusiveText), product);
      }
    }
  }

  /** Falls back to the English phrase for sites not in the table. */
  private getOnlineExclusiveText(siteCode: string): string {
    return ONLINE_EXCLUSIVE_TEXT_BY_SITE[siteCode.toUpperCase()] ?? 'Samsung.com only';
  }

  async getBcPdProductName(): Promise<string | null> {
    const { page } = await getCurrentWebViewPage({ waitMs: 10000 });

    if (page === 'pd') {
      await this.pdPage.preparePdPage().catch(() => undefined);
      return normalizeProductName(await readDisplayedText(() => this.pdLocator.summaryProductName));
    }
    if (page === 'bc') {
      await this.bcPage.prepareBcPage().catch(() => undefined);
      return normalizeProductName(await readDisplayedText(() => this.bcLocator.summaryDeviceName));
    }

    return null;
  }

  verifyProductNameMatch(
    mismatches: CategoryMismatch[],
    pfName: string | null,
    bcPdName: string | null,
    L0Title?: string,
    L1Title?: string,
  ): void {
    const where = `${L0Title ?? ''}${L1Title ? ` > ${L1Title}` : ''}`;
    if (pfName === null) {
      console.log(`[ FAIL ] [verifyProductNameMatch] ${where} PF card not shown`);
      mismatches.push(`PF card not shown: ${where}`);
      return;
    }
    if (!pfName) {
      console.log(`[ FAIL ] [verifyProductNameMatch] ${where} PF card name not read`);
      mismatches.push(`PF card name not read: ${where}`);
      return;
    }
    if (!bcPdName) {
      console.log(`[ FAIL ] [verifyProductNameMatch] ${where} BC/PD name not found`);
      mismatches.push(`BC/PD product name not found: ${where}`);
      return;
    }
    const pass = this.productNameIncludes(pfName, bcPdName);
    console.log(
      `${this.checkResult(pass)} [verifyProductNameMatch] ${where} expected="${pfName}" actual="${bcPdName}"`
    );
    if (pass) {
      return;
    }

    mismatches.push(
      `PF/PD product name mismatch: ${where} (PF: "${pfName}", BC/PD: "${bcPdName}")`
    );
  }

  /** The BC/PD opened from the PF card must show the card's product name. */
  async verifyBcPdProductName(pfName: string | null): Promise<void> {
    const bcPdName = await this.getBcPdProductName();
    const pass = this.productNameIncludes(pfName, bcPdName);
    console.log(`[verifyBcPdProductName] expected="${pfName}" actual="${bcPdName}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: 'BC/PD product name does not match the PF card', pass, detail: `PF "${pfName}", BC/PD "${bcPdName}"` }],
      'verifyBcPdProductName'
    );
  }

  private productNameIncludes(pfName: string | null, bcPdName: string | null): boolean {
    const pf = pfName?.trim().toLowerCase() ?? '';
    const bcPd = bcPdName?.trim().toLowerCase() ?? '';
    return Boolean(pf) && Boolean(bcPd) && (pf.includes(bcPd) || bcPd.includes(pf));
  }

  /** A SKU search must show that SKU on the PF card itself, not another option of the same model. */
  verifyPfSku(product: PfProduct | undefined, expectedSku: string): void {
    const actual = product?.sku ?? '';
    const pass = actual.toLowerCase() === expectedSku.toLowerCase();
    console.log(`[verifyPfSku] expected=${expectedSku} actual=${actual || 'none'} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'PF card does not show the searched SKU', pass, detail: `expected ${expectedSku}, PF card ${actual || 'none'}` }],
      'verifyPfSku'
    );
  }

  /** Verifies the PF page is shown (product cards displayed). */
  async verifyPfPage(): Promise<void> {
    await switchToNative();
    const shown = await this.isPfCardDisplayed();
    console.log(`${this.checkResult(shown)} [verifyPfPage] expected=PF cards actual=${shown ? 'shown' : 'not shown'}`);
    markFailedAndStop([{ label: 'PF cards not shown', pass: shown }], 'verifyPfPage');
  }

  async isPfCardDisplayed(): Promise<boolean> {
    return waitForDisplayedOrFalse(this.pflocator.productGrid[0], { timeout: 5000 });
  }

  /** Opens the filter popup. When filters are already selected, clears them and opens the popup again, then selects one option. */
  async applyFilter(): Promise<PfFilterChoice> {
    await this.openFilterPopup();
    const selected = await this.getSelectedFilterCount();
    if (selected > 0) {
      console.log(`[applyFilter] selected filters=${selected}`);
      await this.clickFilterClearAll();
      await this.openFilterPopup();
    }
    const before = await this.getFilterProductCount();
    const filter = await this.selectFirstFilter();
    const count = await this.waitForApplyCountUpdate(before);
    await this.clickFilterApply();
    return { ...filter, count };
  }

  /** Opens the sort popup beside the filter button and selects price, high to low. */
  async applySort(): Promise<PfSortChoice> {
    await this.clickSort();
    const sort = await this.selectPriceSort();
    await this.clickSortApply();
    return sort;
  }

  /**
   * Shop PF after filter and sort (no search). No Products tab or keyword check.
   * Apply count, filter match, then price order inside each stock group.
   */
  async verifyFilterAndSort(filter: PfFilterChoice, sort: PfSortChoice): Promise<void> {
    console.log('[verifyFilterAndSort] filter=', filter, 'sort=', sort);
    const products = await this.collectPfProducts();
    const failures: FieldCheck[] = [
      {
        label: 'PF card count does not match Filter count',
        pass: products.length === filter.count,
        detail: `Filter ${filter.count}, PF cards ${products.length}`,
      },
      ...this.checkFilter(products, filter),
      ...this.checkSortByStock(products, sort),
    ];
    console.log(
      `${this.checkResult(failures.every((failure) => failure.pass))} [verifyFilterAndSort] Filter count=${filter.count} | PFcards=${products.length} | filter=${filter.kind}:"${filter.value}" sort=${sort.kind}`
    );
    markFailed(failures, 'verifyFilterAndSort');
  }

  /** Products tab count and each card name contains a keyword. */
  async verifySearchResult(keywords: string[]): Promise<void> {
    console.log('[verifySearchResult] keywords=', keywords);
    const productCount = await this.getSearchProductCount();
    const { products, failures } = await this.verifySearchCards(keywords, [
      { label: 'Products tab', count: productCount },
    ]);
    console.log(
      `${this.checkResult(failures.every((failure) => failure.pass))} [verifySearchResult] Products tab=${productCount} | PFcards=${products.length}`
    );
    markFailed(failures, 'verifySearchResult');
  }

  /** After sort: Products tab count, keyword match, then price order inside each stock group. */
  async verifySearchResultAndSort(keywords: string[], sort: PfSortChoice): Promise<void> {
    console.log('[verifySearchResultAndSort] keywords=', keywords, 'sort=', sort);
    const productCount = await this.getSearchProductCount();
    const { products, failures } = await this.verifySearchCards(keywords, [
      { label: 'Products tab', count: productCount },
    ]);
    failures.push(...this.checkSortByStock(products, sort));
    console.log(
      `${this.checkResult(failures.every((failure) => failure.pass))} [verifySearchResultAndSort] Products tab=${productCount} | PFcards=${products.length} | sort=${sort.kind}`
    );
    markFailed(failures, 'verifySearchResultAndSort');
  }

  /** After filter: Apply count, keyword match, then the selected filter. Products tab stays the full total. */
  async verifySearchResultAndFilter(keywords: string[], filter: PfFilterChoice): Promise<void> {
    console.log('[verifySearchResultAndFilter] keywords=', keywords, 'filter=', filter);
    const { products, failures } = await this.verifySearchCards(keywords, [
      { label: 'Filter', count: filter.count },
    ]);
    failures.push(...this.checkFilter(products, filter));
    console.log(
      `${this.checkResult(failures.every((failure) => failure.pass))} [verifySearchResultAndFilter] Filter count=${filter.count} | PFcards=${products.length} | filter=${filter.kind}:"${filter.value}"`
    );
    markFailed(failures, 'verifySearchResultAndFilter');
  }

  /**
   * One collect for search PF. Compares each expected count to the card list, then checks keywords.
   * Callers add sort/filter checks on the same list.
   */
  private async verifySearchCards(
    keywords: string[],
    counts: { label: string; count: number }[]
  ): Promise<{ products: PfProduct[]; failures: FieldCheck[] }> {
    const products = await this.collectPfProducts();
    const countFailures: FieldCheck[] = counts.map(({ label, count }) => ({
      label: `PF card count does not match ${label} count`,
      pass: products.length === count,
      detail: `${label} ${count}, PF cards ${products.length}`,
    }));
    const keywordFailures = this.checkSearchKeywords(products, keywords);
    return { products, failures: [...countFailures, ...keywordFailures] };
  }

  private checkSortByStock(products: PfProduct[], sort: PfSortChoice): FieldCheck[] {
    return [
      ...this.checkSort(products.filter((product) => !product.outOfStock), sort, 'in stock'),
      ...this.checkSort(products.filter((product) => product.outOfStock), sort, 'out of stock'),
    ];
  }

  async clickFilter(): Promise<void> {
    await markFailedAndStop(
      () => clickElement(this.pflocator.filterIcon, { timeout: 10000 }),
      '[clickFilter] filter icon not found'
    );
    console.log('[clickFilter] filter popup opened');
  }

  /** Opens the filter popup. Closes a popup that is already up so the next open is a fresh one. */
  private async openFilterPopup(): Promise<void> {
    if (await this.isFilterPopupOpen()) {
      await clickElement(this.pflocator.filterPopupCloseButton, { timeout: 3000 });
      await driver.pause(500);
    }
    await this.clickFilter();
    const opened = await waitForDisplayedOrFalse(this.pflocator.filterApplyButton, { timeout: 5000 });
    markFailedAndStop([{ label: 'filter popup not opened', pass: opened }], 'openFilterPopup');
  }

  private async isFilterPopupOpen(): Promise<boolean> {
    const popup = [...(await this.pflocator.filterPopups)][0];
    if (!popup) {
      return false;
    }
    return popup.isDisplayed().catch(() => false);
  }

  /** Selected-filter count on the popup title, e.g. "Filters (3)". */
  private async getSelectedFilterCount(): Promise<number> {
    const label = await getElementLabel(this.pflocator.filterPopup);
    const count = Number(label.match(/\((\d+)\)/)?.[1] ?? 0);
    console.log(`[getSelectedFilterCount] label="${label}" count=${count}`);
    return count;
  }

  /** Clears a selection already checked when the filter popup opens. */
  async clickFilterClearAll(): Promise<void> {
    const clearAll = this.pflocator.filterClearAllButton;
    await markFailedAndStop(() => clickElement(clearAll, { timeout: 5000 }), '[clickFilterClearAll] Clear all not found');
    await driver.pause(1000);
    console.log('[clickFilterClearAll] cleared');
  }

  async clickFilterApply(): Promise<void> {
    const apply = this.pflocator.filterApplyButton;
    await markFailedAndStop(() => clickElement(apply, { timeout: 5000 }), '[clickFilterApply] Apply button not found');
    await driver.pause(1000);
    if (await isDisplayedOrFalse(apply)) {
      await clickElement(apply, { timeout: 5000 });
      await driver.pause(1000);
    }
    console.log('[clickFilterApply] applied');
  }

  async selectFilterOption(_option: string): Promise<void> {
    // TODO: Implement filter option selection
  }

  async selectSortOption(_option: string): Promise<void> {
    // TODO: Implement sort option selection
  }

  async selectPfTab(_target: PfTabTarget): Promise<void> {
    // TODO: Implement PF tab selection (isPfTabMatch / selectPfTabUs 참고)
  }

  isPfTabMatch(_tabLabel: string, _target: PfTabTarget): boolean {
    // TODO: Implement tab label matching helper for selectPfTab
    return false;
  }

  async selectPfTabUs(_target: PfTabTarget): Promise<void> {
    // TODO: Implement US-specific tab selection variant
  }

  async getPfCardInfo(part?: string): Promise<string | Record<string, string>> {
    // TODO: Implement PF card info readback
    return part ? '' : {};
  }

  async getPfCardList(): Promise<string[]> {
    // TODO: Implement PF card list readback
    return [];
  }

  /** Reads the product count from the "Products (10)" tab shown on search results; 0 when not shown. */
  async getSearchProductCount(): Promise<number> {
    await switchToNative();
    const productCount = this.pflocator.productCount;
    if (!(await waitForDisplayedOrFalse(productCount, { timeout: 15000 }))) {
      console.log('[getSearchProductCount] Products tab count not shown');
      return 0;
    }
    const digits = ((await productCount.getAttribute('content-desc')) ?? '').replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  }

  /** Product total written on the filter Apply button. */
  async getFilterProductCount(): Promise<number> {
    const label = await getElementLabel(this.pflocator.filterApplyButton);
    const count = this.parseApplyCount(label);
    console.log(`[getFilterProductCount] label="${label}" count=${count}`);
    return count;
  }

  /** Apply stays on the previous total until the filter selection is applied in the popup. */
  private async waitForApplyCountUpdate(previous: number): Promise<number> {
    let latest = previous;
    const updated = await driver
      .waitUntil(
        async () => {
          latest = await this.getFilterProductCount();
          return latest !== previous;
        },
        { timeout: 3000, interval: 500 }
      )
      .then(() => true, () => false);
    console.log(`[getFilterProductCount] previous=${previous} updated=${latest} result=${updated ? 'changed' : 'unchanged'}`);
    return latest;
  }

  private parseApplyCount(label: string): number {
    const numbers = label.match(/\d[\d.,]*/g);
    return numbers ? Number(numbers[numbers.length - 1].replace(/[.,]/g, '')) : 0;
  }

  async getPfTabs(): Promise<string[]> {
    // TODO: Implement PF tab list readback
    return [];
  }

  async getMatchedPfTabs(_product: string): Promise<string[]> {
    // TODO: Implement matched PF tab lookup
    return [];
  }

  async verifyNoSearchResultsFound(): Promise<void> {
    // TODO: Implement no-results verification
  }

  async verifyFilterApplied(_selected: string, _products?: string[]): Promise<void> {
    // TODO: Implement filter-applied verification
  }

  async verifySortApplied(_selected: string, _products?: string[]): Promise<void> {
    // TODO: Implement sort-applied verification
  }

  async verifyPfRedirect(_options: Record<string, string>): Promise<void> {
    // TODO: Implement PF redirect verification
  }

  async clickSort(): Promise<void> {
    await markFailedAndStop(
      () => clickElement(this.pflocator.sortIcon, { timeout: 10000 }),
      '[clickSort] sort button not found'
    );
    console.log('[clickSort] sort popup opened');
  }

  async clickSortApply(): Promise<void> {
    const apply = this.pflocator.sortApplyButton;
    await markFailedAndStop(() => clickElement(apply, { timeout: 5000 }), '[clickSortApply] Apply button not found');
    await driver.pause(1000);
    if (await isDisplayedOrFalse(apply)) {
      await clickElement(apply, { timeout: 5000 });
      await driver.pause(1000);
    }
    console.log('[clickSortApply] applied');
  }

  private async selectFirstFilter(): Promise<Omit<PfFilterChoice, 'count'>> {
    const found = await this.kindOfFilterOption();
    markFailedAndStop([{ label: 'no price, product, or resolution filter', pass: Boolean(found) }], 'selectFirstFilter');
    const { kind, option } = found!;
    await option.waitForDisplayed({ timeout: 5000 });
    await option.click();
    const chipShown = await waitForDisplayedOrFalse(this.pflocator.selectedFilterChip, { timeout: 3000 });
    const value = chipShown ? (await getElementLabel(this.pflocator.selectedFilterChip)).trim() : '';
    console.log(`[selectFirstFilter] ${kind}="${value}"`);
    return { kind, value };
  }

  /** First on-screen checkbox under a price, product, or resolution section. In stock is not one of these. */
  private async kindOfFilterOption(): Promise<{ kind: PfFilterKind; option: WebdriverIO.Element } | undefined> {
    const sections: { kind: PfFilterKind; options: ChainablePromiseArray }[] = [
      { kind: 'price', options: this.pflocator.priceOptions },
      { kind: 'product', options: this.pflocator.productOptions },
    ];
    for (let scroll = 0; scroll < 5; scroll += 1) {
      const shown: { kind: PfFilterKind; option: WebdriverIO.Element; top: number }[] = [];
      for (const section of sections) {
        for (const option of [...(await section.options)]) {
          if (!(await isDisplayedOrFalse(option))) {
            continue;
          }
          const { y } = await option.getLocation();
          shown.push({ kind: section.kind, option, top: y });
        }
      }
      shown.sort((a, b) => a.top - b.top);
      const first = shown[0];
      if (first) {
        console.log(`[kindOfFilterOption] ${first.kind}`);
        return first;
      }
      console.log(`[kindOfFilterOption] scroll ${scroll + 1}: no price, product, or resolution option`);
      if (!(await scrollDown())) {
        break;
      }
    }
    return undefined;
  }

  private async selectPriceSort(): Promise<PfSortChoice> {
    const option = this.pflocator.priceHighToLowOption;
    const shown = await this.scrollUntilShown(option, 5);
    markFailedAndStop([{ label: 'price sort option not found', pass: shown }], 'selectPriceSort');
    
    const value = (await getElementLabel(option)).trim();
    await clickElement(option, { timeout: 5000 });
    console.log(`[selectPriceSort] price="${value}"`);
    return { kind: 'price', value };
  }

  private async scrollUntilShown(element: ChainablePromiseElement, scrolls: number): Promise<boolean> {
    for (let attempt = 0; attempt <= scrolls; attempt += 1) {
      if (await isDisplayedOrFalse(element)) {
        return true;
      }
      await scrollDown();
    }
    return false;
  }

  /**
   * Name, SKU, price, rating and stock of every PF card.
   * Each scroll reads the page source once and parses the cards from it, so a card is never half-read while the list moves.
   * Cards merge by SKU: a title clipped on one scroll is filled from the next one.
   */
  async collectPfProducts(): Promise<PfProduct[]> {
    const tag = '[collectPfProducts]';
    await switchToNative();
    const products: PfProduct[] = [];
    /** Last child labels of a card seen without a title; printed only if the title never shows. */
    const untitledLabels = new Map<PfProduct, string[]>();
    // undefined, not '': a first screen with no card must not count as "unchanged"
    let previousSight: string | undefined;
    let unchanged = 0;
    const maxScrolls = 40;
    console.log(`${tag} start: read screen → parse cards → merge by SKU → scroll down, until the screen stops changing (max ${maxScrolls})`);
    for (let scroll = 1; scroll <= maxScrolls; scroll += 1) {
      // 1) One snapshot of the whole screen
      const rejected: string[] = [];
      const cards = this.parsePfCards(await driver.getPageSource(), rejected);
      console.log(`${tag} ── scroll ${scroll}: ${cards.length} card(s) on screen`);
      rejected.forEach((line) => console.log(`${tag}    not a card: ${line}`));

      // 2) Merge each card into the list
      let added = 0;
      for (const [index, card] of cards.entries()) {
        const at = `${tag}    card ${index + 1} (y=${card.top})`;
        if (!card.sku && !card.name) {
          console.log(`${at} SKIP no SKU and no title, price=${card.price}`);
          continue;
        }
        const seen = `sku=${card.sku || '-'} title="${card.name}" (${card.titleFrom}) price=${card.price} rating=${card.rating} stock=${card.outOfStock ? 'out' : 'in'}`;
        const stored = this.findPfProduct(products, card);
        if (!stored) {
          const product = { name: card.name, sku: card.sku, price: card.price, rating: card.rating, outOfStock: card.outOfStock };
          products.push(product);
          if (!card.name) {
            untitledLabels.set(product, card.labels);
          }
          added += 1;
          console.log(`${at} NEW    ${seen}`);
          continue;
        }
        if (!stored.name && !card.name) {
          untitledLabels.set(stored, card.labels);
        }
        // A clipped card can miss its title, SKU, price or rating; fill them from a later sight.
        const filled: string[] = [];
        if (!stored.name && card.name) {
          stored.name = card.name;
          filled.push(`title="${card.name}"`);
        }
        if (!stored.sku && card.sku) {
          stored.sku = card.sku;
          filled.push(`sku=${card.sku}`);
        }
        if (!stored.price && card.price) {
          stored.price = card.price;
          filled.push(`price=${card.price}`);
        }
        if (!stored.rating && card.rating) {
          stored.rating = card.rating;
          filled.push(`rating=${card.rating}`);
        }
        if (!stored.outOfStock && card.outOfStock) {
          stored.outOfStock = true;
          filled.push('stock=out');
        }
        const id = stored.sku || `"${stored.name}"`;
        console.log(filled.length > 0 ? `${at} FILL   ${id} ${filled.join(' ')}` : `${at} SAME   ${id}`);
      }
      console.log(`${tag}    → new=${added} total=${products.length}`);

      // 3) End check: the same cards at the same positions mean the list did not move
      // Rejected card-like nodes count too: a list of only unreadable cards still shows whether it moved.
      const sight = [...cards.map((card) => `${card.sku || card.name}@${card.top}`), ...rejected].join('|');
      if (sight === previousSight) {
        unchanged += 1;
        console.log(`${tag}    screen unchanged after scroll (${unchanged}/2)`);
        if (unchanged >= 2) {
          console.log(`${tag} end of list reached`);
          break;
        }
      } else {
        unchanged = 0;
        previousSight = sight;
      }

      // 4) Next page
      if (scroll === maxScrolls) {
        console.log(`${tag} WARN stopped at max ${maxScrolls} scrolls`);
        break;
      }
      await scrollListDown();
    }

    const list = products;
    console.log(`${tag} ── result`);
    list.forEach((product, index) => {
      console.log(
        `[collectPfProducts] [${index}] name="${product.name}" sku=${product.sku} price=${product.price} rating=${product.rating} stock=${product.outOfStock ? 'out' : 'in'}`
      );
    });
    for (const product of list.filter((item) => !item.name)) {
      console.log(`[collectPfProducts] WARN title not found sku=${product.sku} children=${JSON.stringify(untitledLabels.get(product) ?? [])}`);
    }
    console.log(`[collectPfProducts] done total=${list.length}`);
    return list;
  }

  /**
   * The stored product a card sight belongs to: same SKU, else same title.
   * A list card shows its SKU only on the wishlist heart at the top, so a card clipped at the top is matched by title,
   * as long as SKU and price do not contradict it.
   */
  private findPfProduct(products: PfProduct[], card: PfCardSight): PfProduct | undefined {
    const bySku = card.sku ? products.find((product) => product.sku === card.sku) : undefined;
    if (bySku || !card.name) {
      return bySku;
    }
    return products.find(
      (product) =>
        product.name === card.name &&
        (!product.sku || !card.sku) &&
        (!product.price || !card.price || product.price === card.price)
    );
  }

  /**
   * PF cards in one page source. A card is a View with a content-desc holding an image and a button or wishlist heart.
   * - Grid (2 per row): desc "$3,199.00\nSM-F966BDBEATS" (the title on CN).
   *   Children: wishlist button, image, title, rating image, color chips, storage chips, Buy.
   * - List (1 per row, IN): desc is the title. One ImageView wraps the wishlist View (no Button),
   *   rating "4.7(895)", price "₹32999.00\nSave …" and color chips.
   */
  private parsePfCards(source: string, rejected: string[] = []): PfCardSight[] {
    const cards: PfCardSight[] = [];
    const visit = (node: PfSourceNode): void => {
      // Looks like a card: a View with a label holding an image
      const candidate =
        node.desc !== '' &&
        node.cls.endsWith('View') &&
        !node.cls.endsWith('ImageView') &&
        this.hasDescendant(node, (child) => child.cls.endsWith('ImageView'));
      // Some cards have no wishlist and no Buy in view: AE services (price on the card desc),
      // AU list cards that cannot be wishlisted (price on a child, no SKU anywhere; merged by title).
      const anchored = this.isPriceLabel(node.desc) || this.hasDescendant(node, (child) =>
        child.cls.endsWith('Button') || this.isWishlistLabel(child.desc) || this.isPriceLabel(child.desc));
      const card = candidate && anchored ? this.parsePfCardNode(node) : undefined;
      if (card) {
        cards.push(card);
        return;
      }
      const before = cards.length;
      node.children.forEach(visit);
      // A card-like node that yielded no card, itself or inside: say why, so a card that never shows up can be traced.
      if (candidate && cards.length === before) {
        const reason = anchored ? 'no SKU and no price' : 'no wishlist, button or price';
        const labels = this.descendants(node).filter((child) => child.desc).map((child) => `${child.cls.split('.').pop()}:${child.desc.replace(/\n/g, ' / ')}`);
        rejected.push(`y=${node.top} "${node.desc.replace(/\n/g, ' / ')}" ${reason} children=${JSON.stringify(labels.slice(0, 6))}`);
      }
    };
    visit(this.parseSourceTree(source));
    return cards;
  }

  /** Fields of one card node. Returns undefined for a container that has neither a price nor a SKU. */
  private parsePfCardNode(card: PfSourceNode): PfCardSight | undefined {
    const nodes = this.descendants(card);
    const ownLines = card.desc.split('\n').map((line) => line.trim()).filter(Boolean);
    const wishlist = nodes.find((node) => this.isWishlistLabel(node.desc));
    // Services carry a non-SM code on their own desc line, e.g. "P-GT-LCXOS2EW" (AE repair / battery replacement).
    const ownSku = this.cardSku(card.desc) || (ownLines.find((line) => /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(line)) ?? '');
    const sku = ownSku || this.cardSku(wishlist?.desc ?? '');
    // BE writes the price as a bare number: "Black friday deal\n1409\nétait de 1549\nSM-…".
    // Trusted only on a desc that also carries the SKU, so a number elsewhere is never read as a price.
    const barePrice = ownSku ? ownLines.find((line) => /^\d{1,3}(?:[.\s  ]?\d{3})*(?:[.,]\d{1,2})?$/.test(line)) : undefined;
    // A child price node may be a badge ("SAVE $ 350.00") placed before the real price ("$ 1249.99\n$ 1599.99"), so prefer one with a bare price line
    const childPrices = nodes.map((node) => node.desc).filter((desc) => this.isPriceLabel(desc));
    const childPrice = childPrices.find((desc) => desc.split(/\r?\n/).some((line) => this.isPriceLabel(line) && !/\p{L}{4,}/u.test(line))) ?? childPrices[0];
    const priceText = this.pickPriceLine(ownLines) ?? barePrice ?? childPrice ?? '';
    if (!sku && !priceText) {
      return undefined;
    }

    const ratingIndex = nodes.findIndex((node) => node.cls.endsWith('ImageView') && this.isRatingLabel(node.desc));
    const ratingText = ratingIndex >= 0 ? nodes[ratingIndex].desc : '';
    const ratingMatch = ratingText.match(/(\d+(?:[.,]\d+)?)\s*\/\s*5/) ?? ratingText.match(/(\d+(?:\.\d+)?)/);

    // A desc with neither price nor SKU is the title itself (list cards, CN), whatever its wording.
    // A price/SKU desc never holds the title, only promos ("-10% met bf26"); its title is a child, or off screen until a later scroll.
    const descIsTitle = !ownSku && !ownLines.some((line) => this.isPriceLabel(line));
    const ownTitle = descIsTitle ? ownLines.find((line) => this.isProductLabel(line)) : undefined;
    const childTitle = this.cardTitleChild(card);
    const name = ownTitle ?? childTitle ?? '';
    const titleFrom = ownTitle ? 'card desc' : childTitle ? 'child' : 'off screen';

    const imageLabels = nodes.filter((node) => node.cls.endsWith('ImageView')).map((node) => node.desc);
    return {
      name,
      sku,
      price: priceText ? this.parseCardPrice(priceText) : 0,
      rating: Number((ratingMatch?.[1] ?? '0').replace(',', '.')),
      outOfStock: this.isOutOfStock([card.desc, name, ...imageLabels].join('\n')),
      top: card.top,
      titleFrom,
      labels: name ? [] : nodes.filter((node) => node.desc).map((node) => `${node.cls.split('.').pop()}:${node.desc.replace(/\n/g, ' / ')}`),
    };
  }

  /**
   * Title by position, not by wording, so "The Frame" or "Bespoke AI Jet" count as titles too.
   * Direct children of a card: [wishlist] [image] [TITLE] [rating] [color name] ... [Buy]. Chips sit deeper.
   * The title slot is after the image and before the rating. Without either anchor in view, the slot is unknown and the
   * title is left for a later scroll, so a lone color name ("Mint") on a clipped card is never taken.
   */
  private cardTitleChild(card: PfSourceNode): string | undefined {
    const children = card.children;
    const imageIndex = children.findIndex((node) => node.cls.endsWith('ImageView') && !this.isRatingLabel(node.desc));
    const ratingIndex = children.findIndex((node) => node.cls.endsWith('ImageView') && this.isRatingLabel(node.desc));
    if (imageIndex < 0 && ratingIndex < 0) {
      return undefined;
    }
    const slot = children.slice(imageIndex + 1, ratingIndex >= 0 ? ratingIndex : undefined);
    const labels = slot
      .filter((node) => !node.cls.endsWith('ImageView') && !node.cls.endsWith('Button') && this.isProductLabel(node.desc))
      .map((node) => node.desc);
    return labels[0];
  }

  /** Grid: "Rating 4.8 out of 5 / 4.8/5(12)". List: "4.7(895)". */
  private isRatingLabel(label: string): boolean {
    return /\/\s*5|rating/i.test(label) || /^\d(?:[.,]\d+)?\s*\(\d[\d,.]*\)$/.test(label.trim());
  }

  /** Minimal tree of a UiAutomator2 page source: class, content-desc, top edge. */
  private parseSourceTree(source: string): PfSourceNode {
    const root: PfSourceNode = { cls: 'root', desc: '', top: 0, children: [] };
    const stack: PfSourceNode[] = [root];
    const tag = /<(\/)?([\w.$]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/)?>/g;
    for (const [, closing, cls, attrs, selfClosing] of source.matchAll(tag)) {
      if (closing) {
        if (stack.length > 1) {
          stack.pop();
        }
        continue;
      }
      const attr = (name: string): string => this.decodeXml(attrs.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '');
      const node: PfSourceNode = {
        cls,
        // RTL sites wrap text in invisible direction marks: "Galaxy S26+‎", "‎512 GB‎"
        desc: attr('content-desc').replace(/[‎‏‪-‮⁦-⁩]/g, '').trim(),
        top: Number(attr('bounds').match(/^\[\d+,(\d+)\]/)?.[1] ?? 0),
        children: [],
      };
      stack[stack.length - 1].children.push(node);
      if (!selfClosing) {
        stack.push(node);
      }
    }
    return root;
  }

  private decodeXml(text: string): string {
    return text
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  /** Descendants in document order. */
  private descendants(node: PfSourceNode): PfSourceNode[] {
    return node.children.flatMap((child) => [child, ...this.descendants(child)]);
  }

  private hasDescendant(node: PfSourceNode, match: (child: PfSourceNode) => boolean): boolean {
    return node.children.some((child) => match(child) || this.hasDescendant(child, match));
  }

  /** Storage chips ("128 GB", "1 TB") are not model titles. Color chips such as "Cobalt Violet" are not either. */
  private isStorageLabel(label: string): boolean {
    return /^\d+(?:[.,]\d+)?\s*(?:gb|tb|mb)$/i.test(label.trim());
  }

  /** Model titles contain "Galaxy" or a digit. Color chips such as "Cobalt Violet" do not. */
  private isProductTitle(name: string): boolean {
    if (this.isStorageLabel(name)) {
      return false;
    }
    return /\d/.test(name) || /galaxy|갤럭시|جالاكسي|삼성|samsung/i.test(name);
  }

  /** SKU printed on the card, e.g. "SM-S948BZDBXXV" or the Re-Newed "SM5S947BZKGEUB". Color chips do not carry it. */
  private cardSku(cardDesc: string): string {
    return cardDesc.match(/\bSM-?[A-Z0-9]{8,}\b/)?.[0] ?? '';
  }

  /**
   * Product title on the card. A color chip such as "Xanh Sky Blue" is left out.
   * CN puts the title on the card content-desc. Other sites put it on a clickable child.
   */
  private async cardProductName(card: WebdriverIO.Element): Promise<string> {
    const labels: string[] = [];
    const cardDesc = ((await card.getAttribute('content-desc').catch(() => '')) ?? '').trim();
    if (this.isProductLabel(cardDesc)) {
      labels.push(cardDesc);
    }
    for (const node of [...(await this.pflocator.pfCardTitles(card))]) {
      const text = ((await node.getAttribute('content-desc').catch(() => '')) ?? '').trim();
      if (this.isProductLabel(text)) {
        labels.push(text);
      }
    }
    // Relative $$ sometimes skips the Galaxy line on bottom-row cards; read every descendant desc.
    if (!labels.some((label) => this.isProductTitle(label))) {
      for (const node of [...(await card.$$('.//*[@content-desc != ""]'))]) {
        const text = ((await node.getAttribute('content-desc').catch(() => '')) ?? '').trim();
        if (this.isProductLabel(text)) {
          labels.push(text);
        }
      }
    }
    const titles = labels.filter((label) => this.isProductTitle(label));
    const inside = titles.sort((a, b) => b.length - a.length)[0] ?? '';
    if (inside) {
      return inside;
    }
    const above = await this.titleAboveCard(card);
    if (above) {
      return above;
    }
    return this.titleUnderSkuCard(cardDesc);
  }

  /** Absolute fallback when relative child queries miss the Galaxy line under a SKU card. */
  private async titleUnderSkuCard(cardDesc: string): Promise<string> {
    const sku = this.cardSku(cardDesc);
    if (!sku) {
      return '';
    }
    const titles: string[] = [];
    for (const node of [
      ...(await $$(
        `//android.view.View[contains(@content-desc, '${sku}')]//*[self::android.view.View or self::android.widget.TextView][@content-desc != '']`
      )),
    ]) {
      const text = ((await node.getAttribute('content-desc').catch(() => '')) ?? '').trim();
      if (this.isProductLabel(text) && this.isProductTitle(text)) {
        titles.push(text);
      }
    }
    return titles.sort((a, b) => b.length - a.length)[0] ?? '';
  }

  /**
   * A card clipped at the top keeps the price and SKU, while the Galaxy title sits just above that node.
   * Stop at the previous card so its title is not reused.
   */
  private async titleAboveCard(card: WebdriverIO.Element): Promise<string> {
    const cardTop = await card.getLocation().then((point) => point.y).catch(() => 0);
    const above: { y: number; text: string }[] = [];
    for (const node of [...(await card.$$(`./preceding-sibling::android.view.View[@content-desc!='']`))]) {
      const text = ((await node.getAttribute('content-desc').catch(() => '')) ?? '').trim();
      const y = await node.getLocation().then((point) => point.y).catch(() => -1);
      if (text && y >= 0 && y < cardTop) {
        above.push({ y, text });
      }
    }
    above.sort((a, b) => b.y - a.y);
    for (const { text } of above) {
      if (this.isPriceLabel(text) || this.cardSku(text) || this.isWishlistLabel(text)) {
        break;
      }
      if (this.isProductLabel(text) && this.isProductTitle(text)) {
        return text;
      }
    }
    return '';
  }

  /** A title line. Prices, storage chips, and wishlist hearts are not titles. */
  private isProductLabel(label: string): boolean {
    // Energy label / product sheet links carry the SKU, product titles do not
    return Boolean(label) && !this.isPriceLabel(label) && !this.isStorageLabel(label) && !this.isWishlistLabel(label) && !this.cardSku(label);
  }

  /** Wishlist heart. The label carries the SKU, e.g. "Add to wishlist SM-A185FZKDEUB". */
  private isWishlistLabel(label: string): boolean {
    // Do not use a bare "XX-YYYY" regex: "FE-Enterprise" in a title would be treated as wishlist.
    return /(wishlist|souhaits|favoritos|deseos|keinginan|desideri|wunschliste|verlanglijst|życzeń|önskelista|yêu thích|dorințe|favori|desejos|愿望|願望|收藏|kívánság|přání|心愿)/i.test(
      label
    );
  }

  /** First match only. `$$` returns at once, so a missing child does not sit on `waitforTimeout`. */
  private async firstContentDesc(nodes: WebdriverIO.Element[]): Promise<string> {
    const found = nodes[0];
    if (!found) {
      return '';
    }
    return ((await found.getAttribute('content-desc').catch(() => '')) ?? '').trim();
  }

  /** Card content-desc on this PF is the price, e.g. "52.990.000 VND", "Rp10.499.000", "R 27 499,00", or "2,499.00 ⃁". */
  private isPriceLabel(label: string): boolean {
    // Codes need a word edge: "Enterprise" holds "rp", "Neuro" holds "eur".
    // NL/BE write whole euros without a symbol: "1609,-", "1.609,-" (a line of its own)
    const wholeEuros = /^\d{1,3}(?:[.\s]?\d{3})*,-$/m.test(label);
    // Upper-case ISO codes only, so words such as "try" or "all" are not codes: "4,799.00 AED"
    const isoCode = /\b(?:AED|SAR|QAR|KWD|BHD|OMR|EGP|JOD|MAD|TND|DZD|TRY|PLN|CZK|HUF|RON|BGN|SEK|NOK|DKK|CHF|GBP|UAH|KZT|MYR|SGD|HKD|TWD|CNY|JPY|INR|IDR|PHP|THB|AUD|NZD|CAD|MXN|BRL|ARS|CLP|COP|PEN|ZAR|ILS)\b/;
    // SE writes "15 990 kr"
    const krona = /\d\s*kr\b/.test(label);
    // Local symbols written after the number: CZ "37 790,00 Kč", PL "zł", HU "Ft", RO "lei", BG "лв", RS "din", UA "₴", KZ "₸", TR "₺".
    // Must touch the number and end the word, so "Ftp" or a word starting "lei…" is not a price.
    // Symbols written before the number: PE "S/ 5,299.00", BO "Bs. 1.299", CR "₡", PY "₲", MY "RM7,699.00". Case-sensitive, touching the number.
    const prefixSymbol = /(?:\bS\/|\bBs\.?|\bRM|₡|₲)[\s ]?\d/.test(label);
    // Case-sensitive: "Ft" is forint, "3 ft" is feet.
    const localSymbol = /\d[\s  ]*(?:Kč|zł|Ft|lei|лв\.?|din\.?|₴|₸|₺)(?!\p{L})/u.test(label);
    // Arabic-script symbols on ar sites: AED د.إ, SAR ر.س, QAR ر.ق, KWD د.ك, BHD د.ب, OMR ر.ع, EGP ج.م, JOD د.ا, MAD د.م
    const arabicSymbol = /د\.إ|ر\.س|ر\.ق|د\.ك|د\.ب|ر\.ع|ج\.م|د\.ا|د\.م/;
    return (
      wholeEuros ||
      krona ||
      localSymbol ||
      prefixSymbol ||
      (/\d/.test(label) && (isoCode.test(label) || arabicSymbol.test(label) || /\b(?:vnd|usd|eur|krw)\b|\brp\s*\d|\br\s*\d|\$|€|£|₩|¥|₫|﷼|⃁|₪|円|₱|฿|₹/i.test(label)))
    );
  }

  /** First price line, preferring a bare price over a badge such as "Save £110" (UK: "Save £110 / £389.00 / £499.00"). */
  private pickPriceLine(lines: string[]): string | undefined {
    const priceLines = lines.filter((line) => this.isPriceLabel(line));
    // Currency codes are at most 3 letters, so a 4+ letter word marks a badge
    return priceLines.find((line) => !/\p{L}{4,}/u.test(line)) ?? priceLines[0];
  }

  /**
   * "." groups thousands in "40.990.000 ₫". ZA uses spaces and a comma decimal, e.g. "R 27 499,00".
   * The card text also carries the SKU on a later line.
   */
  private parseCardPrice(priceText: string): number {
    const priceLine = this.pickPriceLine(priceText.split(/\r?\n/).map((line) => line.trim()))
      // "1609,-" → "1609"
      ?.replace(/,-$/, '') ?? priceText;
    // Symbols with a dot ("лв.", "د.إ", "Bs.") leave a stray separator at either end: "1299,00." / ".12.999,00"
    const compact = priceLine.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
    if (/^\d{1,3}(\.\d{3})+$/.test(compact)) {
      return Number(compact.replace(/\./g, ''));
    }
    // "27 499,00" → "27499,00" after spaces are dropped
    if (/^\d+,\d{1,2}$/.test(compact)) {
      return Number(compact.replace(',', '.'));
    }
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(compact)) {
      return Number(compact.replace(/\./g, '').replace(',', '.'));
    }
    return parsePriceToNumber(priceLine);
  }

  private checkResult(pass: boolean): string {
    return pass ? '[ PASS ]' : '[ FAIL ]';
  }

  private checkSearchKeywords(products: PfProduct[], keywords: string[]): { label: string; pass: boolean }[] {
    const normalizedKeywords = keywords.map((keyword) => normalizeText(keyword));
    const unmatched = products.filter((product) => !normalizedKeywords.some((keyword) => normalizeText(product.name).includes(keyword)));
    products.forEach((product, index) => {
      const matched = normalizedKeywords.find((keyword) => normalizeText(product.name).includes(keyword));
      console.log(`${this.checkResult(Boolean(matched))} [checkSearchKeywords] [${index}] name="${product.name}" matched="${matched ?? ''}"`);
    });
    return unmatched.map((product) => ({ label: `Keyword not found in PF card: ${product.name}`, pass: false }));
  }

  private checkFilter(products: PfProduct[], filter: Omit<PfFilterChoice, 'count'>): { label: string; pass: boolean }[] {
    if (filter.kind === 'price') {
      const [min, max] = this.priceBounds(filter.value);
      const failures = products
        .filter((product) => product.price < min || product.price > max)
        .map((product) => ({ label: `price out of range: ${product.name} (${product.price})`, pass: false }));
      console.log(`[checkFilter] price="${filter.value}" range=${min}..${max === Number.POSITIVE_INFINITY ? '∞' : max} cards=${products.length}`);
      products.forEach((product, index) => {
        const pass = product.price >= min && product.price <= max;
        console.log(`${this.checkResult(pass)} [checkFilter] [${index}] name="${product.name}" price=${product.price}`);
      });
      return failures;
    }
    const keyword = filter.value.toLowerCase();
    const accepted = FILTER_EXCEPTION_KEYWORDS[keyword] ?? [keyword];
    const failures = products
      .filter((product) => !accepted.some((word) => product.name.toLowerCase().includes(word)))
      .map((product) => ({ label: `filter mismatch: ${product.name} does not match "${filter.value}"`, pass: false }));
    console.log(`[checkFilter] ${filter.kind}="${filter.value}" accepted=${accepted.join(' | ')} cards=${products.length}`);
    products.forEach((product, index) => {
      const matched = accepted.find((word) => product.name.toLowerCase().includes(word));
      console.log(`${this.checkResult(Boolean(matched))} [checkFilter] [${index}] name="${product.name}" matched="${matched ?? ''}"`);
    });
    return failures;
  }

  private checkSort(products: PfProduct[], sort: PfSortChoice, label: string): { label: string; pass: boolean }[] {
    if (products.length === 0) {
      return [];
    }
    const actual = products.map((product) => (sort.kind === 'rating' ? product.rating : product.price));
    const expected = [...actual].sort((a, b) => b - a);
    const pass = actual.every((value, index) => value === expected[index]);
    console.log(`${this.checkResult(pass)} [checkSort] ${label} ${sort.kind}=${actual.join(', ')}`);
    return pass ? [] : [{ label: `${label} products are not sorted by ${sort.kind}`, pass: false }];
  }

  private priceBounds(label: string): [number, number] {
    const numbers = [...label.matchAll(/(\d[\d\s.,]*)/g)].map((match) => Number(match[1].replace(/[\s.,]/g, '')));
    if (numbers.length >= 2) {
      return [numbers[0], numbers[1]];
    }
    if (numbers.length === 1) {
      const below = PRICE_BELOW_WORDS.some((word) => label.toLowerCase().includes(word));
      return below ? [0, numbers[0]] : [numbers[0], Number.POSITIVE_INFINITY];
    }
    return [0, Number.POSITIVE_INFINITY];
  }

  /** "Out of stock" is the first line of the card content-desc, or a line on the product image. */
  private isOutOfStock(label: string): boolean {
    const lower = label.toLowerCase();
    return OUT_OF_STOCK_WORDS.some((word) => lower.includes(word));
  }

  /**
   * After the product was removed from the wishlist page, PF shows the add heart again for that SKU.
   * The remove heart must not be shown.
   */
  async verifyWishlistRemovedOnPf(sku: string): Promise<void> {
    await switchToNative();
    // PF cards render a few seconds after landing; scrolling earlier skips the first cards
    await waitForDisplayedOrFalse(this.pflocator.wishlistIcon(), { timeout: 10000 });
    const addShown = await scrollUntilVisible(this.pflocator.wishlistIcon(sku));
    const removeShown = await isDisplayedOrFalse(this.pflocator.wishlistRemoveIcon(sku));
    console.log(
      `${this.checkResult(addShown && !removeShown)} [verifyWishlistRemovedOnPf] sku=${sku} add=${addShown} remove=${removeShown}`
    );
    markFailedAndStop(
      [
        { label: 'add-to-wishlist heart not shown on PF after wishlist remove', pass: addShown, detail: sku },
        { label: 'remove-from-wishlist heart still shown on PF', pass: !removeShown, detail: sku },
      ],
      'verifyWishlistRemovedOnPf'
    );
  }

  /**
   * Taps the first add-to-wishlist heart on PF and returns that card's sku + deviceName.
   * `verifyAdded` (default true) checks that the heart becomes the remove icon after the tap.
   * Guest flows that expect a login popup (SHOP_05) pass `verifyAdded: false`.
   */
  async clickAddToWishlist(verifyAdded = true): Promise<PfWishlistItem> {
    await switchToNative();
    const icon = this.pflocator.wishlistIcon();
    // PF cards render a few seconds after landing; scrolling earlier skips the first cards
    await waitForDisplayedOrFalse(icon, { timeout: 10000 });
    markFailedAndStop(
      [{ label: 'add-to-wishlist heart not found on PF', pass: await scrollUntilVisible(icon) }],
      'clickAddToWishlist'
    );

    const label = (await icon.getAttribute('content-desc')) ?? '';
    const sku = this.skuFromWishlistLabel(label);
    markFailedAndStop(
      [{ label: 'SKU not found in the wishlist heart label', pass: Boolean(sku), detail: label }],
      'clickAddToWishlist'
    );

    const card = await this.findPfCardContainingSku(sku);
    markFailedAndStop(
      [{ label: 'PF card not found for wishlist heart', pass: Boolean(card), detail: sku }],
      'clickAddToWishlist'
    );
    const { name } = await this.readPfCard(card!);
    const deviceName = name || (await this.cardProductName(card!));
    markFailedAndStop(
      [{ label: 'device name not found on PF card', pass: Boolean(deviceName), detail: sku }],
      'clickAddToWishlist'
    );

    // Nudge so the floating Chat button cannot sit on top of the heart
    await scrollByBoundary('down', 0.1);
    await clickElement(icon, { timeout: 5000 });
    console.log(`[clickAddToWishlist] sku=${sku} deviceName="${deviceName}" verifyAdded=${verifyAdded}`);

    if (verifyAdded) {
      const removeShown = await waitForDisplayedOrFalse(this.pflocator.wishlistRemoveIcon(sku), { timeout: 5000 });
      console.log(
        `${this.checkResult(removeShown)} [clickAddToWishlist] remove heart after add sku=${sku} shown=${removeShown}`
      );
      markFailedAndStop(
        [{ label: 'remove-from-wishlist heart not shown after add', pass: removeShown, detail: sku }],
        'clickAddToWishlist'
      );
    }

    return { sku, deviceName };
  }

  /** Visible PF card whose content-desc (or a child) carries this SKU — typically the wishlist heart. */
  private async findPfCardContainingSku(sku: string): Promise<WebdriverIO.Element | undefined> {
    for (const card of [...(await this.pflocator.productGrid)]) {
      const cardDesc = ((await card.getAttribute('content-desc').catch(() => '')) ?? '').trim();
      if (cardDesc.includes(sku)) {
        return card;
      }
      const children = [...(await card.$$(`.//*[@content-desc and contains(@content-desc, '${sku}')]`))];
      if (children.length > 0) {
        return card;
      }
    }
    return undefined;
  }

  /** SKU token inside a wishlist heart label ("Add to wishlist SM-A185FZKDEUB", CN "添加 SM-F9710ZGDCHC 至我的收藏"). */
  private skuFromWishlistLabel(label: string): string {
    return label.split(/\s+/).find((token) => /^[A-Z0-9]+-[A-Z0-9]+$/.test(token)) ?? '';
  }

  /** A guest tapping the wishlist heart gets the login popup. Missing popup → Fail reason, continue. */
  async verifyLoginPopup(): Promise<void> {
    await switchToNative();
    const shown = await waitForDisplayedOrFalse(this.pflocator.loginConfirmModal, { timeout: 5000 });
    console.log(`${this.checkResult(shown)} [verifyLoginPopup] expected=login popup actual=${shown ? 'login popup' : 'not shown'}`);
    markFailed([{ label: 'Login popup failed to appear on guest wishlist action', pass: shown }], 'verifyLoginPopup');
  }

  /** Continue on the wishlist login popup; starts the login (auto login with a device account, else the login / SSO screens). */
  async clickContinueOnLoginPopup(): Promise<void> {
    await switchToNative();
    await clickElement(this.pflocator.loginPopupContinueButton, { timeout: 5000 });
  }
}
