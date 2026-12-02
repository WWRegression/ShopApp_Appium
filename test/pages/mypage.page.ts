import { SHOP_MENU_URL_PATHS, ShopPage, getMenuWords, pageHasWord } from './shop.page';
import {
  DASHBOARD_MENUS,
  MypageLocator,
  PRODUCT_MENUS,
  SETTINGS_MENUS,
  STORE_OPTIONS,
  type DashboardMenu,
  type MypageMenu,
  type ProductMenu,
  type SettingsMenu,
  type StoreOption,
} from '../locators/mypage.locator';
import { LoginPage, SAMSUNG_ACCOUNT_PACKAGE, SAMSUNG_ACCOUNT_SETTINGS_ACTIVITY } from './login.page';
import { OnboardingLocator } from '../locators/onboarding.locator';
import { OnboardingPage } from './onboarding.page';
import { PdPage } from './pd.page';
import { PfPage } from './pf.page';
import { getRunConfig } from '../../config/run.config';
import { getSiteData } from '../../config/site';
import type { LoadedSite } from '../../config/site';
import { getDetailedWebViewWindows, prepareWebViewPage, switchToNative, switchToWebView, targetPackage } from '../helpers/context.helper';
import { normalizeProductName, parsePoints, productNameMatches } from '../helpers/data.helper';
import { closeExternalBrowserIfOpen, getBrowserPages } from '../helpers/device.helper';
import {
  clickElement,
  clickIfDisplayed,
  getElementLabel,
  isDisplayedOrFalse,
  scrollUntilVisible,
  waitForDisplayedOrFalse,
} from '../helpers/element.helper';
import { flingToEnd, flingToStart, swipeByBoundary, tapAtCoordinates } from '../helpers/gesture.helper';
import { markFailed, markFailedAndStop } from '../helpers/report.helper';

/** Tap offset inside the profile card used for Login, instead of the element center. */
const LOGIN_TAP_OFFSET = { x: 350, y: 150 };
/** Tap offset on the name line inside the profile card (a center tap does nothing); CL / PE cards are taller. */
const PROFILE_TAP_OFFSET = { x: 350, y: 230, yForClPe: 230 };
/** The name line is on the right side of the profile card. */
const RTL_SITES = ['AE_AR', 'SA', 'IL'];
/** Support-below-products layout is not checked on these sites (Katalon: CN/IN; IL same). */
const SKIP_SUPPORT_BELOW_SITES = ['CN', 'IN', 'IL'];

/** A row whose opened page does not contain the menu name — extra URL/title words, or a native element. */
type ExtraPageCheck = {
  row: ChainablePromiseElement;
  accept?: string[];
  nativeShown?: () => Promise<boolean>;
};

type StoreOptionItem = { label: string; store?: StoreOption };

export class MypagePage extends ShopPage {
  private readonly locator = new MypageLocator();
  private readonly onboardingLocator = new OnboardingLocator();
  private readonly loginPage = new LoginPage();
  private readonly pfPage = new PfPage();
  private readonly pdPage = new PdPage();

  /** Scrolls to and clicks the menu button with this on-screen label. */
  async selectMenu(label: string): Promise<void> {
    console.log(`[selectMenu] label="${label}"`);
    const button = this.locator.menuButton(label);
    await button.waitForExist({ timeout: 3000 }).catch(() => undefined);
    const found = await scrollUntilVisible(button);
    console.log(`[selectMenu] found=${found}`);
    if (found) {
      await button.click();
      console.log(`[selectMenu] clicked "${label}"`);
    }
  }

  /** Sub-menu rows on the open list; placeholders and action buttons (Save) are left out. */
  private async getValidSubMenuItems() {
    const items = this.locator.subMenuItems;
    await items[0].waitForExist({ timeout: 3000 }).catch(() => undefined);
    const valid = [];
    for (const item of await items) {
      const label = ((await item.getAttribute('content-desc').catch(() => '')) || '').trim();
      if (label && !/^(save|حفظ|ok|done)$/i.test(label)) {
        valid.push(item);
      }
    }
    return valid;
  }

  /** Number of sub-menus on the open list — read from the screen since it varies by country. */
  private async getSubMenuCount(): Promise<number> {
    await switchToNative();
    const count = (await this.getValidSubMenuItems()).length;
    console.log(`[getSubMenuCount] count=${count}`);
    return count;
  }

  /** Clicks the sub-menu at index and returns its on-screen name ('' when the row is gone or not clickable). */
  private async clickSubMenu(index: number, count: number, listTitle: string): Promise<string> {
    await switchToNative();
    const item = (await this.getValidSubMenuItems())[index];
    const menuName = item ? ((await item.getAttribute('content-desc').catch(() => '')) || '').trim() : '';
    if (!menuName) {
      console.log(`[clickSubMenu] index=${index} not found`);
      markFailed([{ label: `sub-menu ${index + 1} of ${count} not found on the list: ${listTitle}`, pass: false }], 'clickSubMenu');
      return '';
    }
    console.log(`[clickSubMenu] index=${index} "${menuName}"`);
    await this.saveWebViewBaseline();
    const clicked = await clickElement(this.locator.subMenuRow(menuName), { timeout: 3000 }).then(() => true, () => false);
    if (!clicked) {
      console.log(`[clickSubMenu] could not click "${menuName}"`);
      markFailed([{ label: `sub-menu shown but could not be clicked: ${menuName}`, pass: false }], 'clickSubMenu');
      return '';
    }
    return menuName;
  }

  /** The clicked row must be gone and the opened page must contain the menu name (or `alsoAccept`). */
  private async verifyRedirected(menuName: string, alsoAccept: readonly string[] = []): Promise<void> {
    await this.verifyDetailPageOpened(menuName, () => this.menuRowGone(menuName), alsoAccept);
  }

  /** True once the clicked row has left the screen. */
  private async menuRowGone(menuName: string): Promise<boolean> {
    return this.locator
      .subMenuRow(menuName)
      .waitForDisplayed({ timeout: 10000, reverse: true })
      .then(() => true, () => false);
  }

  /** Polls for up to 15s until the opened page's names contain the label, or the page shows the label as its text (e.g. "IMPRESSUM", shown after ~10s). */
  private async waitForPageNamed(label: string): Promise<{ pass: boolean; actual: string }> {
    let actual = '';
    const pass = await driver
      .waitUntil(
        async () => {
          actual = await this.getOpenedPageName();
          return this.matchesLabel(actual, label) || (await isDisplayedOrFalse(this.locator.pageText(label)));
        },
        { timeout: 15000, interval: 500 }
      )
      .then(() => true, () => false);
    return { pass, actual };
  }

  /** True when any word of the menu name (or its alias) appears in the opened page text. */
  private matchesLabel(text: string, menuName: string): boolean {
    return getMenuWords(menuName).some((word) => pageHasWord(text, word));
  }

