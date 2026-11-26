import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { markFailed } from '../../../helpers/report.helper';
import { PfPage } from '../../../pages/pf.page';
import { ShopPage, type CategoryMismatch } from '../../../pages/shop.page';

/** Verify L0/L1 category navigation: each page title, and PF vs BC/PD product name on the first L1 (or L0 without L1). */
describe('PROD_SHOP_01', () => {
  const shopPage = new ShopPage();
  const pfPage = new PfPage();

  it('L0/L1 categories show their title and PF product name matches BC/PD', async function () {
    await runOrSkip.call(this, 'PROD_SHOP_01', async () => {
      const mismatches: CategoryMismatch[] = [];
      await shopPage.prepareShopPage();

      const L0Categories = await shopPage.getCategories('L0');
      for (const L0category of L0Categories) {
        if (!(await shopPage.selectCategory(mismatches, 'L0', L0category))) {
          continue;
        }
        if (!(await shopPage.verifyCategoryTitle(mismatches, L0category))) {
          await shopPage.backTo(mismatches, 'L0', L0category);
          continue;
        }

        const L1Categories = await shopPage.getCategories('L1');
        // No L1 rows: the L0 page is itself a PF
        if (L1Categories.length === 0) {
          const pfProductName = await pfPage.selectFirstPfCard();
          await pfPage.verifyBcPdShowsProductName(mismatches, pfProductName, L0category);
          await shopPage.backTo(mismatches, 'L0', L0category);
          continue;
        }

        for (const [i, L1category] of L1Categories.entries()) {
          if (!(await shopPage.selectCategory(mismatches, 'L1', L1category))) {
            continue;
          }
          // PF → BC/PD product name only on the first L1
          if ((await shopPage.verifyCategoryTitle(mismatches, L0category, L1category)) && i === 0) {
            const pfProductName = await pfPage.selectFirstPfCard();
            await pfPage.verifyBcPdShowsProductName(mismatches, pfProductName, L0category, L1category);
          }
          await shopPage.backTo(mismatches, 'L1', L0category);
        }
        await shopPage.backTo(mismatches, 'L0', L0category);
      }
      markFailed(mismatches.map((label) => ({ label, pass: false })), 'PROD_SHOP_01');
    });
  });
});
