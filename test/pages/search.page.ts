import { BasePage } from './base.page';
import { SearchLocator } from '../locators/search.locator';
import { switchToNative, switchToWebView, switchToWindowByPage } from '../helpers/context.helper';
import { clickElement, clickIfDisplayed, waitForDisplayedOrFalse } from '../helpers/element.helper';
import { matchesKeyword, normalizeText } from '../helpers/data.helper';
import { markFailed, markFailedAndStop } from '../helpers/report.helper';

const KEYCODE_DEL = 67;

const BLACKLIST_WORDS = ['google', 'apple', 'iphone', '@'];

/** Category line under a Suggested Searches row, e.g. "in Smartphones". */
const SMARTPHONE_CATEGORY_WORDS = ['smartphone', '智能手机', 'Điện Thoại Thông Minh', 'الهواتف الذكية', 'الجوالات الذكية', 'Téléphones Intelligents', 
'Chytré telefony', 'Okostelefonok', 'סמארטפונים', 'スマートフォン', 'Celulares', 'Smartfony', 'Akıllı Telefonlar', 'Mobiltelefoner', 'สมาร์ทโฟน'];

export class SearchPage extends BasePage {
  private readonly locator = new SearchLocator();
  private typedLength = 0;

  async openSearch(): Promise<void> {
    await this.selectHeaderIcon('search');
  }

  async search(keyword: string, submit = true): Promise<void> {
    await switchToNative();
    console.warn('[search] searching for:', keyword);
    await clickIfDisplayed(this.locator.searchInput, 3000);
    for (let index = 0; index < this.typedLength; index += 1) {
      await driver.pressKeyCode(KEYCODE_DEL);
    }
    await driver.execute('mobile: type', { text: keyword });
    if (submit) {
      await driver.keys(['Enter']);
    }
    this.typedLength = keyword.length;
    await driver.pause(500);
  }

  /** Types the keyword and leaves the suggestion list open. */
  async typeKeyword(keyword: string): Promise<void> {
    await this.search(keyword, false);
  }

  /** True when the search area (input field) is shown. */
  async isSearchAreaOpen(): Promise<boolean> {
    for (const input of await this.locator.searchInputs) {
      if (await input.isDisplayed().catch(() => false)) {
        return true;
      }
    }
    return false;
  }

  /** Closes the search area with header Back when open. True when Back was tapped. */
  async closeSearchIfOpen(): Promise<boolean> {
    if (!(await this.isSearchAreaOpen())) {
      return false;
    }
    console.log('[closeSearchIfOpen] search area open — closing with header Back');
    await clickElement(this.headerLocator.backButton);
    return true;
  }

