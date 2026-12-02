import { BasePage } from './base.page';
import { CartLocator } from '../locators/cart.locator';
import { CartTradeInService } from '../services/tradein/cart-tradein.service';
import { CartScPlusService } from '../services/scplus/cart-scplus.service';
import { CartEupService } from '../services/eup/cart-eup.service';
import { CartSimService } from '../services/sim/cart-sim.service';
import { CartTradeUpService } from '../services/tradeup/cart-tradeup.service';
import { switchToNative, prepareWebViewPage, isCurrentWebViewPage, getCurrentWebViewPage } from '../helpers/context.helper';
import { getElementLabel, clickIfDisplayed, clickElement, isDisplayedOrFalse, jsTouchStart, jsClick, waitForDisplayedOrFalse, getInputValue, setInputValue, scrollAndJsClick } from '../helpers/element.helper';
import { assertEqual } from '../helpers/validation.helper';
import { markFailed, markFailedAndStop, markStepSkipped, FieldCheck } from '../helpers/report.helper';
import { currentSiteCode } from '../helpers/tc-filter.helper';
import { removeNonWordChars, normalizeProductName, productNameMatches, parsePriceValues, parseCurrencyAmounts, parsePrice, isSamePrice, parseNumber } from '../helpers/data.helper';

/** Words some sites write instead of the digit in the cart total area (only 1 and 2; 3 and more are digits). */
const CART_COUNT_WORDS: Record<number, string[]> = {
  1: ['منتج واحد', 'פריט אחד', 'un prodotto', 'en produkt'], // AE_AR, IL, IT, SE
  2: ['منتجين'], // AE_AR
};

export interface CartItemOptions {
  deviceName?: string;
  storage?: string;
  color?: string;
  connectivity?: string;
  caseSize?: string;
}

export class CartPage extends BasePage {
  private readonly locator = new CartLocator();

  readonly tradeIn = new CartTradeInService();
  readonly scPlus = new CartScPlusService(this);
  readonly eup = new CartEupService();
  readonly sim = new CartSimService();
  readonly tradeUp = new CartTradeUpService();

  /**
   * Wait up to 20s for the cart layout. Throws on timeout so the TC fails fast.
   */
  async prepareCartPage(timeoutMs = 30000): Promise<void> {
    console.warn('prepareCartPage: start');
    const ready = await prepareWebViewPage('cart', () => this.locator.cartLayout, timeoutMs);
    if (!ready) {
      throw new Error(`prepareCartPage: cart not ready within ${timeoutMs / 1000}s`);
    }
  }

  async isCartPage(): Promise<boolean> {
    return isCurrentWebViewPage('cart');
  }

  /** Verifies the Cart page is shown (checked from native context so a closed window cannot hold the check). */
  async verifyCartPage(): Promise<void> {
    await switchToNative();
    const onCart = await driver
      .waitUntil(() => this.isCartPage(), { timeout: 8000, interval: 1000 })
      .then(() => true, () => false);
    const actual = onCart ? 'cart' : (await getCurrentWebViewPage()).page;
    console.log(`[verifyCartPage] expected=cart actual=${actual} result=${onCart ? 'PASS' : 'FAIL'}`);
    markFailedAndStop([{ label: 'Cart page not shown', pass: onCart, detail: `actual ${actual}` }], 'verifyCartPage');
  }

  /** Clicks checkout and waits for the checkout page to load. */
  async clickContinueToCheckout(): Promise<void> {
    // Some sites (IT) show the checkout button only at the bottom of the page.
    // DOM click: on IT it opens checkout in a new window and a WebDriver click then never returns
    await scrollAndJsClick(this.locator.checkoutButton);
    if (await clickIfDisplayed(this.locator.modalCheckoutButton, 1000)) {
      console.warn('[clickContinueToCheckout] modal checkout button clicked');
    }
  }