  /** Same title ignoring spaces and case — the list title repeats its menu's name ("  Support" for "Support"). */
  private isSameTitle(title: string, menuLabel: string): boolean {
    const normalize = (text: string) => text.replace(/\s+/g, '').toLowerCase();
    return !!title && normalize(title) === normalize(menuLabel);
  }

  /** Android system back — returns to the sub-menu list screen. */
  async pressBack(): Promise<void> {
    console.log('[pressBack]');
    await switchToNative();
    await driver.back();
  }

  /** My Page root: My Page title and no Back button (sub pages such as My Interests share the title). */
  async isOnMypage(): Promise<boolean> {
    return (await this.matchesHeaderTitle('MY_PAGE')) && !(await this.headerLocator.backButton.isExisting());
  }

  /** Selects My Page on BNB (skipped when already there), then verifies the My Page header title. */
  async prepareMypage(timeoutMs = 10000): Promise<void> {
    // logout → verifyLoggedOut → clickLogin each prepare My Page; skip the BNB tap when it is already shown
    if (await this.isOnMypage()) {
      console.log('[prepareMypage] already on My Page');
      return;
    }
    await markFailedAndStop(() => this.selectBnbMenu('mypage'), '[prepareMypage] My Page tab not available on BNB');

    const ready = await driver
      .waitUntil(
        async () => {
          if (await this.isOnMypage()) {
            return true;
          }
          // A popup opening over the app (e.g. the "SHOP NOW" ad) swallows the BNB tap — close it and select the tab again
          if (await this.closeTopPopup()) {
            await this.selectBnbMenu('mypage');
          }
          return false;
        },
        { timeout: timeoutMs, interval: 500 }
      )
      .then(() => true, () => false);
    markFailedAndStop([{ label: 'My Page not shown (header title does not match)', pass: ready }], 'prepareMypage');
  }

  /** Swipes My Page down to its top before looking for Login; skipped when Login is already visible. */
  private async scrollToLoginButton(): Promise<void> {
    if (!(await isDisplayedOrFalse(this.locator.loginButton))) {
      await swipeByBoundary('down', 0.95);
    }
  }

  /** Taps Login; the login page is handled by LoginPage.clickLoginBtnOnLoginPage(). */
  async clickLoginOnMypage(): Promise<void> {
    // IN: logged-out IN shows "Select profile to continue" instead of My Page
    if (await this.loginPage.isSelectProfileShownForIn()) {
      await this.loginPage.loginOnSelectProfileForIn();
      return;
    }
    await this.prepareMypage();
    await this.scrollToLoginButton();

    const loginButton = this.locator.loginButton;
    const shown = await waitForDisplayedOrFalse(loginButton, { timeout: 5000 });
    markFailedAndStop([{ label: 'Login button not found on My Page', pass: shown }], 'clickLoginOnMypage');

    const { x, y } = await loginButton.getLocation();
    const tapX = Math.round(x) + LOGIN_TAP_OFFSET.x;
    const tapY = Math.round(y) + LOGIN_TAP_OFFSET.y;
    console.log(`[clickLoginOnMypage] tap position (${tapX}, ${tapY})`);
    await tapAtCoordinates(tapX, tapY);
  }

  /** Scrolls to Logout at the bottom of My Page with one fling to the end. */
  private async scrollToLogoutButton(): Promise<boolean> {
    // At the very end Logout sits above the BNB (US has Select Store below it); mid-page it can hide behind the BNB
    // Fling once more when Logout is not there yet (the page can still be growing while My Page loads)
    for (let attempt = 1; attempt <= 2; attempt++) {
      await flingToEnd();
      if (await isDisplayedOrFalse(this.locator.logoutButton)) {
        return true;
      }
      console.log(`[scrollToLogoutButton] Logout not shown after fling ${attempt}`);
    }
    return false;
  }

  /** Opens My Page, scrolls to Logout at the bottom and logs out. */
  async logoutOnMypage(): Promise<void> {
    await this.prepareMypage();
    const found = await this.scrollToLogoutButton();
    markFailedAndStop([{ label: 'Logout button not found on My Page', pass: found }], 'logoutOnMypage');

    await clickElement(this.locator.logoutButton, { timeout: 3000 });
    console.log('[logoutOnMypage] Logout clicked');
    await clickIfDisplayed(this.locator.logoutOkayButton, 5000);
    // The app reloads after logout, so wait until Logout is gone and the first screen is back
    await this.locator.logoutButton.waitForDisplayed({ timeout: 10000, reverse: true }).catch(() => undefined);
    await this.waitForAppLoaded(20000);
  }

  /** Logs out on My Page unless the app is already logged out (login page, IN "Select profile" or Login shown on My Page). */
  async ensureLoggedOut(): Promise<void> {
    // The login page and "Select profile" (IN) have no BNB to reach My Page — both mean logged out
    if ((await this.loginPage.isLoginPageShown()) || (await this.loginPage.isSelectProfileShownForIn())) {
      console.log('[ensureLoggedOut] login page or Select profile shown — already logged out');
      return;
    }
    await this.prepareMypage();
    if (await isDisplayedOrFalse(this.locator.loginButton)) {
      console.log('[ensureLoggedOut] Login shown on My Page — already logged out');
      return;
    }
    await this.logoutOnMypage();
  }

  /** Login button must be shown at the top of My Page. */
  async verifyLoggedOut(): Promise<void> {
    // IN: the "Select profile to continue" screen itself means logged out
    if (await this.loginPage.isSelectProfileShownForIn()) {
      console.log('[verifyLoggedOut] Select profile screen shown — logged out');
      return;
    }
    await this.prepareMypage();
    await this.scrollToLoginButton();

    const loggedOut = await waitForDisplayedOrFalse(this.locator.loginButton, { timeout: 10000 });
    console.log(`[verifyLoggedOut] ${loggedOut}`);
    markFailedAndStop([{ label: 'user is not logged out (Login button not found on My Page)', pass: loggedOut }], 'verifyLoggedOut');
  }

  /** Logs in with the device account unless already logged in. */
  async ensureLoggedIn(): Promise<void> {
    // A logged-out app can open on the login page (no BNB) — its login button logs in with the device account
    if (await this.loginPage.isLoginPageShown()) {
      console.log('[ensureLoggedIn] login page shown — logging in');
      await this.loginPage.clickLoginBtnOnLoginPage();
      await this.loginPage.skipPurpose();
      return;
    }
    // "Select profile" (IN) has no BNB to reach My Page — clickLoginOnMypage logs in from it
    if (!(await this.loginPage.isSelectProfileShownForIn()) && (await this.isLoggedIn())) {
      console.log('[ensureLoggedIn] already logged in');
      return;
    }
    console.log('[ensureLoggedIn] not logged in — logging in');
    await this.clickLoginOnMypage();
    await this.loginPage.clickLoginBtnOnLoginPage();
    await this.loginPage.skipPurpose();
  }

