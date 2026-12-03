import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';

const survey = { interests: ['개발'], purposes: ['수상'], challengeTypes: ['공모전'] };

function dbWith({ updated, existing }: { updated: unknown[]; existing: unknown[] }) {
  const returning = vi.fn().mockResolvedValue(updated);
  const set = vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue({ returning }) });
  // `.limit(1)`을 바로 await하거나 `.for('update')`로 이어 쓰는 두 경우를 모두 받는다.
  const limit = vi.fn(() =>
    Object.assign(Promise.resolve(existing), { for: () => Promise.resolve(existing) }),
  );
  const db: any = {
    update: vi.fn().mockReturnValue({ set }),
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({ limit }),
      }),
    }),
    transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(db)),
  };
  return { db, set };
}

describe('UsersService.saveOnboardingSurvey', () => {
  it('saves the survey for a user who has not completed it yet', async () => {
    const { db, set } = dbWith({ updated: [{ onboardingSurvey: survey }], existing: [] });
    const service = new UsersService(db);

    await expect(service.saveOnboardingSurvey('user-1', survey)).resolves.toEqual(survey);
    expect(set).toHaveBeenCalledWith({ onboardingSurvey: survey, interests: ['개발'] });
  });

  it('does not touch the interests column when the survey has no interests', async () => {
    const { db, set } = dbWith({
      updated: [{ onboardingSurvey: { purposes: ['수상'] } }],
      existing: [],
    });
    const service = new UsersService(db);

    await service.saveOnboardingSurvey('user-1', { purposes: ['수상'] });

    expect(set).toHaveBeenCalledWith(expect.not.objectContaining({ interests: expect.anything() }));
  });

  it('rejects a second submission once the survey is already stored', async () => {
    const { db } = dbWith({ updated: [], existing: [{ id: 'user-1', passwordHash: null }] });
    const service = new UsersService(db);

    await expect(service.saveOnboardingSurvey('user-1', survey)).rejects.toThrow(ConflictException);
  });

  it('returns 404 when the user does not exist', async () => {
    const { db } = dbWith({ updated: [], existing: [] });
    const service = new UsersService(db);

    await expect(service.saveOnboardingSurvey('missing', survey)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('UsersService.saveTermsAgreements', () => {
  it('rejects a submission without every required agreement', async () => {
    const { db, set } = dbWith({ updated: [], existing: [] });
    const service = new UsersService(db);

    await expect(service.saveTermsAgreements('user-1', ['terms', 'marketing'])).rejects.toThrow(
      BadRequestException,
    );
    expect(set).not.toHaveBeenCalled();
  });

  it('records the agreements and returns the user without the password hash', async () => {
    const stored = {
      id: 'user-1',
      passwordHash: 'hash',
      profileImageFileId: null,
      termsAgreements: { terms: 'now', privacy: 'now' },
    };
    const { db, set } = dbWith({ updated: [stored], existing: [] });
    const service = new UsersService(db);

    const result = await service.saveTermsAgreements('user-1', ['terms', 'privacy', 'age14']);

    expect(set).toHaveBeenCalledWith({ termsAgreements: expect.anything() });
    expect(result).toEqual({
      id: 'user-1',
      profileImageFileId: null,
      termsAgreements: { terms: 'now', privacy: 'now' },
      profileImageUrl: null,
    });
  });

  it('returns 404 when the user does not exist', async () => {
    const { db } = dbWith({ updated: [], existing: [] });
    const service = new UsersService(db);

    await expect(
      service.saveTermsAgreements('missing', ['terms', 'privacy', 'age14']),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('UsersService profile image', () => {
  const readyFile = {
    id: 'f0000000-0000-4000-8000-000000000001',
    bucket: 'public',
    uploadStatus: 'ready',
    key: 'uploads/f1.webp',
    contentType: 'image/webp',
    uploaderUserId: 'user-1',
  };
  const updatedUser = { id: 'user-1', passwordHash: 'x', profileImageFileId: readyFile.id };

  function profileDb(file: unknown) {
    const { db, set } = dbWith({ updated: [updatedUser], existing: file ? [file] : [] });
    return { db, set };
  }

  it('saves an own ready public image and returns it without the password hash', async () => {
    const { db, set } = profileDb(readyFile);
    const result = await new UsersService(db).updateProfile('user-1', {
      profileImageFileId: readyFile.id,
    });

    expect(set).toHaveBeenCalledWith({ profileImageFileId: readyFile.id });
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).toHaveProperty('profileImageUrl');
  });

  it.each([
    ['missing', undefined],
    ['someone else’s', { ...readyFile, uploaderUserId: 'user-2' }],
    ['pending', { ...readyFile, uploadStatus: 'pending' }],
    ['private', { ...readyFile, bucket: 'private' }],
    ['non-image', { ...readyFile, contentType: 'application/pdf' }],
  ])('rejects a %s file', async (_label, file) => {
    const { db, set } = profileDb(file);

    await expect(
      new UsersService(db).updateProfile('user-1', { profileImageFileId: readyFile.id }),
    ).rejects.toThrow(BadRequestException);
    expect(set).not.toHaveBeenCalled();
  });

  it('clears the image when null is sent, without any file lookup', async () => {
    const { db, set } = dbWith({
      updated: [{ id: 'user-1', passwordHash: 'x', profileImageFileId: null }],
      existing: [],
    });
    const result = await new UsersService(db).updateProfile('user-1', { profileImageFileId: null });

    expect(set).toHaveBeenCalledWith({ profileImageFileId: null });
    expect(result.profileImageUrl).toBeNull();
    expect(db.select).not.toHaveBeenCalled();
  });
});

describe('UsersService portfolio badge', () => {
  const stored = [
    { label: '블로그', url: 'https://blog.example/a', portfolioBadge: 'approved' },
    { label: '노션', url: 'https://notion.example/b', portfolioBadge: 'pending' },
  ];

  it('does not let the client self-approve: only previously approved URLs stay approved', async () => {
    const { db, set } = dbWith({
      updated: [{ id: 'u1', externalLinks: [] }],
      existing: [{ externalLinks: stored }],
    });
    const service = new UsersService(db);

    await service.updateProfile('u1', {
      externalLinks: [
        { label: '블로그', url: 'https://blog.example/a', portfolioBadge: 'approved' },
        { label: '노션', url: 'https://notion.example/b', portfolioBadge: 'approved' },
        { label: '새 링크', url: 'https://new.example/c', portfolioBadge: 'approved' },
        { label: 'GitHub', url: 'https://github.com/x', portfolioBadge: 'pending' },
      ],
    });

    expect(set).toHaveBeenCalledWith({
      externalLinks: [
        { label: '블로그', url: 'https://blog.example/a', portfolioBadge: 'approved' },
        { label: '노션', url: 'https://notion.example/b', portfolioBadge: 'pending' },
        { label: '새 링크', url: 'https://new.example/c', portfolioBadge: 'pending' },
        { label: 'GitHub', url: 'https://github.com/x' },
      ],
    });
  });

  it('hides pending badges from other users but keeps approved ones', async () => {
    const { db } = dbWith({ updated: [], existing: [{ id: 'u1', externalLinks: stored }] });
    const service = new UsersService(db);

    const profile = await service.findPublicProfileById('u1');

    expect(profile.externalLinks).toEqual([
      { label: '블로그', url: 'https://blog.example/a', portfolioBadge: 'approved' },
      { label: '노션', url: 'https://notion.example/b' },
    ]);
  });
});

describe('UsersService award badges', () => {
  it('keeps award badges the user already owns but drops self-added ones', async () => {
    const { db, set } = dbWith({
      updated: [{ id: 'u1', passwordHash: null, profileImageFileId: null }],
      existing: [{ badges: ['장관상', '자격증'] }],
    });
    const service = new UsersService(db);

    await service.updateProfile('u1', { badges: ['장관상', '대통령상', '자격증', '어학성적'] });

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ badges: ['장관상', '자격증', '어학성적'] }),
    );
  });

  it('lets the user remove an award badge they own', async () => {
    const { db, set } = dbWith({
      updated: [{ id: 'u1', passwordHash: null, profileImageFileId: null }],
      existing: [{ badges: ['대상'] }],
    });
    const service = new UsersService(db);

    await service.updateProfile('u1', { badges: [] });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ badges: [] }));
  });
});
