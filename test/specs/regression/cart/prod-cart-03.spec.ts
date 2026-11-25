import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { CartPage } from '../../../pages/cart.page';
import { CheckoutPage } from '../../../pages/checkout.page';
import { addToCart, getSkuWithService } from '../../../helpers/api.helper';

describe('PROD_CART_03', () => {
  const cartPage = new CartPage();
  const checkoutPage = new CheckoutPage();

  it('add SC+ on cart and go to payment', async function () {
    await runOrSkip.call(this, 'PROD_CART_03', async (site) => {
      const sku = getSkuWithService(site.siteCode, 'scp')!;

      await cartPage.clearCart();
      await addToCart(sku);

      await cartPage.prepareCartPage();
      await cartPage.verifySku(sku);
      await cartPage.scPlus.addService();
      await cartPage.clickContinueToCheckout();

      await checkoutPage.verifyCheckoutPage();
    });
  });
});
