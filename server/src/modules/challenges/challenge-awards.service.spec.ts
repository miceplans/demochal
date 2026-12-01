import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ChallengeAwardsService } from './challenge-awards.service.js';

const owner = { id: 'owner-1', role: 'business' };

function createDb(options: { ownerRows?: unknown[]; deleted?: unknown[]; awards?: unknown[] }) {
  const limit = vi.fn().mockResolvedValue(options.ownerRows ?? [{ id: 'c1' }]);
  const orderBy = vi.fn().mockResolvedValue(options.awards ?? []);
  const where = vi.fn(() => ({ limit, orderBy }));
  const chain: any = { from: () => chain, innerJoin: () => chain, where };
  const insertValues = vi.fn(() => ({
    returning: vi.fn().mockResolvedValue([{ id: 'a1' }]),
  }));
  const deleteWhere = vi.fn(() => ({
    returning: vi.fn().mockResolvedValue(options.deleted ?? [{ id: 'a1' }]),
  }));
  return {
    insertValues,
    db: {
      select: vi.fn(() => chain),
      insert: vi.fn(() => ({ values: insertValues })),
      delete: vi.fn(() => ({ where: deleteWhere })),
    } as any,
  };
}

describe('ChallengeAwardsService', () => {
  it('trims and stores an award for the owning business', async () => {
    const { db, insertValues } = createDb({});
    const service = new ChallengeAwardsService(db);

    await service.create(
      'c1',
      { rank: ' 대상 ', winnerName: ' 팀 세모 ', description: ' ' },
      owner,
    );

    expect(insertValues).toHaveBeenCalledWith({
      challengeId: 'c1',
      rank: '대상',
      winnerName: '팀 세모',
      description: null,
    });
  });

  it('hides challenges the user does not own behind 404', async () => {
    const { db } = createDb({ ownerRows: [] });
    const service = new ChallengeAwardsService(db);

    await expect(service.create('c1', { rank: '대상', winnerName: 'A' }, owner)).rejects.toThrow(
      NotFoundException,
    );
    expect(db.insert).not.toHaveBeenCalled();
    await expect(service.remove('c1', 'a1', owner)).rejects.toThrow(NotFoundException);
    expect(db.delete).not.toHaveBeenCalled();
  });

  it('returns 404 when deleting an award that is not on the challenge', async () => {
    const { db } = createDb({ deleted: [] });
    await expect(new ChallengeAwardsService(db).remove('c1', 'a-x', owner)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('lists awards of public challenges only', async () => {
    const awards = [{ id: 'a1', rank: '대상', winnerName: 'A' }];
    const visible = createDb({ awards });
    await expect(new ChallengeAwardsService(visible.db).listPublic('c1')).resolves.toEqual(awards);

    const hidden = createDb({ ownerRows: [] });
    await expect(new ChallengeAwardsService(hidden.db).listPublic('c1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
