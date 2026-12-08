import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { InterestsService } from './interests.service.js';

function updateSpy() {
  const set = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
  const db: any = { update: vi.fn().mockReturnValue({ set }) };
  return { db, set };
}

const EMPTY = {
  categories: [],
  purposes: [],
  challengeTypes: [],
  activity: null,
  occupation: null,
};

describe('InterestsService', () => {
  function selectDb(rows: unknown[]) {
    const limit = vi.fn().mockResolvedValue(rows);
    const where = vi.fn().mockReturnValue({ limit });
    const db: any = {
      select: vi.fn().mockReturnValue({ from: vi.fn().mockReturnValue({ where }) }),
    };
    return db;
  }

  it('getInterests keeps stored categories first and appends onboarding picks without duplicates', async () => {
    const db = selectDb([{ interests: ['디자인'], onboardingSurvey: null }]);
    const service = new InterestsService(db);

    await expect(service.getInterests('user-1')).resolves.toEqual({
      categories: ['디자인'],
      purposes: [],
      challengeTypes: [],
      activity: null,
      occupation: null,
    });
  });

  it('getInterests falls back to the onboarding survey picks when nothing was saved yet', async () => {
    const db = selectDb([{ interests: [], onboardingSurvey: { interests: ['IT/SW', '취업'] } }]);
    const service = new InterestsService(db);

    await expect(service.getInterests('user-1')).resolves.toEqual({
      categories: ['IT/SW', '취업'],
      purposes: [],
      challengeTypes: [],
      activity: null,
      occupation: null,
    });
  });

  it('getInterests merges stored and onboarding categories in order and removes duplicates', async () => {
    const db = selectDb([
      { interests: ['디자인', '마케팅'], onboardingSurvey: { interests: ['IT/SW', '디자인'] } },
    ]);
    const service = new InterestsService(db);

    await expect(service.getInterests('user-1')).resolves.toEqual({
      categories: ['디자인', '마케팅', 'IT/SW'],
      purposes: [],
      challengeTypes: [],
      activity: null,
      occupation: null,
    });
  });

  it('getInterests returns the onboarding activity (age band) and occupation', async () => {
    const db = selectDb([
      { interests: ['IT'], onboardingSurvey: { activity: '고등학생' }, occupation: '청소년' },
    ]);
    await expect(new InterestsService(db).getInterests('user-1')).resolves.toMatchObject({
      activity: '고등학생',
      occupation: '청소년',
    });
  });

  it('getInterests returns an empty list when the survey is missing or has no picks', async () => {
    const service = new InterestsService(selectDb([]));
    await expect(service.getInterests('missing')).resolves.toEqual(EMPTY);

    const noSurvey = new InterestsService(selectDb([{ interests: [], onboardingSurvey: null }]));
    await expect(noSurvey.getInterests('user-1')).resolves.toEqual(EMPTY);

    const emptySurvey = new InterestsService(
      selectDb([{ interests: [], onboardingSurvey: { interests: [] } }]),
    );
    await expect(emptySurvey.getInterests('user-1')).resolves.toEqual(EMPTY);
  });

  it('saveInterests stores categories and echoes them back', async () => {
    const { db, set } = updateSpy();
    const service = new InterestsService(db);

    const result = await service.saveInterests('user-1', { categories: ['개발', '디자인'] });

    expect(set).toHaveBeenCalledWith({ interests: ['개발', '디자인'] });
    expect(result).toEqual({ categories: ['개발', '디자인'] });
  });

  it('getInterests returns the onboarding purposes and challenge types', async () => {
    const db = selectDb([
      {
        interests: [],
        onboardingSurvey: {
          interests: ['IT'],
          purposes: ['상금이 목적이에요', 3],
          challengeTypes: ['공모전'],
        },
      },
    ]);
    await expect(new InterestsService(db).getInterests('user-1')).resolves.toEqual({
      categories: ['IT'],
      purposes: ['상금이 목적이에요'],
      challengeTypes: ['공모전'],
      activity: null,
      occupation: null,
    });
  });

  it('saveInterests patches the onboarding survey only when purposes or challenge types are sent', async () => {
    const { db, set } = updateSpy();
    const service = new InterestsService(db);

    const result = await service.saveInterests('user-1', {
      categories: ['IT'],
      purposes: ['상금이 목적이에요'],
      challengeTypes: ['공모전', '채용'],
    });

    const patch = set.mock.calls[0]?.[0];
    expect(patch.interests).toEqual(['IT']);
    // 설문 jsonb는 SQL로 병합한다(설문 미완료 사용자는 null 유지).
    expect(patch.onboardingSurvey).toBeDefined();
    expect(result).toEqual({
      categories: ['IT'],
      purposes: ['상금이 목적이에요'],
      challengeTypes: ['공모전', '채용'],
    });
  });

  it('saveNotificationSettings flattens { enabled } wrappers to booleans', async () => {
    const { db, set } = updateSpy();
    const service = new InterestsService(db);

    const result = await service.saveNotificationSettings('user-1', {
      teamsMatching: { enabled: true },
      challengeDeadline: { enabled: false },
    });

    expect(set).toHaveBeenCalledWith({
      notificationSettings: { teamsMatching: true, challengeDeadline: false },
    });
    expect(result).toEqual({ teamsMatching: true, challengeDeadline: false });
  });

  it('saveNotificationSettings rejects non-boolean enabled values', async () => {
    const { db, set } = updateSpy();
    const service = new InterestsService(db);

    await expect(
      service.saveNotificationSettings('user-1', { teamsMatching: { enabled: 'yes' } } as any),
    ).rejects.toThrow(BadRequestException);
    expect(set).not.toHaveBeenCalled();
  });

  it('saveNotificationSettings rejects non-object settings', async () => {
    const { db, set } = updateSpy();
    const service = new InterestsService(db);

    await expect(
      service.saveNotificationSettings('user-1', { teamsMatching: 'on' } as any),
    ).rejects.toThrow(BadRequestException);
    expect(set).not.toHaveBeenCalled();
  });
});
