export type AddressTab = 'shipping' | 'billing';

/** Address book locators. */
export class MypageProfileLocator {
  // ── Native navigation (Account page → Address book) ──────────────────────

  /** Some sites show "Addresses" directly on the Account page — try before Settings. */
  get directAddressesMenuItem() {
    return $(`//*[contains(@content-desc, 'Addresses')]`);
  }

  /** Label varies by locale: Marketing Preferences / Manage Preferences / Edit Preferences / Address Management. */
  get addressManagementMenuItem() {
    const labels = [
      'Marketing',
      'Manage Preferences',
      'Edit Preferences',
      'Préférences marketing',
      'Preferencias de marketing',
      'Preferensi Pemasaran',
      'Modifica le tue preferenze',
      'Editar preferencias',
      'Marketingvoorkeuren',
      'Preferencje marketingowe',
      'Adress- & Marketing-Einstellungen',
      'Předvolby marketingu',
      'Präferenzen bearbeiten',
      'Marketingmegkeresésekkel kapcsolatos beállítások',
      'تفضيلات التسويق',
      '地址管理',
      'Inställningar för marknadsföring',
      'Tùy chọn Tiếp thị',
      '行銷偏好設定',
      'การตั้งค่าด้านการตลาด',
      'Pazarlama Tercihleri',
      '編輯偏好',
      'マーケティング通信',
      'Os meus pedidos',
      'העדפות שיווקיות',
    ];
    const match = labels.map((label) => `contains(@content-desc, '${label}')`).join(' or ');
    return $(`//*[${match}]`);
  }

  // ── WebView: address book page ────────────────────────────────────────────

  get pageContainer() {
    return $('div.address, app-empty-address');
  }

  get emptyAddressBook() {
    return $('app-empty-address');
  }

  tab(tab: AddressTab) {
    const index = tab === 'shipping' ? '1' : '2';
    return $(`.mat-mdc-tab-labels div[aria-posinset='${index}'] div[data-an-tr='account-profile']`);
  }

  get deleteButton() {
    return $('button[data-an-la="address:delete"]');
  }

  get addAddressButton() {
    return $('.add-address-btn[data-an-la="address:add"]');
  }

  get addressFormSelector() {
    return '.address-form__fields';
  }

  get addressForm() {
    return $(this.addressFormSelector);
  }

  get saveAddressButton() {
    return $('button[data-an-la^="address:"][data-an-la$=":save"], button[data-an-la^="addresses:"][data-an-la$=":save"], button[type="submit"][data-an-la^="address:"]:not([data-an-la="address:add"])');
  }

  get editAddressButton() {
    return $('.card__edit[data-an-la="address:edit"]');
  }

  get addressCardInfoSelector() {
    return 'div.address__cards .card__info';
  }

  get confirmDeleteButton() {
    return $('button[data-an-la="delete address:delete"], button[data-an-la="delete address:yes"]');
  }
}
