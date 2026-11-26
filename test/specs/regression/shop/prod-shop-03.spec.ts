import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { ShopPage } from '../../../pages/shop.page';

/** Verify that each menu (Student Store ~ Customer Support) links to the corresponding page. */
describe('PROD_SHOP_03', () => {
  const shopPage = new ShopPage();

  it('each menu (Student Store~Customer Support) links to the corresponding page', async function () {
    await runOrSkip.call(this, 'PROD_SHOP_03', async (site) => {
      await shopPage.prepareShopPage();
      await shopPage.verifyShopMenuCount(site);

      for (const menu of shopPage.getShopMenus(site)) {
        await shopPage.prepareShopPage();
        if (!(await shopPage.selectShopMenu(menu))) {
          continue;
        }

        if (menu === 'customerSupport') {
          const items = await shopPage.getCustomerSupportItems();
          // No sub-menu list: the menu opens Support Home directly (CN)
          if (items.length === 0) {
            await shopPage.verifyShopMenuPage('supportHome');
            await shopPage.closeShopMenuPage();
            continue;
          }
          for (const item of items) {
            if (!(await shopPage.selectCustomerSupportItem(item.label))) {
              continue;
            }
            await shopPage.verifyCustomerSupportPage(item);
            await shopPage.closeShopMenuPage();
          }
          continue;
        }

        await shopPage.verifyShopMenuPage(menu);
        if (menu === 'moreSamsungApps') {
          await shopPage.verifyMoreSamsungApps();
        }
        await shopPage.closeShopMenuPage();
      }
    });
  });
});
