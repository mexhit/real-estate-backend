import { assertProductionConfig } from './assert-production-config';

describe('assertProductionConfig', () => {
  it('allows missing secrets outside production', () => {
    expect(() => assertProductionConfig({})).not.toThrow();
  });

  it('refuses to start in production without the secrets', () => {
    expect(() => assertProductionConfig({ NODE_ENV: 'production' })).toThrow(
      'JWT_SECRET, ADMIN_PASSWORD',
    );
  });

  it('allows production when the secrets are set', () => {
    expect(() =>
      assertProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 's',
        ADMIN_PASSWORD: 'p',
      }),
    ).not.toThrow();
  });
});
