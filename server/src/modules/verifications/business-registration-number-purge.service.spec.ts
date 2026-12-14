import { afterEach, describe, expect, it, vi } from 'vitest';

function createDb(rows: { id: string; registrationNumber: string | null }[]) {
  const updates: Record<string, unknown>[] = [];
  const db: any = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updates.push(values);
        return { where: async () => [] };
      },
    }),
    updates,
  };
  return db;
}

async function loadService(ntsApiKey: string) {
  vi.resetModules();
  vi.stubEnv('NTS_API_KEY', ntsApiKey);
  const { BusinessRegistrationNumberPurgeService } =
    await import('./business-registration-number-purge.service.js');
  return BusinessRegistrationNumberPurgeService;
}

describe('BusinessRegistrationNumberPurgeService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('does nothing without an NTS API key', async () => {
    const Service = await loadService('');
    const db = createDb([{ id: 'b1', registrationNumber: '1234567890' }]);
    const nts = { lookupRegistration: vi.fn() };
    const service = new Service(db, nts as any);
    await expect(service.purgeVerified()).resolves.toEqual({
      purged: 0,
      unregistered: 0,
      failed: 0,
    });
    expect(nts.lookupRegistration).not.toHaveBeenCalled();
  });

  it('deletes confirmed numbers, marks unregistered ones and retries failures later', async () => {
    const Service = await loadService('test-key');
    const db = createDb([
      { id: 'b1', registrationNumber: '1111111111' },
      { id: 'b2', registrationNumber: '2222222222' },
      { id: 'b3', registrationNumber: '3333333333' },
    ]);
    const nts = {
      lookupRegistration: vi
        .fn()
        .mockResolvedValueOnce('registered')
        .mockResolvedValueOnce('unregistered')
        .mockRejectedValueOnce(new Error('NTS down')),
    };
    const service = new Service(db, nts as any);

    await expect(service.purgeVerified()).resolves.toEqual({
      purged: 1,
      unregistered: 1,
      failed: 1,
    });
    expect(db.updates).toEqual([
      { registrationNumber: null, ntsResult: 'registered' },
      { ntsResult: 'unregistered' },
    ]);
  });
});
