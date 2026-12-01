import { storageLabelVariants } from '../helpers/data.helper';

/**
 * Buy Configurator (WebView) locators.
 * CSS는 Hybris BC 기준. 앱 변경 시 Inspector로 보정.
 */
export class BcLocator {
  get bcLayout() {
    return $(
      [
        'body.bc-page',
        'div#pdp-page',
        '.wbc-page',
        '.wbc-page-v2',
        'section.watch-bc',
        '.watch-bc-price-bar',
      ].join(', ')
    );
  }

  get bcProductName() {
    return $('.hubble-price-bar__detail-title, .sg-product-display-name, .watch-bc-price-bar__headline, div[class*="ProductTitle_product"] h1');
  }

  

  // ---- Product Option ----
  deviceOption(label: string) {
    return $(
      [
        `.s-option-device :has(> input[data-englishname="${label}" i])`,
        `.watch-bc-option__option-item:has(> input[data-modeldisplay="${label}" i])`,
        `div[id="device_info"]:has(> div[data-modeldisplay="${label}" i])`
      ].join(', ')
    );
  }

  storageOption(storage: string) {
    const variants = storageLabelVariants(storage);
    return $(
      variants
        .flatMap((value) => [
          `.s-option-storage :has(> input[data-englishname*="${value}" i])`, 
          `#device_info [role="button"][data-modeldisplay*="${value}" i]`,
        ])
        .join(', ')
    );
  }

  caseSizeOption(size: string) {
    const value = size.replace(/\s+/g, '');
    return $(
      [
        `.watch-bc-option__option-item:has([an-la*="case size:" i][an-la*="${value}" i])`,
        `#capacity_info[an-la*="case size:" i][an-la*="${value}" i]`
      ].join(', ')
    );
  }

  connectivityOption(value: string) {
    const v = value.replace(/\s+/g, '');
    return $(
      [
        `.watch-bc-option__option-item:has([an-la*="connectivity" i][an-la*="${v}" i])`,
        `#watchConnectivity [an-la*="card:${v}" i]`,
        `#carrier_info [an-la*="connectivity" i][an-la*="${v}" i]`
      ].join(', ')
    );
  }

  colorOption(color: string) {
    return $(
      [
        `.s-option-color-special :has(> input[data-englishname="${color}" i])`,
        `.watch-bc-option__option-item:not(.is-disabled):has(> .input-case-color:is([data-modeldisplay*="${color}"i]))`,
        `div[id="#color_container"] :has(> div[data-modeldisplay="${color}" i])`
      ].join(', ')
    );

  }

  // ---- Summary ----
  get summaryDeviceName() {
    return $$(
      [
        '.hubble-product__summary .hubble-product__summary-head .s-option-title',
        'div[data-comp-name="watchBcOrderSummary"] .dvice-name',
        'div[class*="SummaryHeader_productTitleInfo"] > span:first-child'
      ].join(', ')
    );
  }

  get summarySku() {
    return $(
      [
        '.hubble-product__summary-product .s-option-summary',
        'div[data-comp-name="watchBcOrderSummary"] .model-code',
        'div[class*="SummaryHeader_modelCode"] div[class*="ModelInfo_modalInfo"] span',
      ].join(', ')
    );
  }

  get summaryOptions() {
    return $$(
      [
        '#deviceSummary .s-option-choice',
        '.total-summary__price-list',
        '[class*="SummaryHeader_productTitleInfo"] span:nth-of-type(2)'
      ].join(', ')
    );
  }

  get summaryServicePrice() {
    return $$(
      [
        '.hubble-product__summary-product-price:not(.device-price-info)', 
        `.total-summary__price-bundle-title .total-summary__price-bundle-price:not(:empty)`, 
        'div[class*="affectedTotalsSection"]',
        '.s-tradein-summary .s-trade-price, .s-trade-price-wrap > span',
        `.tradein-option-selected .tradein-option-selected__option-price > strong`,
        `.tradein-option-selected .tradein-option-selected__option-price:not(:has(> strong)) > span`
      ].join(', ')
    );
  }

