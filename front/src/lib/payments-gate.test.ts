import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadGate() {
  vi.resetModules();
  return import('./payments-gate');
}

describe('payments-gate', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('blocks payments unless NEXT_PUBLIC_PAYMENTS_ENABLED is exactly "true"', async () => {
    vi.stubEnv('NEXT_PUBLIC_PAYMENTS_ENABLED', '');
    expect((await loadGate()).PAYMENTS_ENABLED).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_PAYMENTS_ENABLED', 'false');
    expect((await loadGate()).PAYMENTS_ENABLED).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_PAYMENTS_ENABLED', 'true');
    expect((await loadGate()).PAYMENTS_ENABLED).toBe(true);
  });

  describe('isBizPaymentEnabled', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function bizEnabledOn(hostname: string) {
      vi.stubGlobal('location', { hostname });
      return (await loadGate()).isBizPaymentEnabled();
    }

    it('keeps every host blocked while the switch is off', async () => {
      vi.stubEnv('NEXT_PUBLIC_PAYMENTS_ENABLED', '');
      expect(await bizEnabledOn('biz.example.com')).toBe(false);
      expect(await bizEnabledOn('bz.example.com')).toBe(false);
    });

    it('opens every host when the switch is on', async () => {
      vi.stubEnv('NEXT_PUBLIC_PAYMENTS_ENABLED', 'true');
      expect(await bizEnabledOn('biz.example.com')).toBe(true);
      expect(await bizEnabledOn('bz.example.com')).toBe(true);
    });
  });
});
