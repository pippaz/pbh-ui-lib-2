import { PBH_WEB_UI_LIB_VERSION } from './index';

describe('root entry point', () => {
  it('exports the package version', () => {
    expect(PBH_WEB_UI_LIB_VERSION).toBe('0.0.1');
  });
});
