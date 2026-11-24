import { AddedService } from '../added-service.interface';
import { PdLocator } from '../../locators/pd.locator';
import { parsePriceToNumber } from '../../helpers/data.helper';
import { isExistingInWebView, scrollAndWdioClick } from '../../helpers/element.helper';

export class PdScPlusService implements AddedService {
  private readonly locator = new PdLocator();

  async addService(): Promise<void> {
    // TODO: Implement PD Samsung Care+ add flow
    await this.locator.scPlusAddButton.click();
  }

  /** Selects "No" for Samsung Care+; AT PD keeps Buy blocked until Care+ or No is picked. */
  async selectNoForService(): Promise<void> {
    const no = this.locator.scPlusNoButton;
    if (!(await isExistingInWebView(no))) {
      console.warn('[PD.SCPLUS.selectNoForService] SC+ section not exists');
      return;
    }
    await scrollAndWdioClick(no);
    console.log('[PD.SCPLUS.selectNoForService] No clicked');
  }

  async removeService(): Promise<void> {
    // TODO: Implement PD Samsung Care+ removal
  }

  async verifyServiceApplied(): Promise<void> {
    // TODO: Implement PD Samsung Care+ verification
  }

  async getServicePrice(): Promise<number> {
    // TODO: Implement PD Samsung Care+ price retrieval
    return parsePriceToNumber('0');
  }
}