  get summaryTotalPrice() {
    return $(
      [
        '.hubble-product__total-text',
        "[class*='SummaryDetails_amountContainer']",
        '.total-summary__price-total .price',
        '.hubble-price-bar__price-now',
      ].join(', ')
    );
  }

  /** Visible selected label in the option section (color is often localized). */
  optionSelectedResult(field: string) {
    const selector = this.optionSectionSelector(field);
    if (!selector) {
      return undefined;
    }
    const parts = selector
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const complete = parts.filter((part) => part.startsWith('=')).map((part) => part.slice(1).trim());
    const prefixes = parts.filter((part) => !part.startsWith('='));
    const inSection = (suffix: string) => prefixes.map((part) => `${part}${suffix}`).join(', ');

    return $(
      [
        inSection(' .is-checked'),
        inSection('.is-checked'),
        inSection(' [aria-checked="true"]'),
        ...complete,
      ]
        .filter(Boolean)
        .join(', ')
    );
  }

  optionSectionSelector(field: string): string | undefined {
    switch (field) {
      case 'deviceName':
        return '.s-option-device, .watch-bc-option__option-item:has([name*="device"]), #device_info[aria-label="Device"]';
      case 'storage':
        return '=.s-option-storage .is-checked .s-rdo-name, =[an-la^="storage:"][class*="selected" i]';
      case 'caseSize':
        // Title only — section .is-checked also matches "Color options may vary depending on the case size".
        return [
          '=.watch-bc-option__option-item:has(> .input-case-size:checked) .option-select__title',
          '=#capacity_info.Capacity_selected__8LHNQ',
        ].join(', ');
      case 'connectivity':
        return [
          '=.watch-bc-option__option-item:has(> .input-connectivity:checked) .option-select__title',
          '=#watchConnectivity [class*="selected" i]',
        ].join(', ');
      case 'color':
        // Watch case colour (not band colour): checked input-case-color label / phone / US tile.
        return [
          '=.watch-bc-option__option-item:has(> .input-case-color:checked) .option-select__title',
          '=.s-option-color-special .is-checked .s-color-name',
          '=[class*="ColorTile_container"]:has([class*="ColorTile_selected"]) [class*="ColorTile_bottomText"]',
        ].join(', ');
    }
    return undefined;
  }

  // ---- Flagship: phone BC (hubble-product template) ----

  phoneDeviceOption(label: string) {
    return $(`input[data-englishname="${label}" i], input[data-displayname="${label}" i]`);
  }

  /** Candidates for storage+RAM matching — caller compares data-displayname (format varies: "512 GB | 12 GB"). */
  get phoneStorageOptionCandidates() {
    return $$('input[data-displayname]');
  }

  /**
   * Color is selected by target SKU, not name — avoids color-name localization mismatches.
   * Scoped to an-la="(special) color:*" since data-modelcode alone can also match the
   * device/storage option that currently resolves to the same SKU. Limited/premium colors
   * use "special color:*" instead of "color:*".
   */
  phoneColorOptionBySku(sku: string) {
    return $(
      [
        `input[an-la^="color:" i][data-modelcode="${sku}" i]`,
        `input[an-la^="special color:" i][data-modelcode="${sku}" i]`,
      ].join(', ')
    );
  }

  get phoneSummaryDevice() {
    return $('#deviceSummary .s-option-title');
  }

  get phoneSummarySku() {
    return $('#deviceSummary .s-option-summary');
  }

  get phoneSummaryChoices() {
    return $$('#deviceSummary .s-option-choice .s-product-opiton');
  }

  // ---- Flagship: watch BC ----

  watchDeviceOption(label: string) {
    return $(`input.input-device[data-modeldisplay="${label}" i]`);
  }

  watchCaseSizeOption(size: string) {
    return $(`input.input-case-size[data-modeldisplay="${size}" i]`);
  }

  watchConnectivityOption(value: string) {
    return $(`input.input-connectivity[data-modeldisplay="${value}" i]`);
  }

  watchColorOption(value: string) {
    return $(`input.input-case-color[data-modeldisplay="${value}" i]`);
  }