  /** True when Logout is found at the bottom of My Page. */
  private async isLoggedIn(): Promise<boolean> {
    // My Page can still be loading while login completes — return false so verifyLoggedIn re-checks instead of failing
    const ready = await this.prepareMypage(10000).then(() => true, () => false);
    return ready && (await this.scrollToLogoutButton());
  }

  /** Logout button must be found at the bottom of My Page. */
  async verifyLoggedIn(options: { continueOnFail?: boolean } = {}): Promise<void> {
    let loggedIn = await this.isLoggedIn();
    if (!loggedIn) {
      // Login can still be completing in the background (CN authorizes after the tap), so it is re-checked
      console.log('[verifyLoggedIn] Logout not found yet — re-checking for up to 15s');
      loggedIn = await driver
        .waitUntil(() => this.isLoggedIn(), { timeout: 15000, interval: 2000 })
        .then(() => true, () => false);
    }
    console.log(`[verifyLoggedIn] ${loggedIn}`);
    // Stops here, except in HOME_02 where the failure is recorded and the TC goes on
    const mark = options.continueOnFail ? markFailed : markFailedAndStop;
    mark([{ label: 'user is not logged in (Logout button not found on My Page)', pass: loggedIn }], 'verifyLoggedIn');
  }

  /** The "Join Samsung Rewards" tooltip must not show on My Page. */
  async verifyNoJoinRewardsTooltip(): Promise<void> {
    const shown = await isDisplayedOrFalse(this.locator.joinRewardsTooltip);
    markFailed([{ label: '"Join Samsung Rewards" tooltip is shown on My Page', pass: !shown }], 'verifyNoJoinRewardsTooltip');
  }

  /** Rewards points shown on the My Page dashboard. */
  async getRewardsPoints(): Promise<number> {
    await this.prepareMypage();
    const shown = await waitForDisplayedOrFalse(this.locator.rewardsPoints, { timeout: 5000 });
    markFailedAndStop([{ label: 'Rewards points not found on My Page', pass: shown }], 'getRewardsPoints');
    const points = parsePoints(await getElementLabel(this.locator.rewardsPoints));
    console.log(`[getRewardsPoints] My Page points=${points}`);
    return points;
  }

  /** Opens the Samsung Rewards web page from My Page and reads its points. */
  async getRewardsPointsOnRewardsPage(): Promise<number> {
    await clickElement(this.locator.rewardsPoints, { timeout: 3000 });
    const ready = await prepareWebViewPage('mypageRewards', () => this.locator.rewardsPagePoints, 15000);
    // Must be displayed: a hidden dashboard still holds a default "0 P" in the DOM, which would pass by accident
    const shown = ready && (await waitForDisplayedOrFalse(this.locator.rewardsPagePoints, { timeout: 8000 }));
    markFailedAndStop([{ label: 'Rewards points not shown on the Samsung Rewards page', pass: shown }], 'getRewardsPointsOnRewardsPage');
    const points = parsePoints(await this.locator.rewardsPagePoints.getText());
    console.log(`[getRewardsPointsOnRewardsPage] Rewards page points=${points}`);
    await switchToNative();
    return points;
  }

  /** The three points values must be the same. */
  verifyRewardsPointsMatch(homePoints: number, mypagePoints: number, rewardsPagePoints: number): void {
    const same = homePoints === mypagePoints && homePoints === rewardsPagePoints;
    const detail = `Home=${homePoints}, My Page=${mypagePoints}, Rewards page=${rewardsPagePoints}`;
    console.log(`[verifyRewardsPointsMatch] ${same} (${detail})`);
    markFailed([{ label: 'Rewards points differ', pass: same, detail }], 'verifyRewardsPointsMatch');
  }

  /** Rewards / Wishlist are not offered on every site (site.features). */
  getAvailableDashboardMenus(site: LoadedSite): DashboardMenu[] {
    return DASHBOARD_MENUS.filter((menu) => menu === 'vouchers' || site.features[menu] !== false);
  }

  /** Selects a dashboard menu (Rewards / Vouchers / Wishlist) on My Page. */
  async selectDashboardMenu(menu: DashboardMenu): Promise<void> {
    await switchToNative();
    // My Page keeps its scroll position, so swipe back to the top when the dashboard is off screen
    if (!(await isDisplayedOrFalse(this.locator.dashboardMenu(menu)))) {
      await swipeByBoundary('down', 0.95);
    }
    await markFailedAndStop(
      () => clickElement(this.locator.dashboardMenu(menu), { timeout: 5000 }),
      `[selectDashboardMenu] dashboard menu not found on My Page: ${menu}`
    );
  }

  /** The page opened from the dashboard must show the menu's tab selected. */
  async verifyDashboardMenuRedirected(menu: DashboardMenu): Promise<void> {
    const pass = await waitForDisplayedOrFalse(this.locator.dashboardMenuTab(menu), { timeout: 10000 });
    const actual = (await getElementLabel(this.locator.selectedMypageTab)).replace(/\n/g, ' / ');
    console.log(`[verifyDashboardMenuRedirected] expected selected tab=${menu} actual selected tab="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: `dashboard menu did not open its page: ${menu}`, pass, detail: `expected selected tab=${menu}, actual="${actual}"` }],
      'verifyDashboardMenuRedirected'
    );
  }

  /** Menus below the dashboard shown on the site (data/sites-data mypageMenuList). */
  getAvailableProductMenus(site: LoadedSite): ProductMenu[] {
    return PRODUCT_MENUS.filter((menu) => site.mypageMenuList?.[menu] === true);
  }

  /** Selects a menu below the dashboard on My Page and returns its name for the redirect check. */
  async selectProductMenu(menu: ProductMenu): Promise<string> {
    await switchToNative();
    const menuElement = this.locator.productMenu(menu);
    if (!(await isDisplayedOrFalse(menuElement))) {
      // scrollUntilVisible only scrolls down — start from the top, since My Page can be left scrolled past the menu
      await flingToStart();
      await scrollUntilVisible(menuElement, 3);
    }
    const menuLabel = (await getElementLabel(menuElement)).replace(/\n/g, ' ');
    await this.saveWebViewBaseline();
    await markFailedAndStop(
      () => clickElement(menuElement, { timeout: 5000 }),
      `[selectProductMenu] menu not found on My Page: ${menu}`
    );
    return menuLabel;
  }

  /** The opened page's names must contain the clicked menu's name (see getOpenedPageName). */
  async verifyPageTitleMatchesMenu(menuLabel: string): Promise<void> {
    const { pass, actual } = await this.waitForPageNamed(menuLabel);
    console.log(`[verifyPageTitleMatchesMenu] expected menu="${menuLabel}" actual page="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: `page title does not match the menu: ${menuLabel}`, pass, detail: `expected menu="${menuLabel}", actual page="${actual}"` }],
      'verifyPageTitleMatchesMenu'
    );
  }

