import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { BcPage } from '../../../pages/bc.page';
import { PdPage } from '../../../pages/pd.page';
import { CartPage } from '../../../pages/cart.page';
import { addToCart } from '../../../helpers/api.helper';
import { switchToWindowByPage } from '../../../helpers/context.helper';

describe('PROD_CART_06', () => {
  const bcPage = new BcPage();
  const pdPage = new PdPage();
  const cartPage = new CartPage();

  it('Click the product name in the Cart to open BC or PD and verify the SKU', async function () {
    await runOrSkip.call(this, 'PROD_CART_06', async (site) => {
      const sku = site.product.imSku;
      await cartPage.clearCart();
      await addToCart(sku);
      await cartPage.prepareCartPage();
      await cartPage.verifySku(sku);
      await cartPage.clickProductName(sku);

      let page;
      try {
        await switchToWindowByPage('bc', 10000);
        page = 'bc';
      } catch {
        await switchToWindowByPage('pd', 10000);
        page = 'pd';
      }

      if (page === 'bc') {
        await bcPage.prepareBcPage();
        await bcPage.verifySku(sku);
      } else if (page === 'pd') {
        await pdPage.preparePdPage();
        await pdPage.verifySku(sku);
      } else {
        throw new Error(`[PROD_CART_06] expected BC or PD after product name click, got page = ${page}`);
      }
    });
  });
});
