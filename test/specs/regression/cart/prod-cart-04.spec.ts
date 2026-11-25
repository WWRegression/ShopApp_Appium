import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { CartPage } from '../../../pages/cart.page';
import { addToCart, getSkuWithService } from '../../../helpers/api.helper';

describe('PROD_CART_04', () => {
  const cartPage = new CartPage();

  it('add EUP on cart and go to payment', async function () {
    await runOrSkip.call(this, 'PROD_CART_04', async (site) => {
      const sku = getSkuWithService(site.siteCode, 'eup')!;

      await cartPage.clearCart();
      await addToCart(sku);

      await cartPage.prepareCartPage();
      await cartPage.verifySku(sku);
      await cartPage.eup.addService();
      await cartPage.clickContinueToCheckout();

      await cartPage.eup.verifySamsungFlexPage();
    });
  });
});