  /**
   * Bespoke SKUs default to the "default band" model — an extra click on any other,
   * available band-type option is required to reach the bespoke target SKU
   * First not-checked/not-disabled/not-oos match wins.
   */
  get watchNonDefaultBandOption() {
    return $('input.input-band-type:not(:checked):not([disabled]):not([is-oos="true" i])');
  }

  get watchSummaryDevice() {
    return $('.total-summary .dvice-name');
  }

  get watchSummarySku() {
    return $('.total-summary .model-code');
  }

  get watchSummaryChoices() {
    return $$('.summary-main-product strong');
  }

  get addToCartButton() {
    return $(
      [
        '.price-bar-cart-btn[an-la*="top sticky bar"]:not([title])',
        '.watch-bc-price-bar__cta button',
        '.price-bar-confirm-btn[an-la="top sticky bar:add to cart"]:not([title])',
        'button[an-la*="sticky bar"]',
      ].join(', ') 
    );
  }

  get buyNowButtonCn() {
    return $('div.hubble-price-bar__price-cta:not(.inner-cta) [an-la="top sticky bar:buy now"]');
  }

  get galaxyClubBanner() {
    return $('#galaxy-club, a[an-la="samsung galaxy club:no, thanks" i]');
  }

  get galaxyClubNoButton() {
    return $(
      [
        'a[an-la="samsung galaxy club:no, thanks" i]',
        'div[an-la="samsung galaxy club:no, thanks" i]',
        '#gc-no-btn div[an-ca="option click"]',
      ].join(', ')
    );
  }

// ---- Trade-in ----
  get tradeInAddButton() {
    return $(':not(input)[an-la*="trade-in:yes"], input[an-la*="trade-in:yes"]+label');
  }

  get tradeInNoButton() {
    return $(':not(input)[an-la*="trade-in:no"], input[an-la*="trade-in:no"]+label');
  }

  get tradeInRemoveButton() {
    return $('[an-la="trade-in:delete" i], [an-la="trade-in:remove" i]');
  }

  get tradeInEditButton() {
    return $('[an-la*="trade-in:edit" i], .s-cta-change [an-la*="trade-in:change" i], [an-la*="trade-in:change" i], [an-la*="edit trade-in" i]');
  }

  get tradeInPriceLabel() {
    return $(
      '.s-trade-price, .s-apply-discount, #card-price[class*="TradeInCard_tradein__card__price"] span'
    );
  }

// ---- SC+ ----
  get scPlusAddButton() {
    return $(
      [
        '.hubble-product__options-list-wrap:not([style*="hidden"]) .js-smc',
        '.watch-bc-buyflow.care-option:not([style*="none"]) button:not([an-la*="care:none"]):not([an-la*="care:no"])',
        '[id="#vipCumCarePlus"] #molecule_careplus_item',
        '#offer_care [title="Samsung Care+"]'
      ].join(', ')
    );
  }

  get scPlusPlanOption() {
    return $(
      [
        '.hubble-product__options-payment.is-open .s-option-box',
        '.watch-bc-buyflow.care-option:not([style*="none"]) .samsung-care-tabpanel.open .samsung-care-tabpanel__option-item',
        '#molecule_care_offers[class*="CareOffers_newDesign"] #molecule_care_offer_option',
      ].join(', ')
    );
  }

  get scPlusModal() {
    return $(
      [
        '.hubble-care-popup-new.is-opened',
        '.Overlay_wrapper___OHUm',
      ].join(', ')
    );
  }

  get scPlusTermsCheckboxes() {
    return $$(
      [
       '.hubble-care-popup-new.is-opened .hubble-care-popup-new__check-list .checkbox-radio__label',
      ].join(', ')
    );
  }

  get scPlusConfirmButton() {
    return $(
      [
        'button[an-la="samsung care:confirm"]',
        'button[an-la*="samsung care"][an-la*="agree & close"]',
      ].join(', ')
    );
  }

  get scPlusAppliedLabel() {
    return $(
      [
        '#lineSummary .hubble-product__summary-product-inner .hubble-product__summary-product-option',
        '.total-summary__price-bundle .summary-care-title',
        '.SummaryDetails_flexCol__SdF7H > span',
      ].join(', ')
    );
  }

