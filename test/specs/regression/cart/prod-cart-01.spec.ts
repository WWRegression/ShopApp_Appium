import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { CartPage } from '../../../pages/cart.page';
import { addToCart } from '../../../helpers/api.helper';

describe('PROD_CART_01', () => {
  const cartPage = new CartPage();

  it('Quantity +/-, product removal, cart icon count', async function () {
    await runOrSkip.call(this, 'PROD_CART_01', async (site) => {
      await cartPage.clearCart();
      await addToCart(site.product.imSku);
      await cartPage.prepareCartPage();
      await cartPage.verifySku(site.product.imSku);
      
      // Step1: Add quantity and verify cart icon quantity
      await cartPage.increaseQuantity(site.product.imSku);
      await cartPage.verifyCartIconMatchesCart();

      // Step2: Reduce quantity and verify cart icon quantity
      await cartPage.decreaseQuantity(site.product.imSku);
      await cartPage.verifyCartIconMatchesCart();

      // Step3: Clear cart and verify cart icon quantity
      await cartPage.clearCart();
      await cartPage.verifyCartIconMatchesCart();

      // Step4: Add the product again via API
      await addToCart(site.product.imSku);
      await cartPage.prepareCartPage();
      await cartPage.verifySku(site.product.imSku);

      await cartPage.skipIfNoQuantityInput(async () => {
        // Step5: Type 2 in the quantity input and verify the quantity and cart icon
        await cartPage.inputQuantity(site.product.imSku, 2);
        await cartPage.verifyItemQuantity(site.product.imSku, 2);
        await cartPage.verifyCartIconMatchesCart();

        // Step6: Type 0 in the quantity input and verify the cart is empty
        await cartPage.inputQuantity(site.product.imSku, 0);
        await cartPage.verifyCartIsEmpty();
        await cartPage.verifyCartIconMatchesCart();
      });
    });
  });
});