  /** Taps header Search, checks the search area opened, then Back. */
  async openAndVerifyHeaderSearch(): Promise<void> {
    await this.openSearch();
    const shown = await driver
      .waitUntil(() => this.isSearchAreaOpen(), { timeout: 5000, interval: 300 })
      .then(() => true, () => false);
    console.log(`[openAndVerifyHeaderSearch] search area=${shown ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'Header Search did not open search area', pass: shown }], 'openAndVerifyHeaderSearch');
    await this.pressDeviceBack();
  }

  /**
   * Taps the first Popular/Trending search chip and returns its label (used as the search keyword).
   * Opens search first when the field is not already shown.
   */
  async tapTrendingSearch(): Promise<string> {
    await switchToNative();
    if (!(await this.isSearchAreaOpen())) {
      await this.openSearch();
    }
    await clickIfDisplayed(this.locator.searchInput, 3000);

    const chip = this.locator.trendingKeyword;
    const shown = await waitForDisplayedOrFalse(chip, { timeout: 10000 });
    markFailedAndStop([{ label: 'trending/popular search keyword not shown', pass: shown }], 'tapTrendingSearch');

    const keyword = ((await chip.getAttribute('content-desc').catch(() => '')) ?? '').trim();
    markFailedAndStop(
      [{ label: 'trending keyword content-desc empty', pass: Boolean(keyword) }],
      'tapTrendingSearch'
    );

    await clickElement(chip, { timeout: 5000 });
    console.log(`[tapTrendingSearch] keyword="${keyword}"`);
    return keyword;
  }

  async searchByKeyword(keyword: string): Promise<void> {
    await switchToNative();
    if (!(await this.isSearchAreaOpen())) {
      await this.openSearch();
    }
    await this.search(keyword);
  }

  async openProductFromResults(skuOrName: string): Promise<void> {
    await switchToNative();
    const card = this.locator.productCardContaining(skuOrName);
    await card.waitForDisplayed({ timeout: 20000 });
    await card.click();

    // BC/PD는 WebView인 경우가 많음
    await switchToWebView(10000);
    try {
      await switchToWindowByPage('bc');
    } catch {
      await switchToWindowByPage('pd');
    }
  }

  /** Reads the recent search keywords on the search screen, most recent first. */
  private async getSearchHistory(): Promise<string[]> {
    await switchToNative();
    const keywords: string[] = [];
    for (const keyword of await this.locator.recentKeywords) {
      keywords.push(((await keyword.getAttribute('content-desc').catch(() => '')) ?? '').trim());
    }
    return keywords;
  }

  private isSameKeyword(actual: string, expected: string): boolean {
    return actual.trim().toLowerCase() === expected.trim().toLowerCase();
  }

  /**
   * Clears recent search history when present.
   * Prefers Clear all (layout with "Recent searches\nClear all"); otherwise deletes row-by-row via X.
   */
  async clearSearchHistoryIfShown(): Promise<void> {
    await switchToNative();
    // The search screen opens a moment after the header icon; the previous page is still up until then
    await waitForDisplayedOrFalse(this.locator.searchInput, { timeout: 500 });

    for (let deleted = 0; deleted < 10; deleted += 1) {
      // Counting the list returns at once when it is empty; indexing it ([0]) would wait for a missing element
      if ((await this.locator.recentKeywordDeleteButtons.length) === 0) {
        return;
      }
      await clickElement(this.locator.recentKeywordDeleteButtons[0]);
      await driver.pause(500);
    }
  }

  /** Verifies the most recent search keyword is the searched keyword. */
  async verifySearchHistoryExists(keyword: string): Promise<void> {
    await switchToNative();
    await waitForDisplayedOrFalse(this.locator.searchInput, { timeout: 10000 });
    let history: string[] = [];
    await driver
      .waitUntil(async () => (history = await this.getSearchHistory()).length > 0, { timeout: 8000, interval: 500 })
      .catch(() => undefined);

    const recent = history[0] ?? '';
    const pass = this.isSameKeyword(recent, keyword);
    console.log(`[verifySearchHistoryExists] expected="${keyword}" actual="${recent}" result=${pass ? 'PASS' : 'FAIL'}`);
    markFailedAndStop(
      [{ label: 'Recent search keyword mismatch', pass, detail: `expected "${keyword}", found "${recent}"` }],
      'verifySearchHistoryExists'
    );
  }

  /** Removes one keyword from recent search history (its X button). */
  async deleteSearchHistoryKeyword(keyword: string): Promise<void> {
    // The X buttons are listed in the same order as the keywords
    const index = (await this.getSearchHistory()).findIndex((recent) => this.isSameKeyword(recent, keyword));
    if (index < 0) {
      markFailed([{ label: 'No search history delete button found', pass: false, detail: keyword }], 'deleteSearchHistoryKeyword');
      return;
    }
    await clickElement(this.locator.recentKeywordDeleteButtons[index]);
    console.log(`[deleteSearchHistoryKeyword] deleted "${keyword}"`);
  }

  /** Verifies the keyword is no longer in the recent searches. */
  async verifySearchHistoryDeleted(keyword: string): Promise<void> {
    let history: string[] = [];
    const deleted = await driver
      .waitUntil(
        async () => {
          history = await this.getSearchHistory();
          return !history.some((recent) => this.isSameKeyword(recent, keyword));
        },
        { timeout: 3000, interval: 500 }
      )
      .then(() => true, () => false);

    console.log(
      `[verifySearchHistoryDeleted] expected="${keyword}" not in history actual=[${history.join(', ')}] result=${deleted ? 'PASS' : 'FAIL'}`
    );
    markFailedAndStop(
      [{ label: 'Search history delete failed', pass: deleted, detail: `still found "${keyword}"` }],
      'verifySearchHistoryDeleted'
    );
  }

  /** After Back from BC/PD, the search result page (with its search box) must be shown again. */
  async verifyReturnedToSearchResults(): Promise<void> {
    await switchToNative();
    const shown = await waitForDisplayedOrFalse(this.locator.searchInput, { timeout: 5000 });
    console.log(`[verifyReturnedToSearchResults] expected=search box shown actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'PASS' : 'FAIL'}`);
    markFailed([{ label: 'Failed to return to search result page', pass: shown }], 'verifyReturnedToSearchResults');
  }

  /**
   * While typing:
   * 1) the Suggested Searches title is shown (locale text),
   * 2) suggestion rows are listed under it,
   * 3) at least one suggestion contains the typed keyword.
   * Stops when any check fails.
   */
  async verifySuggestedSearches(keyword: string): Promise<void> {
    const titleShown = await waitForDisplayedOrFalse(this.locator.suggestedSearchesArea, { timeout: 5000 })
    const suggestions = await this.getSuggestions();
    const related = suggestions.filter((suggestion) => matchesKeyword(suggestion.term, keyword));

    console.log(
      `[verifySuggestedSearches] keyword="${keyword}" titleShown=${titleShown} rows=${suggestions.length} related=${related.length} ` +
        `[${suggestions.map((suggestion) => `${suggestion.term} (${suggestion.category})`).join(', ')}]`
    );
    markFailedAndStop(
      [
        { label: 'No Suggested Searches title shown', pass: titleShown, detail: keyword },
        { label: 'No suggestion rows under Suggested Searches', pass: suggestions.length > 0, detail: keyword },
        { label: 'No suggestion contains the typed keyword', pass: related.length > 0, detail: keyword },
      ],
      'verifySuggestedSearches'
    );
  }

  /**
   * Taps the first smartphone-category suggestion that contains the keyword ("Galaxy S26" in Smartphones).
   * Returns the tapped term ("Galaxy S26") so the PF cards can be checked against it. Stops when there is none.
   */
  async openSuggestedCategory(keyword: string): Promise<string> {
    const suggestion = (await this.getSuggestions()).find(
      (row) => matchesKeyword(row.term, keyword) && this.isSmartphoneCategory(row.category)
    );
    markFailedAndStop(
      [{ label: 'No smartphone suggestion for the keyword', pass: Boolean(suggestion), detail: keyword }],
      'openSuggestedCategory'
    );

    await suggestion!.element.click();
    console.log(`[openSuggestedCategory] tapped "${suggestion!.term}" (${suggestion!.category})`);
    return suggestion!.term;
  }

  /**
   * Suggested Searches rows on screen, split into term and category ("Galaxy S26\nin Smartphones").
   * Empty when the title never appears.
   */
  private async getSuggestions(): Promise<{ term: string; category: string; element: WebdriverIO.Element }[]> {
    const suggestions: { term: string; category: string; element: WebdriverIO.Element }[] = [];
    for (const element of await this.locator.suggestedCategories) {
      const label = (await element.getAttribute('content-desc').catch(() => '')) ?? '';
      const [term = '', category = ''] = label.split('\n').map((line) => line.trim());
      if (term && (await element.isDisplayed().catch(() => false))) {
        suggestions.push({ term, category, element });
      }
    }
    return suggestions;
  }


  private isSmartphoneCategory(category: string): boolean {
    return SMARTPHONE_CATEGORY_WORDS.some((word) => normalizeText(category).includes(normalizeText(word)));
  }

  async verifySearchResultsDisplayed(): Promise<void> {
    await this.locator.searchResults.waitForDisplayed({ timeout: 15000 });
  }

  /** Searches each blacklist word and checks that the no-result message is shown. */
  async verifyBlacklistSearch(): Promise<void> {
    for (const word of BLACKLIST_WORDS) {
      await this.search(word);
      await this.verifyNoResultPage();
    }
  }

  async verifyNoResultPage(): Promise<void> {
    await switchToNative();
    const shown = await waitForDisplayedOrFalse(this.locator.noResultMessage, { timeout: 10000 });
    console.log(`[verifyNoResultPage] expected=no results actual=${shown ? 'shown' : 'not shown'} result=${shown ? 'PASS' : 'FAIL'}`);
    markFailedAndStop([{ label: 'No results page was not displayed', pass: shown }], 'verifyNoResultPage');
  }
}