  /** The menu's own page content (mypage.locator *Page) must be shown — in the newly opened WebView window (CSS locator) or on the native screen (xpath). */
  async verifyMenuPageContentShown(menu: ProductMenu): Promise<void> {
    const isNativePage = /^[/(]/.test(String((await this.locator.productMenuPage(menu)).selector));
    let pass: boolean;
    let actual: string;
    if (isNativePage) {
      await switchToNative();
      pass = await waitForDisplayedOrFalse(this.locator.productMenuPage(menu), { timeout: 15000 });
      actual = `${pass ? 'shown' : 'not shown'} on the native screen`;
    } else {
      // My Repairs opens about 15s after the click, behind the SSO hop
      const url = await this.switchToNewWebViewWindow(20000);
      pass = !!url && (await waitForDisplayedOrFalse(this.locator.productMenuPage(menu), { timeout: 15000 }));
      actual = url ? `${pass ? 'shown' : 'not shown'} in the new WebView window ${url}` : 'no new WebView window opened';
      await switchToNative();
    }
    console.log(`[verifyMenuPageContentShown] expected=${menu} page content shown actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: `${menu} page content not shown`, pass, detail: actual }], 'verifyMenuPageContentShown');
  }

  /** Switches to the WebView window the last menu click opened (absent from the baseline); returns its URL, '' when none opens. */
  private async switchToNewWebViewWindow(timeoutMs: number): Promise<string> {
    if (!(await switchToWebView(timeoutMs))) {
      return '';
    }
    let url = '';
    await driver
      .waitUntil(
        async () => {
          // The SSO hop (account.samsung.com) closes and the menu page opens in another window
          const window = (await getDetailedWebViewWindows()).find(
            (w) => !this.knownPageIds.has(w.webviewPageId) && !w.url.includes('account.samsung.com')
          );
          if (!window) {
            return false;
          }
          await driver.switchToWindow(window.webviewPageId);
          url = window.url;
          return true;
        },
        { timeout: timeoutMs, interval: 500 }
      )
      .catch(() => undefined);
    return url;
  }

  /**
   * Names the opened page shows: title and URL of WebView pages opened since the click (CDP, no context switch),
   * the selected tab, the page heading, the title next to Back, the browser address bar and an external app's package.
   */
  private async getOpenedPageName(): Promise<string> {
    const newPages = (await getBrowserPages()).filter((page) => !this.knownPageIds.has(page.id));
    const currentPackage = await driver.getCurrentPackage().catch(() => '');
    const names = [
      ...newPages.flatMap((page) => [page.title, page.url.split('?')[0]]),
      await getElementLabel(this.locator.selectedMypageTab),
      await getElementLabel(this.locator.subPageHeading),
      await getElementLabel(this.locator.subPageTitle),
      await getElementLabel(this.headerLocator.browserUrlBar),
      currentPackage === targetPackage() ? '' : currentPackage,
    ];
    return names.filter(Boolean).join(' | ').replace(/\n/g, ' / ');
  }

  /** After Back, the opened page is gone and the menu is shown on My Page again. */
  async verifyReturnedToMypage(menu: MypageMenu): Promise<void> {
    await switchToNative();
    const menuElement = this.locator.mypageMenu(menu);
    // Every page opened from My Page has a Back button, My Page itself has none
    const pageClosed = await this.locator.subPageBackButton
      .waitForDisplayed({ timeout: 3000, reverse: true })
      .then(() => true, () => false);
    // My Page can come back scrolled (e.g. after the Samsung account app), so the menu is looked for further down too
    if (pageClosed && !(await isDisplayedOrFalse(menuElement))) {
      await scrollUntilVisible(menuElement, 3);
    }
    const pass = pageClosed && (await waitForDisplayedOrFalse(menuElement, { timeout: 3000 }));
    const actual = (await getElementLabel(menuElement)).replace(/\n/g, ' / ');
    console.log(`[verifyReturnedToMypage] expected=${menu} menu on My Page actual="${actual}" page closed=${pageClosed} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: `not back on My Page after Back: ${menu}`, pass, detail: `menu on My Page="${actual}", page closed=${pageClosed}` }],
      'verifyReturnedToMypage'
    );
  }

  /** Registered Products must be shown on My Page — searched from the top, scrolling down up to 2 times. */
  async verifyRegisteredProductsShown(): Promise<void> {
    await switchToNative();
    await flingToStart();
    await scrollUntilVisible(this.locator.registeredProductsArea, 3);
    const pass = await waitForDisplayedOrFalse(this.locator.registeredProductsArea, { timeout: 5000 });
    console.log(`[verifyRegisteredProductsShown] expected=Registered Products shown actual=${pass ? 'shown' : 'not shown'} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'Registered Products not shown on My Page', pass }], 'verifyRegisteredProductsShown');
  }

  /** The recommended products area ("Suggested for …") must be shown — scrolling down up to 2 times. */
  async verifyRecommendedAreaShown(): Promise<void> {
    await scrollUntilVisible(this.locator.recommendedArea, 3);
    const pass = await waitForDisplayedOrFalse(this.locator.recommendedArea, { timeout: 5000 });
    const actual = pass ? `"${(await getElementLabel(this.locator.recommendedArea)).replace(/\n/g, ' / ')}"` : 'not shown';
    console.log(`[verifyRecommendedAreaShown] expected=recommended area shown actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop([{ label: 'recommended area not shown on My Page', pass }], 'verifyRecommendedAreaShown');
  }

  /** The recommended area must sit right below Registered Products. */
  async verifyRecommendedAreaBelowRegisteredProducts(): Promise<void> {
    const maxGap = this.getMaxGapBelow();
    const gap = await this.getVerticalGap(this.locator.registeredProductsArea, this.locator.recommendedArea);
    const pass = gap >= 0 && gap <= maxGap;
    console.log(`[verifyRecommendedAreaBelowRegisteredProducts] expected gap=0~${maxGap}px actual gap=${gap}px result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: 'recommended area not right below Registered Products', pass, detail: `gap=${gap}px, allowed 0~${maxGap}px` }],
      'verifyRecommendedAreaBelowRegisteredProducts'
    );
  }

  /**
   * Support sits right below recommended (if shown) or Registered Products.
   * CN/IN/IL: this check only is skipped; the TC still runs Support~Logout.
   * Other sites: Registered Products area must be shown (devices optional); missing → markFailed and continue.
   */
  async verifySupportBelowProductsArea(): Promise<void> {
    const siteCode = getRunConfig().siteCode;
    if (SKIP_SUPPORT_BELOW_SITES.includes(siteCode)) {
      console.log(`[verifySupportBelowProductsArea] skipped for ${siteCode}`);
      return;
    }
    await switchToNative();
    await flingToStart();
    await scrollUntilVisible(this.locator.registeredProductsArea, 3);
    const registeredShown = await waitForDisplayedOrFalse(this.locator.registeredProductsArea, { timeout: 5000 });
    console.log(`[verifySupportBelowProductsArea] expected Registered Products shown actual=${registeredShown ? 'shown' : 'not shown'} result=${registeredShown ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'Registered Products area not shown on My Page', pass: registeredShown }], 'verifySupportBelowProductsArea');
    if (!registeredShown) {
      return;
    }

    await scrollUntilVisible(this.locator.supportMenu, 5);
    const hasRecommended = await isDisplayedOrFalse(this.locator.recommendedArea);
    const upperName = hasRecommended ? 'recommended area' : 'Registered Products';
    const upper = hasRecommended ? this.locator.recommendedArea : this.locator.registeredProductsArea;

    const maxGap = this.getMaxGapBelow();
    const gap = await this.getVerticalGap(upper, this.locator.supportMenu);
    const pass = gap >= 0 && gap <= maxGap;
    console.log(`[verifySupportBelowProductsArea] expected Support below ${upperName} gap=0~${maxGap}px actual gap=${gap}px result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: `Support not right below ${upperName}`, pass, detail: `gap=${gap}px, allowed 0~${maxGap}px` }],
      'verifySupportBelowProductsArea'
    );
  }

  /** Pixels between the bottom of `upper` and the top of `lower`; NaN when either is not found. */
  private async getVerticalGap(upper: ChainablePromiseElement, lower: ChainablePromiseElement): Promise<number> {
    return Promise.all([upper.getLocation(), upper.getSize(), lower.getLocation()])
      .then(([upperTop, upperSize, lowerTop]) => Math.round(lowerTop.y - (upperTop.y + upperSize.height - 1)))
      .catch(() => NaN);
  }

  /** Largest gap still counted as "right below" — US leaves more room between My Page sections. */
  private getMaxGapBelow(): number {
    return getRunConfig().siteCode === 'US' ? 400 : 10;
  }

  /** Bottom menus shown on the site (data/sites-data mypageMenuList). */
  getAvailableSettingsMenus(site: LoadedSite): SettingsMenu[] {
    return SETTINGS_MENUS.filter((menu) => site.mypageMenuList?.[menu] === true);
  }

  /** The bottom menu area (Support ~ Logout) must have as many rows as mypageMenuList enables — catches menus added to the app. */
  async verifySettingsMenuCount(site: LoadedSite): Promise<void> {
    await switchToNative();
    const expected = this.getAvailableSettingsMenus(site);
    await this.scrollToLogoutButton();
    const known: string[] = [];
    for (const menu of expected) {
      if (await this.locator.settingsMenuButton(menu).isExisting()) {
        known.push(await getElementLabel(this.locator.settingsMenuButton(menu)));
      }
    }
    // Rows sit beside the first menu; some sites (UK) wrap Logout one level deeper
    const rows = known.length ? await this.locator.settingsMenuRows(known[0]) : [];
    const labels: string[] = [];
    for (const row of rows) {
      labels.push(((await row.getAttribute('content-desc')) ?? '').replace(/\s+/g, ' ').trim());
    }
    const knownNames = known.map((label) => label.replace(/\s+/g, ' ').trim().toLowerCase());
    const unexpected = labels.filter((label) => !knownNames.includes(label.toLowerCase()));
    const pass = labels.length === expected.length && !unexpected.length;
    console.log(`[verifySettingsMenuCount] expected=${expected.length} [${expected.join(', ')}] actual=${labels.length} [${labels.join(', ')}] unexpected=[${unexpected.join(', ')}] result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'bottom menus differ from site data', pass, detail: `expected ${expected.length}, actual ${labels.length}, not in data: ${unexpected.join(', ') || 'none'}` }], 'verifySettingsMenuCount');
  }
  /** Selects a bottom menu (Support ~ Logout) on My Page and returns its name ('' when it could not be clicked). */
  async selectSettingsMenu(menu: SettingsMenu): Promise<string> {
    await switchToNative();
    const menuElement = this.locator.settingsMenuButton(menu);
    if (!(await isDisplayedOrFalse(menuElement))) {
      // scrollUntilVisible only scrolls down — start from the top, since My Page can be left scrolled past the menu
      await flingToStart();
      await scrollUntilVisible(menuElement, 5);
    }
    // A row clipped by the BNB (e.g. 39px of Settings shown) does not take the tap — move it up first
    if ((await menuElement.getSize('height').catch(() => 0)) < 100) {
      await swipeByBoundary('up', 0.3);
    }
    const menuLabel = (await getElementLabel(menuElement)).replace(/\n/g, ' ');
    await this.saveWebViewBaseline();
    const clicked = await clickElement(menuElement, { timeout: 5000 }).then(() => true, () => false);
    // A missing menu is recorded and the next menu is checked
    markFailed([{ label: `menu not found on My Page: ${menu}`, pass: clicked }], 'selectSettingsMenu');
    return clicked ? menuLabel : '';
  }

  /** Verifies what the bottom menu opened: its sub-menu list, the Samsung account, the logout popup or its page. */
  async verifySettingsMenuPage(menu: SettingsMenu, menuLabel: string): Promise<void> {
    switch (menu) {
      case 'accountManagement':
        return this.verifyAccountManagementPage();
      case 'logout':
        return this.verifyLogoutPopupShown();
      case 'smartThings':
        return this.verifyPageTitleMatchesMenu(menuLabel);
      default:
        return this.verifySubMenus(menuLabel);
    }
  }

  /** Click each row → verify the opened page → Back. Nested lists (e.g. Personal Data) run the same loop. */
  private async verifySubMenus(listTitle: string): Promise<void> {
    await this.listIsOpen(listTitle, 5000);
    await this.verifyGiveFeedbackHidden();

    const extraByMenu = await this.extrasOnThisList();
    const count = await this.getSubMenuCount();
    markFailed([{ label: `no sub-menu shown: ${listTitle}`, pass: count > 0 }], 'verifySubMenus');

    for (let i = 0; i < count; i++) {
      const menuName = await this.clickSubMenu(i, count, listTitle);
      if (!menuName) {
        continue;
      }
      await this.verifyOpenedPage(menuName, extraByMenu.get(menuName.replace(/\s+/g, '').toLowerCase()));
      if (!(await this.goBackToList(listTitle))) {
        markFailed([{ label: `could not return to the sub-menu list, rest not checked: ${listTitle}`, pass: false }], 'verifySubMenus');
        return;
      }
    }
  }

  /** Nested list, native screen (Push switch), or a page whose title/URL contains the menu name. */
  private async verifyOpenedPage(menuName: string, extra?: ExtraPageCheck): Promise<void> {
    const leftList = await this.menuRowGone(menuName);
    if (leftList && (await this.listIsOpen(menuName, 0))) {
      await this.verifySubMenus(menuName);
      return;
    }
    if (extra?.nativeShown) {
      const shown = leftList && (await extra.nativeShown());
      console.log(`[verifyOpenedPage] "${menuName}" expected=native page actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'PASS' : 'FAIL'}`);
      markFailed([{ label: `sub-menu page not opened: ${menuName}`, pass: Boolean(shown) }], 'verifyOpenedPage');
      return;
    }
    await this.verifyRedirected(menuName, extra?.accept ?? []);
  }

  /** Closes the opened page until this list is back — an external app is closed, TrustArc needs Back twice. */
  private async goBackToList(listTitle: string): Promise<boolean> {
    await switchToNative();
    if (await this.listIsOpen(listTitle, 0)) {
      return true;
    }
    if ((await driver.getCurrentPackage().catch(() => '')) !== targetPackage()) {
      await closeExternalBrowserIfOpen();
      if (await this.listIsOpen(listTitle, 3000)) {
        return true;
      }
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      await driver.back();
      if (await this.listIsOpen(listTitle, 2000)) {
        return true;
      }
    }
    console.log(`[goBackToList] list "${listTitle}" not shown after Back`);
    return false;
  }

  /** True when the open list's title equals `listTitle` (checked once when timeoutMs is 0). */
  private async listIsOpen(listTitle: string, timeoutMs: number): Promise<boolean> {
    const isOpen = async () => this.isSameTitle(await getElementLabel(this.locator.subMenuListTitle), listTitle);
    if (timeoutMs === 0) {
      return isOpen();
    }
    return driver.waitUntil(isOpen, { timeout: timeoutMs, interval: 300 }).then(() => true, () => false);
  }

  /** Give Feedback must not be offered on the sub-menu list. */
  private async verifyGiveFeedbackHidden(): Promise<void> {
    const shown = await isDisplayedOrFalse(this.locator.giveFeedbackMenu);
    console.log(`[verifyGiveFeedbackHidden] expected=Give Feedback not shown actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'FAIL' : 'PASS'}`);
    markFailed([{ label: 'Give Feedback is shown on the sub-menu list', pass: !shown }], 'verifyGiveFeedbackHidden');
  }

  /** Extra checks for rows on this list whose page does not contain the menu name. Keyed by the on-screen name. */
  private async extrasOnThisList(): Promise<Map<string, ExtraPageCheck>> {
    const checks: ExtraPageCheck[] = [
      // US opens the FAQ on order-help.us.samsung.com in Chrome
      { row: this.shoplocator.shopQnA, accept: [...SHOP_MENU_URL_PATHS.shopQnA!, 'order-help'] },
      { row: this.shoplocator.contact, accept: [...SHOP_MENU_URL_PATHS.contact!, ...SHOP_MENU_URL_PATHS.supportHome!] },
      { row: this.shoplocator.supportHome, accept: [...SHOP_MENU_URL_PATHS.supportHome!] },
      { row: this.locator.cookiePreferencesMenu, accept: ['trustarc', 'consent', 'privacy', 'cookie'] },
      { row: this.locator.marketingPreferencesMenu, accept: ['profile-setting', 'account.samsung.com', SAMSUNG_ACCOUNT_PACKAGE] },
      { row: this.locator.supportTopMenu, accept: ['サポート', '/support'] },
      // US Terms and Conditions of Sale opens the legal page in Chrome
      { row: this.locator.appTermsMenu, accept: ['利用規約', 'terms-and-conditions', '/common/legal/'] },
      { row: this.locator.privacyPolicyMenu, accept: ['プライバシーポリシー'] },
      { row: this.locator.legalInfoMenu, accept: ['法務関連'] },
      {
        row: this.locator.pushNotificationMenu,
        nativeShown: () => waitForDisplayedOrFalse(this.locator.pushNotificationSwitch, { timeout: 5000 }),
      },
      {
        row: this.locator.selectCountryMenu,
        nativeShown: () => waitForDisplayedOrFalse(this.onboardingLocator.countryContinueButton, { timeout: 5000 }),
      },
    ];
    const found = new Map<string, ExtraPageCheck>();
    for (const extra of checks) {
      const label = await getElementLabel(extra.row);
      if (label) {
        found.set(label.replace(/\s+/g, '').toLowerCase(), extra);
      }
    }
    return found;
  }

  /** Account Management must open the Samsung account settings (CN "退出登录" / US "Manage Samsung Account": the app's own account page). */
  private async verifyAccountManagementPage(): Promise<void> {
    await switchToNative();
    // IN: Account Management lists "Delete Account" first — the Samsung account opens from it
    const openedViaDeleteAccount = await clickIfDisplayed(this.locator.deleteAccountMenu, 2000);
    const { pass, expected, actual } = await this.waitForSamsungAccountSettings(() =>
      isDisplayedOrFalse(this.locator.appAccountPage)
    );
    console.log(`[verifyAccountManagementPage] expected activity="${expected}" actual activity="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'Samsung account settings not opened from Account Management', pass, detail: `expected="${expected}", actual="${actual}"` }],
      'verifyAccountManagementPage'
    );
    if (openedViaDeleteAccount) {
      await driver.back();
    }
  }

  /** Logout must ask for confirmation first; the popup is closed afterwards with Back, so the user stays logged in. */
  private async verifyLogoutPopupShown(): Promise<void> {
    const pass = await waitForDisplayedOrFalse(this.locator.logoutOkayButton, { timeout: 5000 });
    const actual = pass ? `popup with "${await getElementLabel(this.locator.logoutOkayButton)}"` : 'no popup';
    console.log(`[verifyLogoutPopupShown] expected=logout confirm popup actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'logout confirm popup not shown', pass, detail: actual }], 'verifyLogoutPopupShown');
  }

  /** Clicks the first product in the recommended area and returns its name (content-desc). */
  async clickFirstRecommendedProduct(): Promise<string> {
    const product = this.locator.recommendedFirstProduct;
    const shown = await waitForDisplayedOrFalse(product, { timeout: 3000 });
    markFailedAndStop([{ label: 'first recommended product not shown', pass: shown }], 'clickFirstRecommendedProduct');
    const productName = (await getElementLabel(product)).replace(/\n/g, ' ');
    console.log(`[clickFirstRecommendedProduct] product="${productName}"`);
    await clickElement(product, { timeout: 3000 });
    return productName;
  }

  /** The page opened from the recommended product must be its BC/PD — names compared on BC/PD, or the product found on the native PD. */
  async verifyRecommendedProductPage(productName: string): Promise<void> {
    const bcPdName = await this.pfPage.getBcPdProductName();
    if (bcPdName === null) {
      // Not a BC/PD WebView page — some products open the native PD
      await markFailedAndStop(
        () => this.pdPage.verifySkuForNativePdPage(productName),
        `[verifyRecommendedProductPage] product not shown on BC/PD or native PD: "${productName}"`
      );
      console.log(`[verifyRecommendedProductPage] expected="${productName}" actual=shown on native PD result=PASS`);
      return;
    }
    const expected = normalizeProductName(productName);
    const pass = productNameMatches(expected, bcPdName);
    console.log(`[verifyRecommendedProductPage] expected="${expected}" actual BC/PD="${bcPdName}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'recommended product page mismatch', pass, detail: `expected "${productName}", actual BC/PD "${bcPdName}"` }],
      'verifyRecommendedProductPage'
    );
  }

  /** The My Page profile must show the name of the account signed in on the device (not for CN — it shows a random shop nickname). */
  async verifyProfileName(accountName: string): Promise<void> {
    if (getRunConfig().siteCode === 'CN') {
      console.log('[verifyProfileName] CN — skipped (random shop nickname shown instead of the account name)');
      return;
    }
    const profileCard = this.locator.profileCard(accountName);
    // My Page keeps its scroll position, so swipe back to the top when the card is off screen
    if (!(await isDisplayedOrFalse(profileCard))) {
      await swipeByBoundary('down', 0.95);
    }
    const pass = await waitForDisplayedOrFalse(profileCard, { timeout: 5000 });
    const actual = (await getElementLabel(profileCard)).replace(/\n/g, ' / ') || '(profile with this name not found)';
    console.log(`[verifyProfileName] expected name="${accountName}" actual My Page profile="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'account name not shown on the My Page profile', pass, detail: `expected="${accountName}", actual="${actual}"` }],
      'verifyProfileName'
    );
  }

  /** Taps the account name on the My Page profile card. */
  async clickProfileOnMypage(accountName: string): Promise<void> {
    const profileCard = this.locator.profileCard(accountName);
    const shown = await waitForDisplayedOrFalse(profileCard, { timeout: 5000 });
    markFailedAndStop([{ label: 'profile not found on My Page', pass: shown }], 'clickProfileOnMypage');

    const siteCode = getRunConfig().siteCode;
    const { x, y } = await profileCard.getLocation();
    const { width } = await profileCard.getSize();
    const tapX = Math.round(RTL_SITES.includes(siteCode) ? x + width - PROFILE_TAP_OFFSET.x : x + PROFILE_TAP_OFFSET.x);
    const tapY = Math.round(y) + (['CL', 'PE'].includes(siteCode) ? PROFILE_TAP_OFFSET.yForClPe : PROFILE_TAP_OFFSET.y);
    console.log(`[clickProfileOnMypage] tap position (${tapX}, ${tapY})`);
    await tapAtCoordinates(tapX, tapY);
  }

  /** Selecting the profile must open the Samsung account settings screen (activity only — the name is not compared). */
  async verifyProfileRedirected(): Promise<void> {
    await switchToNative();
    const { pass, expected, actual } = await this.waitForSamsungAccountSettings();
    console.log(`[verifyProfileRedirected] expected activity="${expected}" actual activity="${actual}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'Samsung account settings not opened from the profile', pass, detail: `expected="${expected}", actual="${actual}"` }],
      'verifyProfileRedirected'
    );
  }

  /** Waits up to 10s for the Samsung account settings activity (or `alsoAccept`); returns the activity seen last. */
  private async waitForSamsungAccountSettings(
    alsoAccept: () => Promise<boolean> = async () => false
  ): Promise<{ pass: boolean; expected: string; actual: string }> {
    const expected = `${SAMSUNG_ACCOUNT_PACKAGE}/…${SAMSUNG_ACCOUNT_SETTINGS_ACTIVITY}`;
    let actual = '';
    const pass = await driver
      .waitUntil(
        async () => {
          const currentPackage = await driver.getCurrentPackage();
          const currentActivity = await driver.getCurrentActivity();
          actual = `${currentPackage}/${currentActivity}`;
          const isSettings = currentPackage === SAMSUNG_ACCOUNT_PACKAGE && currentActivity.endsWith(SAMSUNG_ACCOUNT_SETTINGS_ACTIVITY);
          return isSettings || (await alsoAccept());
        },
        { timeout: 10000, interval: 500 }
      )
      .then(() => true, () => false);
    return { pass, expected, actual };
  }

  /** My Page > Settings, then the given rows in order; My Page and Settings are skipped when the Settings page is already open. */
  private async openSettingsMenus(menus: ChainablePromiseElement[], step: string): Promise<void> {
    await switchToNative();
    // Already in Settings only on a sub page — My Page itself can show a same-named menu (PE "Notificaciones" inbox)
    const inSettings = (await isDisplayedOrFalse(menus[0])) && (await isDisplayedOrFalse(this.locator.subPageBackButton));
    if (!inSettings) {
      await this.prepareMypage();
      menus = [this.locator.settingsMenu, ...menus];
    }
    for (const menu of menus) {
      await scrollUntilVisible(menu, 5);
      // A row clipped by the BNB (e.g. PE Settings, 61px shown) does not take the tap — move it up first
      if ((await menu.getSize('height').catch(() => 0)) < 100) {
        await swipeByBoundary('up', 0.3);
      }
      await markFailedAndStop(() => clickElement(menu, { timeout: 5000 }), `[${step}] menu not found under My Page > Settings`);
    }
  }

  /** My Page > Settings > Select Country, then selects the given country. */
  async changeCountryInSettings(countryName?: string): Promise<void> {
    await this.openSettingsMenus([this.locator.selectCountryMenu], 'changeCountryInSettings');
    await new OnboardingPage().selectCountry(countryName);
  }

  /** My Page > Settings > Push Notification, then verifies the notification switch is shown. Missing page → Fail reason, continue. */
  async openPushNotificationMenu(): Promise<void> {
    await this.openSettingsMenus([this.locator.pushNotificationMenu], 'openPushNotificationMenu');
    const ready = await waitForDisplayedOrFalse(this.locator.pushNotificationSwitch, { timeout: 5000 });
    markFailed([{ label: 'Push Notification page not shown (switch not found)', pass: ready }], 'openPushNotificationMenu');
  }

  /** The switch must match the option chosen at first launch ('yes' = on); then goes back to Settings. Mismatch → Fail reason, continue. */
  async verifyNotification(option: 'yes' | 'no'): Promise<void> {
    await switchToNative();
    const checked = (await this.locator.pushNotificationSwitch.getAttribute('checked').catch(() => '')) === 'true';
    const expected = option === 'yes';
    const pass = checked === expected;
    console.log(`[verifyNotification] expected=${expected ? 'on' : 'off'} actual=${checked ? 'on' : 'off'} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: 'notification setting does not match the first-launch choice', pass, detail: `expected ${expected ? 'on' : 'off'}, actual ${checked ? 'on' : 'off'}` }],
      'verifyNotification'
    );
    await this.pressBack();
  }

  /** My Page > Settings > Personal Data Management > Cookie Preferences, then verifies the TrustArc choices are shown. */
  async openCookiePreferencesMenu(): Promise<void> {
    // Only the sites marked in site data (initialSetup.trustArcCookie) have cookie preferences to check
    if (!getSiteData().initialSetup?.trustArcCookie) {
      console.log('[openCookiePreferencesMenu] TrustArc cookie is not required for this site — skipped');
      return;
    }
    await this.openSettingsMenus([this.locator.personalDataManagementMenu, this.locator.cookiePreferencesMenu], 'openCookiePreferencesMenu');
    // The consent can open on its summary first — "More info" (US: "Continue") shows the per-category choices
    if (!(await waitForDisplayedOrFalse(this.locator.trustArcSaveButton, { timeout: 15000 }))) {
      await clickIfDisplayed(this.locator.trustArcMoreInfoButton, 3000);
      // US shows a summary on the first visit — its Continue returns to the list, so open the menu again
      if (!(await waitForDisplayedOrFalse(this.locator.trustArcSaveButton, { timeout: 5000 }))) {
        await clickIfDisplayed(this.locator.cookiePreferencesMenu, 3000);
      }
    }
    const ready = await waitForDisplayedOrFalse(this.locator.trustArcSaveButton, { timeout: 10000 });
    markFailed([{ label: 'Cookie Preferences not shown (TrustArc choices not found)', pass: ready }], 'openCookiePreferencesMenu');
  }

  /** Every cookie category must still hold the choice made at first launch ('decline' = NO, 'accept' = YES); then closes with Save. */
  async verifyTrustArcCookie(choice: 'accept' | 'decline'): Promise<void> {
    if (!getSiteData().initialSetup?.trustArcCookie) {
      console.log('[verifyTrustArcCookie] TrustArc cookie is not required for this site — skipped');
      return;
    }
    // The NO/YES radio inputs are hidden by CSS, so wait on the visible preferences container instead
    const webviewReady = await prepareWebViewPage('trustArc', () => this.locator.trustArcPreferencesContent);
    const noSelected: boolean[] = [];
    if (webviewReady) {
      for (const input of await this.locator.trustArcNoInputs) {
        noSelected.push(await input.isSelected());
      }
    }
    await switchToNative();

    const expected = choice === 'decline';
    const pass = noSelected.length > 0 && noSelected.every((selected) => selected === expected);
    const actual = noSelected.map((selected) => (selected ? 'NO' : 'YES')).join(', ') || 'no choices found';
    console.log(`[verifyTrustArcCookie] expected=every category ${expected ? 'NO' : 'YES'} actual=${actual} result=${pass ? 'PASS' : 'FAIL'}`);
    markFailed(
      [{ label: 'TrustArc cookie does not match the first-launch choice', pass, detail: `expected every category ${expected ? 'NO' : 'YES'}, actual ${actual}` }],
      'verifyTrustArcCookie'
    );
    // Close the TrustArc choices with "Save" after the check (missing Save → Fail reason, continue)
    if (!(await clickIfDisplayed(this.locator.trustArcSaveButton, 5000))) {
      markFailed([{ label: 'TrustArc Save button not found', pass: false }], 'verifyTrustArcCookie');
    }
  }

  /** Options on the open Select Store sheet, each with the store its label belongs to (read from the screen, not site data). */
  async getStoreOptions(): Promise<StoreOptionItem[]> {
    await switchToNative();
    // Wait for the sheet itself: My Page rows also match storeOptionRows
    await waitForDisplayedOrFalse(this.locator.storeOption('customerStore'), { timeout: 5000 });
    // Every option matching a store locator is mapped (US shows several EPP stores)
    const storeByLabel = new Map<string, StoreOption>();
    for (const store of STORE_OPTIONS) {
      for (const option of await $$(await this.locator.storeOption(store).selector)) {
        const label = ((await option.getAttribute('content-desc')) ?? '').trim();
        if (label && !storeByLabel.has(label)) {
          storeByLabel.set(label, store);
        }
      }
    }
    const items: StoreOptionItem[] = [];
    for (const row of await this.locator.storeOptionRows) {
      // Raw label is kept for the click: some options end with a space (AE_AR)
      const label = (await row.getAttribute('content-desc')) ?? '';
      if (label.trim()) {
        items.push({ label, store: storeByLabel.get(label.trim()) });
      }
    }
    console.log(`[getStoreOptions] [ ${items.map((item) => `${item.label}=${item.store ?? 'unmapped'}`).join(', ')} ]`);
    return items;
  }

  /** Scrolls to Select Store at the bottom of My Page and clicks it. */
  async clickSelectStore(): Promise<void> {
    await switchToNative();
    const button = this.locator.selectStoreButton;
    if (!(await isDisplayedOrFalse(button))) {
      await flingToEnd();
    }
    const clicked = await clickElement(button, { timeout: 3000 }).then(() => true, () => false);
    markFailed([{ label: 'Select Store not found on My Page', pass: clicked }], 'clickSelectStore');
  }

  /** Opens the Select Store sheet again (e.g. after Back from a store page) when the option is not on screen. */
  async ensureStoreOptionShown(label: string): Promise<void> {
    await switchToNative();
    if (await isDisplayedOrFalse(this.locator.storeOptionByLabel(label))) {
      return;
    }
    await this.prepareMypage();
    await this.clickSelectStore();
  }

  /** Clicks the option with this label in the Select Store sheet; false (recorded as a failure) when it is not found. */
  async selectStoreOption(label: string): Promise<boolean> {
    await switchToNative();
    // Lower options of a long sheet (US: 6 stores) are off screen
    await scrollUntilVisible(this.locator.storeOptionByLabel(label), 3);
    const clicked = await clickElement(this.locator.storeOptionByLabel(label), { timeout: 3000 }).then(() => true, () => false);
    markFailed([{ label: `option not found in Select Store: ${label}`, pass: clicked }], 'selectStoreOption');
    return clicked;
  }

  /** The page an option opened: its store page; Customer (the store already in use) keeps the sheet or My Page; an unmapped option fails as new to the app. */
  async verifyStoreOptionPage(item: StoreOptionItem): Promise<void> {
    if (!item.store) {
      console.log(`[verifyStoreOptionPage] option="${item.label}" expected=mapped store actual=unmapped result=FAIL`);
      markFailed([{ label: `unmapped Select Store option: ${item.label}`, pass: false }], 'verifyStoreOptionPage');
      return;
    }
    if (item.store !== 'customerStore') {
      await this.verifyShopMenuPage(item.store);
      return;
    }
    const stayed = (await waitForDisplayedOrFalse(this.locator.storeOption('customerStore'), { timeout: 2000 })) || (await this.isOnMypage());
    console.log(`[verifyStoreOptionPage] option="${item.label}" expected=Select Store or My Page actual=${stayed ? 'shown' : 'other page'} result=${stayed ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: `${item.label}: left My Page`, pass: stayed }], 'verifyStoreOptionPage');
  }
}
