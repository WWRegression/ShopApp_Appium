import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { SearchPage } from '../../../pages/search.page';
import { PfPage } from '../../../pages/pf.page';
import { PdPage } from '../../../pages/pd.page';
import { SplashPage } from '../../../pages/splash.page';
import { CartPage } from '../../../pages/cart.page';

describe('PROD_BUY_05', () => {
  const searchPage = new SearchPage();
  const pfPage = new PfPage();
  const pdPage = new PdPage();
  const splashPage = new SplashPage();
  const cartPage = new CartPage();
  

  it('add Trade-Up on PD and verify Trade-Up in cart', async function () {
    await runOrSkip.call(this, 'PROD_BUY_05', async (site) => {
      // Trade-Up is set on HA products in CO, ES, UK
      const sku = (['CO', 'ES', 'UK'].includes(site.siteCode) ? site.product.haSku : site.product.vdSku) ?? '';
      await cartPage.clearCart();

      await searchPage.searchByKeyword(sku);
      await pfPage.selectPfCard({ mode: 'first' });
 
      await pdPage.preparePdPage();
      await pdPage.verifySku(sku);
      if(['AE', 'AE_AR', 'VN'].includes(site.siteCode)) {
        await pdPage.tradeIn.addService(site.tradeIn);
      }else{
        await pdPage.tradeUp.addService(site.tradeUp?.postalCode ?? '');
      }
      await pdPage.tradeUp.verifyServiceApplied();

      await pdPage.clickAddToCart();
      await splashPage.prepareAddonPage();
      await splashPage.clickSplashContinue();

      await cartPage.prepareCartPage();
      await cartPage.tradeUp.verifyServiceApplied();
      await cartPage.prepareCartPage();
      await cartPage.verifySku(sku);

      // Increase quantity to 2 and verify the Trade-Up error text is shown
      await cartPage.increaseQuantity(sku);
      await cartPage.verifyServiceErrorText('tradeUp');
    });
  });
});
