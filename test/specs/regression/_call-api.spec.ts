import { runOrSkip } from '../../helpers/tc-filter.helper';
import { resolveProduct, getProductTypes, writeResolvedSkuEntry } from '../../helpers/api.helper';

/**
 * Resolves a valid IM/VD/HA sku per site via API and caches it, so every other TC's
 * getSiteData() picks up fresh data. Filename is prefixed with `_` to run first in the suite.
 * 테스트 샘플 커밋 입니다. - 추후에 삭제할 예정입니다.
 */
describe('CALL_API', () => {
  it('resolve a valid sku per product type via API', async function () {
    await runOrSkip.call(this, 'CALL_API', async (site) => {
      for (const type of getProductTypes(site.siteCode)) {
        const product = await resolveProduct(site, type);
        if (!product) {
          console.warn(`[${site.siteCode}][${type}] no valid sku found — keeping static value`);
          continue;
        }
        writeResolvedSkuEntry(site.siteCode, type, product);
        console.log(`[${site.siteCode}][${type}] resolved sku=${product.sku}`);
      }
    });
  });
});
