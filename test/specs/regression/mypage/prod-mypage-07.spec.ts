import { runOrSkip } from '../../../helpers/tc-filter.helper';
import { MypagePage } from '../../../pages/mypage.page';

/** Verify every option of the Select Store sheet on My Page (read from the screen) opens its store. */
describe('PROD_MYPAGE_07', () => {
  const mypagePage = new MypagePage();

  it('Estore/EPP option displayed on Account page', async function () {
    await runOrSkip.call(this, 'PROD_MYPAGE_07', async () => {
      await mypagePage.prepareMypage();
      await mypagePage.clickSelectStore();
      // No option (e.g. no account to switch to) is a valid state
      const options = await mypagePage.getStoreOptions();
      for (const option of options) {
        await mypagePage.ensureStoreOptionShown(option.label);
        if (!(await mypagePage.selectStoreOption(option.label))) {
          continue;
        }
        await mypagePage.verifyStoreOptionPage(option);
        await mypagePage.pressBack();
      }
    });
  });
});