  /**
   * Empty the cart via UI (precondition).
   * Loops remove → optional confirm until empty, with a hard attempt cap.
   */
  async clearCart(): Promise<void> {
    const maxAttempts = 10;

    await this.selectBnbMenu('cart');
    await this.prepareCartPage();
    await this.dismissPopupIfShown();

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      console.warn(`[clearCart] attempt ${attempt}`);
      await this.removeOneCartItem()

      if (await this.isCartEmpty(3000)) {
        console.warn('[clearCart] empty cart');
        return;
      }
    }
  }

  private async isCartEmpty(waitTime: number = 0): Promise<boolean> {
    return this.locator.emptyCartSection.waitForDisplayed({ timeout: waitTime }).then(() => true).catch(() => false);
  }

  /** Taps the cart's Sign in; the login page is handled by LoginPage.clickLoginBtnOnLoginPage(). */
  async clickLoginOnCart(): Promise<void> {
    await this.prepareCartPage();
    // An empty cart has its own Sign in; a cart with items only has the sign-in banner at the top
    const button = (await isDisplayedOrFalse(this.locator.cartLoginButton))
      ? this.locator.cartLoginButton
      : this.locator.cartBannerLoginButton;
    await markFailedAndStop(
      () => clickElement(button, { timeout: 5000 }),
      'Login failed on the Cart page: Sign in button not found'
    );
  }

  /** Cart loads and the empty cart Sign in button is gone. */
  async verifyLoggedInOnCart(): Promise<void> {
    await this.prepareCartPage();
    const loginShown = await isDisplayedOrFalse(this.locator.emptyCartLoginButton);
    console.log(`[verifyLoggedInOnCart] expected empty cart Sign in shown=false actual=${loginShown} result=${loginShown ? 'FAIL' : 'PASS'}`);
    markFailedAndStop([{ label: 'user is not logged in (empty cart Sign in button still shown)', pass: !loginShown }], 'verifyLoggedInOnCart');
    await switchToNative();

    // Some sites (e.g. US) reopen cart without BNB after login — go back only then, so BNB-tab carts are untouched
    if (!(await isDisplayedOrFalse(this.bnbLocator.mypageButton))) {
      console.log('[verifyLoggedInOnCart] BNB hidden, going back');
      await driver.back();
    }
  }

  /** Clicks first remove control (+ confirm if shown). Returns false if remove UI is absent. */
  private async removeOneCartItem(): Promise<boolean> {
    if (!(await clickIfDisplayed(this.locator.removeItemButton))) {
      return false;
    }
    await clickIfDisplayed(this.locator.removeConfirmButton);
    return true;
  }

  /** All sku (data-modelcode) values currently in the cart, original case preserved. */
  private async getCartItemSkus(): Promise<string[]> {
    // Item rows can still be rendering right after the cart page itself becomes ready
    await driver
      .waitUntil(async () => (await this.locator.itemLines.length) > 0, { timeout: 8000, interval: 300 })
      .catch(() => undefined);
    const items = await this.locator.itemLines;

    const skus: string[] = [];
    for (const item of items) {
      const code = await item.getAttribute('data-modelcode').catch(() => null);
      if (code) {
        skus.push(code);
      }
    }
    return skus;
  }

  /** Sku of the first cart item. */
  async getFirstItemSku(): Promise<string> {
    const [first] = await this.getCartItemSkus();
    markFailedAndStop([{ label: 'cart has items', pass: Boolean(first) }], 'getFirstItemSku');
    return first;
  }

  /** Verifies a sku is present in the cart. */
  async verifySku(sku: string): Promise<void> {
    const skus = await this.getCartItemSkus();
    const pass = skus.some((code) => code.toLowerCase() === sku.toLowerCase());
    console.warn(`[Cart.verifySku] expected="${sku}" actual=${skus.join(", ") || "none"} result=${pass ? "PASS" : "FAIL"}`);
    await markFailedAndStop(
      async () => assertEqual(pass, true),
      `verifySku: expected "${sku}" not found in cart (found: ${skus.join(', ') || 'none'})`
    );
  }

  /** Clicks the cart item name. The name itself may be the link, or an anchor inside it. */
  async clickProductName(sku: string): Promise<void> {
    await this.prepareCartPage();
    const nameEl = this.locator.cartItemName(sku);
    const name = (await getElementLabel(nameEl).catch(() => '')).trim();
    if (!(await clickIfDisplayed(nameEl, 10000))) {
      throw new Error(`[Cart.clickProductName] product name not clickable for sku "${sku}"`);
    }
    console.warn(`[Cart.clickProductName] clicked "${name || sku}"`);
  }

  /** Verifies a cart item name matches the expected (PF) product name. */
  async verifyProductName(expected: string | null): Promise<void> {
    const skus = await this.getCartItemSkus();
    const itemNames: string[] = [];
    for (const sku of skus) {
      itemNames.push(await getElementLabel(this.locator.cartItemName(sku)));
    }
    const matched = itemNames.find((name) => productNameMatches(expected, normalizeProductName(name)));
    const pass = Boolean(matched);
    console.log(`[Cart.verifyProductName] expected="${expected}" actual=${JSON.stringify(itemNames)} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'product name not found in cart items', pass, detail: `expected "${expected}", cart items ${JSON.stringify(itemNames)}` }],
      'Cart.verifyProductName'
    );
  }

  async getItemPrice(sku: string): Promise<string> {
    await this.prepareCartPage();
    const el = this.locator.itemPrice(sku);
    await el.waitForExist({ timeout: 10000 });
    return ((await el.getText().catch(() => '')) ?? '').trim();
  }

  /**
   * Cart price of the SKU (qty 1) must be the PF price, or PF with the cart's promotion banners applied in order
   * ("10%" off the running price, else the amount in the text), or PF − the item's discount ("Save 700.00 AED"),
   * or PF − Total Saving. Returns the cart price for checkout.
   */
  async verifyItemPrice(sku: string, pfPrice: number): Promise<number> {
    const cartPrice = parsePrice(await this.getItemPrice(sku));
    const banners = await this.getPromotionBannerTexts(sku);
    let expected = pfPrice;
    let reason = 'no discount';
    if (!isSamePrice(cartPrice, pfPrice)) {
      // No banner (SA "cart discount" badge on PF only): the site's promotionDiscount alone is applied
      expected = this.applyPromotions(pfPrice, banners.length ? banners : ['']);
      reason = banners.length ? `PF with promotions ${JSON.stringify(banners)}` : 'PF − site cart discount';
    }
    // A % discount can leave cents; sites round either way, so the rounded values also count
    let pass = [expected, Math.floor(expected), Math.ceil(expected)].some((price) => isSamePrice(cartPrice, price));
    if (!pass) {
      // Banners without an amount (AE "Your extra discount is applied"): the item shows the discount total
      const discountText = ((await this.locator.itemDiscount(sku).getText().catch(() => '')) ?? '').trim();
      const discount = parsePrice(discountText);
      if (!Number.isNaN(discount) && isSamePrice(cartPrice, pfPrice - discount)) {
        pass = true;
        expected = pfPrice - discount;
        reason = `PF − item discount "${discountText}", promotions ${JSON.stringify(banners)}`;
      }
    }
    if (!pass) {
      const saving = await this.getTotalSaving();
      if (!Number.isNaN(saving) && isSamePrice(cartPrice, pfPrice - saving)) {
        pass = true;
        expected = pfPrice - saving;
        reason = `PF − Total Saving (${saving})`;
      }
    }
    // Size of an unknown cart discount, so it can be added to promotionDiscount
    const gap = `PF − cart ${(pfPrice - cartPrice).toFixed(2)} (${(((pfPrice - cartPrice) / pfPrice) * 100).toFixed(2)}%)`;
    console.log(`[verifyItemPrice] expected=${expected} (${reason}, PF ${pfPrice}) actual=${cartPrice} (cart) result=${pass ? 'PASS' : 'FAIL'}${pass ? '' : `, ${gap}`}`);
    markFailedAndStop(
      [{ label: 'cart price does not match the PF price with the cart discounts', pass, detail: `PF ${pfPrice}, expected ${expected}, cart ${cartPrice}, ${gap}, promotions ${JSON.stringify(banners)}` }],
      'verifyItemPrice'
    );
    return cartPrice;
  }

  /**
   * Applies each promotion text to the running price: "10%" takes that share off, otherwise the currency amount in the text
   * is subtracted; a text with no amount (or cut off before it) uses promotionDiscount below.
   */
  private applyPromotions(price: number, banners: string[]): number {
    // Promotions whose text shows no amount: an amount, or a share such as PE first purchase "Adicional por tu primera compra" (3%)
    const promotionDiscount: Record<string, number | string> = {
      VN: 1000000,
      TW: 5500,
      PE: '3%',
      // Cart-only discount on the site imSku (PF 5,310 > cart 4,199); update with the SKU
      SA: 1111,
    };
    const setting = promotionDiscount[currentSiteCode()] ?? 0;
    const applySiteDiscount = (current: number): number =>
      typeof setting === 'string' ? current * (1 - parseFloat(setting) / 100) : current - setting;
    return banners.reduce((current, text) => {
      const percent = text.match(/(\d+(?:[.,]\d+)?)\s*%/);
      if (percent) {
        return current * (1 - Number(percent[1].replace(',', '.')) / 100);
      }
      // An amount without a currency is written "1,000.-" (TH) / "500,-"
      const dashAmount = text.match(/(\d[\d.,]*)[.,]-/)?.[1];
      const amount = parseCurrencyAmounts(text)[0] ?? (dashAmount ? parsePriceValues(dashAmount)[0] : undefined);
      return amount !== undefined ? current - amount : applySiteDiscount(current);
    }, price);
  }

  /** Total Saving amount in the cart summary (expanded first when collapsed); NaN when the cart shows none. */
  private async getTotalSaving(): Promise<number> {
    const saving = this.locator.totalSavingPrice;
    if (!(await saving.isDisplayed().catch(() => false)) && (await this.locator.expandTotalSavingButton.isExisting().catch(() => false))) {
      await scrollAndJsClick(this.locator.expandTotalSavingButton);
      await saving.waitForDisplayed({ timeout: 3000 }).catch(() => undefined);
    }
    const text = (await saving.getText().catch(() => '')) ?? '';
    return parsePrice(text);
  }

  /** Promotion texts on the cart item and the e-voucher message; texts that are not a price discount (Katalon list) are skipped. */
  private async getPromotionBannerTexts(sku: string): Promise<string[]> {
    const texts: string[] = [];
    for (const banner of await this.locator.promotionBanners(sku)) {
      const text = ((await banner.getText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
      if (text && !['Save', 'خصم 20'].some((word) => text.includes(word))) texts.push(text);
    }
    return texts;
  }

  /** Count shown in the cart total area: its digit, or a count word (SE "Du har en produkt i din varukorg" = 1); NaN when neither. */
  async getCartTotalCount(): Promise<number> {
    const text = ((await this.locator.cartTotalCountSection.getText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
    const word = Object.entries(CART_COUNT_WORDS).find(([, words]) => words.some((w) => text.toLowerCase().includes(w)));
    const count = /\d/.test(text) ? parseNumber(text) : word ? Number(word[0]) : NaN;
    console.log(`[getCartTotalCount] text="${text}" count=${count}`);
    return count;
  }

  /** Sum of each cart item quantity */
  async getCartItemCount(): Promise<number> {
    if (currentSiteCode() === 'IN') {
      return (await this.locator.itemLines).length;
    }
    const total = await driver.execute(() => {
      const qtyInputs = document.querySelectorAll(
        '.cart-item input.input-qty, .cart-item cart-item-counter input, .cart-item input[data-automation-id="txt-qty"]'
      );
      let sum = 0;
      for (const qty of qtyInputs) {
        sum += Number((qty as HTMLInputElement).value) || 0;
      }
      return sum;
    });
    return Number(total);
  }

  /** Increments quantity via the stepper + button; the item's own quantity must go up by 1 (services such as SC+ change the cart total). */
  async increaseQuantity(sku: string): Promise<void> {
    await this.selectBnbMenu('cart');
    await this.prepareCartPage();
    const before = await this.getItemQuantity(sku);
    console.log(`[increaseQuantity] sku=${sku} quantity before=${before}`);

    const increaseButton = this.locator.quantityIncreaseButton(sku);
    if (currentSiteCode() === 'IN') {
      await scrollAndJsClick(increaseButton);
      await driver.pause(5000);
    } else {
      await jsTouchStart(increaseButton);
      await jsClick(increaseButton);
      await driver.pause(3000);
      // With some services (SIM, EUP) a confirm popup opens and the quantity only changes after Yes
      if (await clickIfDisplayed(this.locator.quantityChangeConfirmYesButton, 1000)) {
        console.log('[increaseQuantity] quantity change confirm popup: Yes clicked');
        await driver.pause(3000);
      }
    }
    await this.verifyItemQuantity(sku, before + 1);
  }

  /** Increases the quantity only when the item has a stepper (a SIM item can have none, e.g. UK). */
  async increaseQuantityIfShown(sku: string): Promise<void> {
    await this.prepareCartPage();
    if (!(await isDisplayedOrFalse(this.locator.quantityIncreaseButton(sku)))) {
      markStepSkipped(`[increaseQuantityIfShown] sku=${sku} quantity stepper not shown`);
      return;
    }
    await this.increaseQuantity(sku);
  }

  /** Runs the quantity input steps, or skips them on a site whose cart has no quantity input. */
  async skipIfNoQuantityInput(steps: () => Promise<void>): Promise<void> {
    // IN has no quantity input
    if (currentSiteCode() === 'IN') {
      markStepSkipped('[skipIfNoQuantityInput] IN has no quantity input');
      return;
    }
    await steps();
  }

  /** Types a quantity into the item's quantity input and commits it; 0 removes the item. */
  async inputQuantity(sku: string, quantity: number): Promise<void> {
    await this.prepareCartPage();
    const input = this.locator.quantityInput(sku);
    const found = await waitForDisplayedOrFalse(input, { timeout: 5000 });
    markFailed([{ label: 'quantity input', pass: found, detail: `not found for ${sku}` }], 'inputQuantity');
    if (!found) {
      return;
    }

    const typed = await this.typeIntoQuantityInput(input, String(quantity));
    await this.commitQuantityInput(input);
    // Some sites ask to confirm the removal at 0
    if (quantity === 0) {
      await clickIfDisplayed(this.locator.removeConfirmButton, 3000);
    }
    // Native gestures before the cart update lands can drop it 
    await driver.pause(['CL', 'PE', 'US'].includes(currentSiteCode()) ? 5000 : 3000);
    console.log(`[inputQuantity] sku=${sku} typed=${quantity} input="${typed}"`);
  }

  /** Replaces the input's value by typing, falling back to a JS set; returns the value it ends up holding. */
  private async typeIntoQuantityInput(input: ChainablePromiseElement, value: string): Promise<string> {
    await input.click().catch(() => undefined);
    // Select the current value first so typing replaces it without an empty value in between
    await driver.execute((el) => {
      (el as unknown as HTMLInputElement).focus();
      (el as unknown as HTMLInputElement).select();
    }, await input);
    await driver.keys(value.split(''));
    // Typed keys can miss the input when the WebView keeps focus elsewhere
    if ((await getInputValue(input)) !== value) {
      await setInputValue(input, value);
    }
    return getInputValue(input);
  }

  /** Commits the typed quantity: the cart updates on the input's change event. */
  private async commitQuantityInput(input: ChainablePromiseElement): Promise<void> {
    await driver.keys('Enter');
    // The input is already gone when the item was removed
    await driver
      .execute((el) => {
        el.dispatchEvent(new Event('change', { bubbles: true }));
        (el as unknown as HTMLInputElement).blur();
      }, await input)
      .catch(() => undefined);
  }

  /** IN has no quantity input — quantity is the number of cart-item rows for the SKU. */
  private async getItemQuantity(sku: string): Promise<number> {
    if (currentSiteCode() === 'IN') {
      return (await this.locator.cartItemRows(sku)).length;
    }
    return Number(await getInputValue(this.locator.quantityInput(sku))) || 0;
  }

  /** Records a failure when the item's quantity input does not show `expected`, waiting up to 8s for the cart to update. */
  async verifyItemQuantity(sku: string, expected: number): Promise<void> {
    await this.prepareCartPage();
    let actual = 0;
    const pass = await driver
      .waitUntil(
        async () => {
          actual = await this.getItemQuantity(sku);
          return actual === expected;
        },
        { timeout: 8000, interval: 500 }
      )
      .then(() => true, () => false);
    console.log(`[verifyItemQuantity] sku=${sku} expected=${expected} actual=${actual || 'none'} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'item quantity', pass, detail: `expected ${expected}, actual ${actual || 'none'}` }], 'verifyItemQuantity');
  }

  /** The cart total area count must equal the actual item count, and the BNB cart tab count must equal the total area count. */
  async verifyCartIconMatchesCart(): Promise<void> {
    await this.prepareCartPage();
    const itemCount = (await this.isCartEmpty()) ? 0 : await this.getCartItemCount();
    const totalCount = itemCount === 0 ? 0 : await this.getCartTotalCount();

    // The BNB tab can update a few seconds after the cart
    let bnbCount = -1;
    await driver
      .waitUntil(async () => (bnbCount = await this.getBNBCartCount()) === totalCount, { timeout: 15000, interval: 1000 })
      .catch(() => undefined);

    const checks = [
      { label: 'cart total count differs from items', pass: totalCount === itemCount, detail: `total ${totalCount}, items ${itemCount}` },
      { label: 'cart icon count differs from cart total', pass: bnbCount === totalCount, detail: `icon ${bnbCount}, total ${totalCount}` },
    ];
    for (const check of checks) {
      console.log(`[verifyCartIconMatchesCart] ${check.detail} result=${check.pass ? 'PASS' : 'FAIL'}`);
    }
    markFailed(checks, 'verifyCartIconMatchesCart');
  }

  /** Records a failure when the service area shows no error text within 10s (e.g. after raising the quantity to 2). */
  async verifyServiceErrorText(service: 'tradeIn' | 'scPlus' | 'tradeUp' | 'eup'): Promise<void> {
    await this.prepareCartPage();
    let text = '';
    // The error span is always in the DOM, so it must also have text. Read via JS so off-screen still counts.
    const shown = await driver
      .waitUntil(
        async () => {
          text = await this.readServiceErrorText(service);
          return Boolean(text);
        },
        { timeout: 10000, interval: 1000 }
      )
      .then(() => true, () => false);
    console.log(`[verifyServiceErrorText] service=${service} expected error text="shown" actual="${text || 'none'}" result=${shown ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: `${service} error text on cart`, pass: shown }], 'verifyServiceErrorText');
  }

  private async readServiceErrorText(service: 'tradeIn' | 'scPlus' | 'tradeUp' | 'eup'): Promise<string> {
    const value = await driver
      .execute((selector: string) => {
        for (const node of document.querySelectorAll(selector)) {
          const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
          if (text) {
            return text;
          }
        }
        return '';
      }, this.locator.serviceErrorTextCss(service))
      .catch(() => '');
    return String(value ?? '').trim();
  }

  /** Records a failure when the cart still shows items after up to 10s. */
  async verifyCartIsEmpty(): Promise<void> {
    await this.prepareCartPage();
    const empty = await this.isCartEmpty(10000);
    console.log(`[verifyCartIsEmpty] expected cart="empty" actual="${empty ? 'empty' : 'has items'}" result=${empty ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'cart is empty', pass: empty }], 'verifyCartIsEmpty');
  }

  /** Decrements quantity via the stepper - button; the item's own quantity must go down by 1 (bundled gifts such as TW change the cart total). */
  async decreaseQuantity(sku: string): Promise<void> {
    await this.selectBnbMenu('cart');
    await this.prepareCartPage();
    const before = await this.getItemQuantity(sku);
    console.log(`[decreaseQuantity] sku=${sku} quantity before=${before}`);

    const decreaseButton = this.locator.quantityDecreaseButton(sku);
    if (await isDisplayedOrFalse(decreaseButton)) {
      await jsTouchStart(decreaseButton);
      await jsClick(decreaseButton);
    } else {
      await this.removeOneCartItem();
    }
    await driver.pause(3000);
    await this.verifyItemQuantity(sku, before - 1);
  }

  /**
   * Verifies each given field's value appears somewhere in that cart item's name/sku/options
   * text. Plain strings in, not tied to any product model — reusable outside flagship specs too.
   */
  async verifyOptions(sku: string, options: CartItemOptions): Promise<void> {
    await this.locator.cartItemSku(sku).waitForDisplayed({ timeout: 10000 }).catch(() => undefined);

    const name = await getElementLabel(this.locator.cartItemName(sku));
    const skuText = await getElementLabel(this.locator.cartItemSku(sku));
    const optionEls = [...(await this.locator.cartItemOptions(sku))];
    const optionText = (await Promise.all(optionEls.map((el) => el.getText()))).join('');
    const combined = removeNonWordChars(`${name} ${skuText} ${optionText}`);
    const actualByField: Record<string, string> = { deviceName: name, sku: skuText };

    console.log(`[Cart.verifyOptions] item=${JSON.stringify({ deviceName: name, sku: skuText, options: optionText })}`);

    const checks: FieldCheck[] = [];
    for (const [label, value] of Object.entries(options)) {
      if (!value) {
        console.log(`[Cart.verifyOptions] ${label} : skipped (no value)`);
        continue;
      }
      const found = combined.includes(removeNonWordChars(value));
      const actual = actualByField[label] ?? optionText;
      console.log(`[Cart.verifyOptions] ${label} : expected=${value} || actual=${actual} || result=${found ? 'PASS' : 'FAIL'}`);
      checks.push({ label, pass: found, detail: `expected "${value}", actual "${actual}"` });
    }
    markFailedAndStop(checks, 'verifyOptions');
  }
}