  get scPlusPriceLabel() {
    return $(
      [
        '#lineSummary .hubble-product__summary-product-inner .hubble-product__summary-product-price',
        '.total-summary__price-bundle .total-summary__price-bundle-price.price-target:not(:empty)',
        '[class*="CareOfferOption_selected"] span',
      ].join(', ')
    );
  }

  get scPlusNoButton() {
    return $(
      [
        '.hubble-product__options-list-wrap:not([style*="hidden"]) .js-smc-none',
        '.hubble-product__options-list-wrap:not([style*="hidden"]) #carenone',
        '.watch-bc-buyflow.care-option:not([style*="none"]) button[an-la="samsung care:no"]',
        '[class*="VIPCumCarePlusContainer"] button[an-la*="samsung care:no" i]',
      ].join(', ')
    );
  }

  // ---- EUP ----
  get eupAddButton() {
    return $(
      [
        '[an-la="purchase program:upgrade program" i]',
      ].join(', ')
    );
  }

  get eupApplyButton() {
    return $(
      [
        '.hubble-product__options-content__box-wrap.is-open [an-la="purchase option:upgrade program:apply"i]',
      ].join(', ')
    );
  }
  
  get eupNoButton() {
    return $('[an-la*="eup" i][an-la*="no" i], [an-la*="upgrade" i][an-la*="no" i]');
  }

  get eupRemoveButton() {
    return $(
      [
        '.hubble-product__options-content__box-wrap.is-open [an-la="upgrade program:remove"]',
      ].join(', ')
    );
  }
  get eupRemoveConfirmButton() {
    return $('.cta.js-product-del[an-la="upgrade program:delete option:yes"]');
  }

  // ---- SIM ----
  get simAddButton() {
    return $(
      [
        '.s-option-tariff a[an-la="tariff:apply"]', 
        '.contents-tariff button[aria-controls*="tariff-tab-panel"]',
      ].join(', ')
    );
  }

  get simNoButton() {
    return $(
      [
        '[an-la*="sim" i][an-la*="no" i]',
        '[an-la="tariff:no"]',
        '[an-la="tariff:none"]',
        '.s-option-tariff [an-la*="no" i]',
      ].join(', ')
    );
  }

  get simPlanOption() {
    return $(
      [
        '.contents-tariff__option-wrap.is-open .s-option-box[data-tariff-carrier]',
      ].join(', ')
    );
  }

  get simModal() {
    return $([
      '.component-area .tariff-popup__contents',
      '.component-area .bc-tariff-type1-popup.bc-popup.is-opened .bc-popup__layer',
    ].join(', ')
    );
  }

  get simPlanOptionInPopup() {
    return $(
      [
        '.tariff-popup__radio-label',
      ].join(', ')
    );
  }

  get simNextButton() {
    return $('.tariff-popup__btn-next');
  }

  get simConfirmButton() {
    return $('.tariff-popup__btn-submit, .bc-popup__cta-item .cta--emphasis');
  }

  get simTermsCheckboxes() {
    return $$(
      [
        '.tariff-popup__checkbox--required:has(input[required]):not(.tariff-popup__checkbox--checked)',
      ].join(', ')
    );
  }

  get simRemoveButton() {
    return $(
      [
        '.is-delete[an-la*="tariff:"i][an-la*=":remove"i]',
      ].join(', ')
    );
  }

  get simPriceLabel() {
    return $(
      [
        '.product_service_offers .s-selec-price',
        '.s-tariff-summary__price',
      ].join(', ')
    );
  }

  get simAppliedLabel() {
    return $(
      [
        'div[class*="Payment_paymentPlanInfo__" i]',
      ].join(', ')
    );
  }

  usCarrierPurchaseOption(connectivity: string) {
    const carrier = connectivity.toLowerCase().trim();
    return $(
      [
        `[an-la*="purchase options:" i][an-la*="${carrier}" i]`,
      ].join(', ')
    );
  }

}