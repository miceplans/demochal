import { describe, expect, it, vi } from 'vitest';
import { ads } from '../../db/schema.js';
import { adToday } from './ad-period.js';
import { AdsService } from './ads.service.js';

vi.mock('../files/public-file-url.js', () => ({
  buildPublicFileUrl: vi.fn((file: { id: string }) =>
    file.id === 'file-visible' ? 'https://cdn.example.com/ads/visible.png' : null,
  ),
  buildCardImageUrl: vi.fn((file: { cardKey?: string | null }) =>
    file.cardKey ? `https://cdn.example.com/${file.cardKey}` : null,
  ),
}));

function createDbStub(
  existingAd?: Record<string, unknown>,
  activationOrder?: Record<string, unknown>,
) {
  const limit = vi.fn().mockResolvedValue(existingAd ? [existingAd] : []);
  const forUpdate = vi.fn().mockResolvedValue(activationOrder ? [activationOrder] : []);
  const set = vi.fn();
  const returning = vi.fn();
  const db: any = {
    select: vi
      .fn()
      .mockImplementationOnce(() => ({
        from: vi.fn(() => ({ where: vi.fn(() => ({ limit })) })),
      }))
      .mockImplementation(() => ({
        from: vi.fn(() => ({ where: vi.fn(() => ({ for: forUpdate })) })),
      })),
    update: vi.fn(() => ({
      set: vi.fn((value: unknown) => {
        set(value);
        return { where: vi.fn(() => ({ returning })) };
      }),
    })),
    transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(db)),
  };
  return { db, limit, forUpdate, set, returning };
}

function createBusinessesStub(business?: { id: string }) {
  return { findByOwner: vi.fn().mockResolvedValue(business) };
}

function createReportDbStub(rows: Record<string, unknown>[]) {
  const db: any = {
    select: vi
      .fn()
      .mockImplementationOnce(() => ({
        from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([AD]) })) })),
      }))
      .mockImplementationOnce(() => ({
        from: vi.fn(() => ({ where: vi.fn(() => Promise.resolve(rows)) })),
      })),
  };
  return db;
}

const OWNER = { id: 'user-1', email: 'biz@x.com', name: 'Biz', role: 'business' };
const ADMIN = { id: 'admin-1', email: 'a@x.com', name: 'Admin', role: 'admin' };
const AD = { id: 'ad-1', businessId: 'biz-1', status: 'active', title: '히어로 광고' };

// drizzle 조건이 실제 컬럼을 참조하는지 확인한다 (challenges.spec과 동일한 방식).
function referencesColumn(node: any, column: unknown, seen = new Set<unknown>()): boolean {
  if (node === column) return true;
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  seen.add(node);
  if (Array.isArray(node)) return node.some((chunk) => referencesColumn(chunk, column, seen));
  return Array.isArray(node.queryChunks) && referencesColumn(node.queryChunks, column, seen);
}

// drizzle 조건에 바인딩된 문자열/날짜 값을 모은다 (연산자와 Param 값 확인용).
function collectSqlValues(node: any, values: unknown[] = []): unknown[] {
  if (typeof node === 'string' || node instanceof Date) values.push(node);
  if (node?.constructor?.name === 'Param') values.push(node.value);
  if (Array.isArray(node?.value))
    node.value.forEach((chunk: any) => collectSqlValues(chunk, values));
  if (Array.isArray(node)) node.forEach((chunk) => collectSqlValues(chunk, values));
  if (Array.isArray(node?.queryChunks))
    node.queryChunks.forEach((chunk: any) => collectSqlValues(chunk, values));
  return values;
}

// 조건 트리에서 column을 참조하는 최소 서브트리들을 찾는다 (보통 이항 비교 조건 노드 하나).
function subtreesReferencing(node: any, column: unknown, seen = new Set<unknown>()): any[] {
  if (!node || typeof node !== 'object' || seen.has(node)) return [];
  seen.add(node);
  if (Array.isArray(node)) return node.flatMap((chunk) => subtreesReferencing(chunk, column, seen));
  if (!Array.isArray(node.queryChunks)) return [];
  const inner = node.queryChunks.flatMap((chunk: any) => subtreesReferencing(chunk, column, seen));
  if (inner.length > 0) return inner;
  // 자식 서브트리에 없는데 자신의 청크가 column을 직접 품고 있으면 이 노드가 최소 서브트리다.
  return node.queryChunks.includes(column) ? [node] : [];
}

// column 서브트리 안에서 연산자와 바인딩 값이 짝지어 있는지 확인한다. 열·연산자·값이
// 서로 뒤바뀐 구현(예: gte(startDate, todayStart))도 걸러낼 수 있어야 하므로
// 단순 참조 여부가 아니라 한 서브트리 안의 조합을 본다.
function hasPairedPredicate(
  condition: unknown,
  column: unknown,
  operator: string,
  matchesValue: (value: unknown) => boolean,
): boolean {
  return subtreesReferencing(condition, column).some((subtree) => {
    const parts = collectSqlValues(subtree);
    return (
      parts.some((part) => typeof part === 'string' && part.includes(operator)) &&
      parts.some(matchesValue)
    );
  });
}

describe('AdsService.updateStatus', () => {
  it('rejects a non-owning business with 403', async () => {
    const { db, set, returning } = createDbStub(AD);
    returning.mockResolvedValue([AD]);
    const businesses = createBusinessesStub({ id: 'biz-other' });
    const service = new AdsService(db, businesses as any);

    await expect(service.updateStatus('ad-1', { status: 'paused' }, OWNER)).rejects.toThrow(
      '해당 기업만',
    );

    expect(set).not.toHaveBeenCalled();
  });

  it('rejects a business user with no business with 403', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, createBusinessesStub(undefined) as any);

    await expect(service.updateStatus('ad-1', { status: 'paused' }, OWNER)).rejects.toThrow(
      '해당 기업만',
    );
  });

  it('rejects activating an unpaid preparing ad with 400', async () => {
    const { db, set, returning } = createDbStub({ ...AD, status: 'preparing' });
    returning.mockResolvedValue([{ ...AD, status: 'active' }]);
    const businesses = createBusinessesStub({ id: 'biz-1' });
    const service = new AdsService(db, businesses as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).rejects.toThrow(
      '결제 전 광고는 직접 활성화할 수 없습니다',
    );

    expect(set).not.toHaveBeenCalled();
  });

  it('rejects reactivating an ad whose order was canceled', async () => {
    const { db, forUpdate, set } = createDbStub(
      { ...AD, status: 'paused', endDate: new Date(Date.now() + 5 * 86_400_000) },
      { id: 'order-1', adId: 'ad-1', status: 'canceled' },
    );
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).rejects.toThrow(
      '결제가 완료된 광고만 활성화할 수 있습니다',
    );

    expect(forUpdate).toHaveBeenCalledWith('update');
    expect(set).not.toHaveBeenCalled();
  });

  it('reactivates an ad only while its order remains paid', async () => {
    const { db, forUpdate, returning } = createDbStub(
      { ...AD, status: 'paused' },
      { id: 'order-1', adId: 'ad-1', status: 'paid' },
    );
    returning.mockResolvedValue([{ ...AD, status: 'active' }]);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).resolves.toEqual({
      ...AD,
      status: 'active',
    });

    expect(forUpdate).toHaveBeenCalledWith('update');
  });

  it('주문이 없는 관리자 등록 광고(paidAmount 0)는 결제 확인 없이 재개한다', async () => {
    const { db, returning } = createDbStub({ ...AD, status: 'paused', paidAmount: 0 });
    returning.mockResolvedValue([{ ...AD, status: 'active' }]);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).resolves.toMatchObject({
      status: 'active',
    });
  });

  it('rejects pausing an ad that is not active with 400', async () => {
    const { db, set, returning } = createDbStub({ ...AD, status: 'ended' });
    returning.mockResolvedValue([{ ...AD, status: 'paused' }]);
    const businesses = createBusinessesStub({ id: 'biz-1' });
    const service = new AdsService(db, businesses as any);

    await expect(service.updateStatus('ad-1', { status: 'paused' }, OWNER)).rejects.toThrow(
      '진행 중인 광고만 일시정지할 수 있습니다',
    );

    expect(set).not.toHaveBeenCalled();
  });

  it('lets the owning business pause an active ad', async () => {
    const { db, set, returning } = createDbStub(AD);
    returning.mockResolvedValue([{ ...AD, status: 'paused' }]);
    const businesses = createBusinessesStub({ id: 'biz-1' });
    const service = new AdsService(db, businesses as any);

    const updated = await service.updateStatus('ad-1', { status: 'paused' }, OWNER);

    expect(set).toHaveBeenCalledWith({ status: 'paused', pausedBy: 'owner' });
    expect(updated).toEqual({ ...AD, status: 'paused' });
  });

  it('forbids the business from resuming an ad paused by an admin', async () => {
    const { db, set } = createDbStub({ ...AD, status: 'paused', pausedBy: 'admin' });
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).rejects.toThrow(
      '관리자가 중단한 광고',
    );
    expect(set).not.toHaveBeenCalled();
  });

  it('rejects resuming an ad whose contract period already ended', async () => {
    const { db, set } = createDbStub({
      ...AD,
      status: 'paused',
      pausedBy: 'owner',
      endDate: new Date(Date.now() - 3 * 86_400_000),
    });
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('ad-1', { status: 'active' }, OWNER)).rejects.toThrow(
      '계약 기간이 끝난',
    );
    expect(set).not.toHaveBeenCalled();
  });

  it('no longer lets an admin bypass ownership on PATCH (admin pause has its own endpoint)', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, createBusinessesStub(undefined) as any);

    await expect(service.updateStatus('ad-1', { status: 'ended' }, ADMIN)).rejects.toThrow(
      '해당 기업만 광고를 변경할 수 있습니다.',
    );
  });

  it('throws 404 for unknown ads', async () => {
    const { db } = createDbStub(undefined);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateStatus('missing', { status: 'paused' }, OWNER)).rejects.toThrow(
      '광고를 찾을 수 없습니다',
    );
  });
});

describe('AdsService.updateContent', () => {
  const DTO = { imageFileId: 'file-visible', title: ' 봄 이벤트 ', landingUrl: 'https://x.com' };
  const FILE = {
    id: 'file-visible',
    uploaderUserId: 'user-1',
    bucket: 'public',
    uploadStatus: 'ready',
  };
  const futureAd = (overrides: Record<string, unknown> = {}) => ({
    ...AD,
    status: 'active',
    endDate: new Date(Date.now() + 5 * 86_400_000),
    ...overrides,
  });

  // select 호출 순서: 광고 → 파일 → (트랜잭션) 주문 잠금 조회 → 광고 재조회 (→ 결과 이미지 URL 조회).
  // lockedAd로 잠금 후 재조회되는 광고 상태를 따로 지정해 환불·취소 경합을 재현한다.
  function stub(
    ad: Record<string, unknown> | undefined,
    order?: unknown,
    file?: unknown,
    lockedAd: Record<string, unknown> | undefined = ad,
  ) {
    const rows = [
      ad ? [ad] : [],
      file ? [file] : [],
      order ? [order] : [],
      lockedAd ? [lockedAd] : [],
    ];
    const select = vi.fn(() => {
      const result = rows.shift() ?? [];
      const where = vi.fn(() =>
        Object.assign(Promise.resolve(result), {
          limit: vi.fn().mockResolvedValue(result),
          for: vi.fn().mockResolvedValue(result),
        }),
      );
      return { from: vi.fn(() => ({ where })) };
    });
    const set = vi.fn();
    const returning = vi
      .fn()
      .mockResolvedValue([futureAd({ title: '봄 이벤트', imageFileId: 'file-visible' })]);
    const db: any = {
      select,
      update: vi.fn(() => ({
        set: vi.fn((value: unknown) => {
          set(value);
          return { where: vi.fn(() => ({ returning })) };
        }),
      })),
      transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(db)),
    };
    return { db, set };
  }

  it('결제가 완료된 광고에 이미지·광고명을 등록한다', async () => {
    const { db, set } = stub(futureAd(), { id: 'order-1', status: 'paid' }, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await service.updateContent('ad-1', DTO, OWNER);

    expect(set).toHaveBeenCalledWith({
      title: '봄 이벤트',
      imageFileId: 'file-visible',
      landingUrl: 'https://x.com',
    });
  });

  it('결제 전(preparing, paid 주문 없음) 광고는 내용 등록을 거부한다', async () => {
    const { db, set } = stub(futureAd({ status: 'preparing' }), undefined, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('결제가 완료된 광고만');
    expect(set).not.toHaveBeenCalled();
  });

  it('주문이 paid가 아니면 광고 status가 active여도 거부한다', async () => {
    const { db, set } = stub(futureAd(), undefined, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('결제가 완료된 광고만');
    expect(set).not.toHaveBeenCalled();
  });

  it('주문이 없는 관리자 등록 광고(paidAmount 0)는 내용 등록을 허용한다', async () => {
    const { db, set } = stub(futureAd({ paidAmount: 0 }), undefined, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await service.updateContent('ad-1', DTO, OWNER);
    expect(set).toHaveBeenCalled();
  });

  it('등록된 이미지를 그대로 두면 업로더가 달라도 광고명·링크를 바꿀 수 있다', async () => {
    const rows = [
      [futureAd({ imageFileId: 'file-visible' })],
      [{ id: 'order-1', status: 'paid' }],
      [futureAd({ imageFileId: 'file-visible' })],
    ];
    const { db, set } = stub(undefined);
    db.select = vi.fn(() => {
      const result = rows.shift() ?? [];
      const where = vi.fn(() =>
        Object.assign(Promise.resolve(result), {
          limit: vi.fn().mockResolvedValue(result),
          for: vi.fn().mockResolvedValue(result),
        }),
      );
      return { from: vi.fn(() => ({ where })) };
    });
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await service.updateContent('ad-1', DTO, OWNER);

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ title: '봄 이벤트' }));
  });

  it('다른 기업의 광고는 403', async () => {
    const { db } = stub(futureAd(), { id: 'order-1', status: 'paid' }, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-2' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('해당 기업만');
  });

  it('남이 올렸거나 업로드가 끝나지 않은 이미지는 거부한다', async () => {
    for (const file of [
      { ...FILE, uploaderUserId: 'someone-else' },
      { ...FILE, uploadStatus: 'pending' },
      { ...FILE, bucket: 'private' },
    ]) {
      const { db, set } = stub(futureAd(), { id: 'order-1', status: 'paid' }, file);
      const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);
      await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('업로드가 완료된');
      expect(set).not.toHaveBeenCalled();
    }
  });

  it('계약 기간이 끝난 광고는 거부한다', async () => {
    const { db } = stub(
      futureAd({ endDate: new Date('2020-01-01') }),
      { id: 'order-1', status: 'paid' },
      FILE,
    );
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('끝난 광고');
  });

  it('잠금 후 광고가 환불·취소로 ended가 됐다면 내용을 기록하지 않는다', async () => {
    const { db, set } = stub(
      futureAd(),
      { id: 'order-1', status: 'paid' },
      FILE,
      futureAd({ status: 'ended' }),
    );
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('끝난 광고');
    expect(set).not.toHaveBeenCalled();
  });

  it('잠금 후 주문이 canceled로 바뀌었다면 내용을 기록하지 않는다', async () => {
    const { db, set } = stub(futureAd(), { id: 'order-1', status: 'canceled' }, FILE);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.updateContent('ad-1', DTO, OWNER)).rejects.toThrow('결제가 완료된 광고만');
    expect(set).not.toHaveBeenCalled();
  });
});

describe('AdsService.create', () => {
  it('keeps an unknown string product ID on the existing 404 path', async () => {
    const limit = vi.fn().mockResolvedValue([]);
    const db: any = {
      transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(db)),
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            for: vi.fn(() => ({ limit })),
          })),
        })),
      })),
    };
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(
      service.create(
        {
          productId: 'unknown-product',
          startDate: '2026-10-26',
          period: 'day',
          expectedPrice: 100_000,
        },
        'biz-1',
        'user-1',
      ),
    ).rejects.toThrow('광고 상품을 찾을 수 없습니다.');

    expect(limit).toHaveBeenCalledWith(1);
  });

  it('다른 업체가 같은 위치에 광고 중인 기간이면 주문을 만들지 않고 거부한다', async () => {
    const product = {
      id: 'hero',
      name: '홈 히어로 배너',
      placement: 'hero',
      dailyPrice: 100_000,
      weeklyPrice: 600_000,
      monthlyPrice: 2_000_000,
    };
    const day = adToday();
    const overlapWhere = vi.fn((_condition: unknown) =>
      Promise.resolve([{ businessId: 'biz-other', startDate: day, endDate: day }]),
    );
    const db: any = {
      transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(db)),
      select: vi
        .fn()
        .mockImplementationOnce(() => ({
          from: vi.fn(() => ({
            where: vi.fn(() => ({
              for: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([product]) })),
            })),
          })),
        }))
        .mockImplementationOnce(() => ({ from: vi.fn(() => ({ where: overlapWhere })) })),
      insert: vi.fn(),
    };
    const service = new AdsService(db, createBusinessesStub() as any);
    const today = day.toISOString().slice(0, 10);

    await expect(
      service.create(
        { productId: 'hero', startDate: today, period: 'day', expectedPrice: 100_000 },
        'biz-1',
        'user-1',
      ),
    ).rejects.toThrow('이미 예약된 기간과 겹칩니다');

    expect(referencesColumn(overlapWhere.mock.calls[0]![0], ads.businessId)).toBe(false);
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('AdsService.createByAdmin', () => {
  const tomorrow = () => {
    const date = adToday();
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  };
  const PRODUCT = {
    id: 'hero',
    name: '홈 히어로 배너',
    placement: 'hero',
    dailyPrice: 100_000,
    weeklyPrice: 600_000,
    monthlyPrice: 2_000_000,
  };
  const FILE = { id: 'file-1', uploaderUserId: 'admin-1', bucket: 'public', uploadStatus: 'ready' };
  const DTO = () => ({
    businessId: '00000000-0000-4000-8000-000000000001',
    productId: 'hero',
    title: ' 운영 광고 ',
    imageFileId: '00000000-0000-4000-8000-000000000002',
    startDate: tomorrow(),
    endDate: tomorrow(),
  });

  // select 순서: 상품(잠금) → 기관 → 파일 → 겹치는 예약 → (결과) 이미지 파일.
  function stub(rows: unknown[][]) {
    const queue = [...rows];
    const select = vi.fn(() => {
      const result = queue.shift() ?? [];
      const chain: any = Object.assign(Promise.resolve(result), {
        limit: vi.fn().mockResolvedValue(result),
        for: vi.fn(() => chain),
      });
      return { from: vi.fn(() => ({ where: vi.fn(() => chain) })) };
    });
    const values = vi.fn();
    const db: any = {
      select,
      insert: vi.fn((table: unknown) => ({
        values: vi.fn((value: Record<string, unknown>) => {
          values(table, value);
          return { returning: vi.fn().mockResolvedValue([{ id: 'ad-new', ...value }]) };
        }),
      })),
      transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(db)),
    };
    return { db, values };
  }

  it('결제·주문 없이 active 광고를 paidAmount 0으로 만든다', async () => {
    const { db, values } = stub([[PRODUCT], [{ id: 'biz-1' }], [FILE], [], []]);
    const service = new AdsService(db, createBusinessesStub() as any);

    const result = await service.createByAdmin(DTO(), 'admin-1');

    expect(values).toHaveBeenCalledTimes(1);
    expect(values.mock.calls[0]![0]).toBe(ads);
    expect(values.mock.calls[0]![1]).toMatchObject({
      status: 'active',
      paidAmount: 0,
      title: '운영 광고',
    });
    expect(result).toMatchObject({ id: 'ad-new', status: 'active' });
  });

  it('없는 기관이면 404, 광고를 만들지 않는다', async () => {
    const { db, values } = stub([[PRODUCT], [], [FILE]]);
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(service.createByAdmin(DTO(), 'admin-1')).rejects.toThrow(
      '기관을 찾을 수 없습니다',
    );
    expect(values).not.toHaveBeenCalled();
  });

  it('관리자가 올린 업로드 완료 공개 이미지가 아니면 거부한다', async () => {
    const { db, values } = stub([[PRODUCT], [{ id: 'biz-1' }], [{ ...FILE, uploaderUserId: 'x' }]]);
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(service.createByAdmin(DTO(), 'admin-1')).rejects.toThrow('업로드가 완료된');
    expect(values).not.toHaveBeenCalled();
  });

  it('같은 기관·상품의 기존 광고 기간과 겹치면 거부한다', async () => {
    const day = new Date(tomorrow());
    const { db, values } = stub([
      [PRODUCT],
      [{ id: 'biz-1' }],
      [FILE],
      [{ startDate: day, endDate: day }],
    ]);
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(service.createByAdmin(DTO(), 'admin-1')).rejects.toThrow('겹칩니다');
    expect(values).not.toHaveBeenCalled();
  });
});

describe('AdsService — AI 추천 맨 앞 공모전(recommend)', () => {
  const DAY_MS = 86_400_000;
  const dateKey = (offset: number) =>
    new Date(adToday().getTime() + offset * DAY_MS).toISOString().slice(0, 10);
  const PRODUCT = {
    id: 'recommend',
    name: 'AI 추천 맨 앞 공모전',
    placement: 'recommend',
    dailyPrice: 50_000,
    weeklyPrice: 300_000,
    monthlyPrice: 1_000_000,
  };
  const CHALLENGE = {
    id: 'challenge-1',
    title: '공공데이터 공모전',
    businessId: 'biz-1',
    status: 'published',
    visibility: 'public',
    endDate: new Date(adToday().getTime() + 5 * DAY_MS),
  };

  // select 순서(create): 상품(잠금) → 겹치는 예약 → 공모전. (createByAdmin): 상품 → 공모전 → 겹치는 예약.
  function stub(rows: unknown[][]) {
    const queue = [...rows];
    const wheres: unknown[] = [];
    const values = vi.fn();
    const db: any = {
      select: vi.fn(() => {
        const result = queue.shift() ?? [];
        const chain: any = Object.assign(Promise.resolve(result), {
          limit: vi.fn().mockResolvedValue(result),
          for: vi.fn(() => chain),
        });
        return {
          from: vi.fn(() => ({
            where: vi.fn((condition: unknown) => {
              wheres.push(condition);
              return chain;
            }),
          })),
        };
      }),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn((value: Record<string, unknown>) => {
          values(table, value);
          return { returning: vi.fn().mockResolvedValue([{ id: 'new-id', ...value }]) };
        }),
      })),
      transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(db)),
    };
    return { db, values, wheres };
  }
  const service = (db: unknown) => new AdsService(db as any, createBusinessesStub() as any);
  const bizDto = (extra: Record<string, unknown> = {}) => ({
    productId: 'recommend',
    challengeId: 'challenge-1',
    startDate: dateKey(1),
    period: 'day' as const,
    expectedPrice: 50_000,
    ...extra,
  });

  it('내 공모전을 연결해 결제 대기 광고와 주문을 만든다', async () => {
    const { db, values } = stub([[PRODUCT], [], [CHALLENGE]]);

    await service(db).create(bizDto(), 'biz-1', 'user-1');

    expect(values.mock.calls[0]![1]).toMatchObject({
      challengeId: 'challenge-1',
      imageFileId: null,
      title: '공공데이터 공모전',
      status: 'preparing',
      paidAmount: 50_000,
      startDate: new Date(dateKey(1)),
      endDate: new Date(dateKey(1)),
    });
    expect(values).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['week', 300_000, 7],
    ['month', 1_000_000, 30],
  ] as const)('%s 상품은 기간 정액과 종료일(포함)로 주문을 만든다', async (period, price, days) => {
    const open = { ...CHALLENGE, endDate: new Date(adToday().getTime() + 60 * DAY_MS) };
    const { db, values } = stub([[PRODUCT], [], [open]]);

    await service(db).create(bizDto({ period, expectedPrice: price }), 'biz-1', 'user-1');

    expect(values.mock.calls[0]![1]).toMatchObject({
      paidAmount: price,
      endDate: new Date(dateKey(days)),
    });
    expect(values.mock.calls[1]![1]).toMatchObject({ amount: price });
  });

  it('SNS 홍보 옵션을 고르면 30만 원을 더해 주문을 만들고 구매 여부를 남긴다', async () => {
    const { db, values } = stub([[PRODUCT], [], [CHALLENGE]]);

    await service(db).create(
      bizDto({ snsPromotion: true, expectedPrice: 350_000 }),
      'biz-1',
      'user-1',
    );

    expect(values.mock.calls[0]![1]).toMatchObject({ paidAmount: 350_000, snsPromotion: true });
    expect(values.mock.calls[1]![1]).toMatchObject({ amount: 350_000 });
  });

  it.each([
    [{ blogPromotion: true }, 150_000],
    [{ snsPromotion: true, blogPromotion: true }, 450_000],
  ])('블로그 홍보 옵션은 10만 원을 더하고 SNS 홍보와 함께 고를 수 있다', async (options, total) => {
    const { db, values } = stub([[PRODUCT], [], [CHALLENGE]]);

    await service(db).create(bizDto({ ...options, expectedPrice: total }), 'biz-1', 'user-1');

    expect(values.mock.calls[0]![1]).toMatchObject({ paidAmount: total, ...options });
    expect(values.mock.calls[1]![1]).toMatchObject({ amount: total });
  });

  it('SNS 홍보 옵션 가격이 빠진 금액으로는 신청할 수 없다', async () => {
    const { db, values } = stub([[PRODUCT]]);

    await expect(
      service(db).create(bizDto({ snsPromotion: true }), 'biz-1', 'user-1'),
    ).rejects.toMatchObject({ status: 409 });
    expect(values).not.toHaveBeenCalled();
  });

  it('확인한 가격이 선택 기간의 현재 가격과 다르면 409로 거부한다', async () => {
    const { db, values } = stub([[PRODUCT]]);

    await expect(
      service(db).create(bizDto({ period: 'week', expectedPrice: 50_000 }), 'biz-1', 'user-1'),
    ).rejects.toMatchObject({ status: 409 });
    expect(values).not.toHaveBeenCalled();
  });

  it('가격이 없는 기간은 0원 주문을 만들지 않고 거부한다', async () => {
    const { db, values } = stub([[{ ...PRODUCT, monthlyPrice: 0 }]]);

    await expect(
      service(db).create(bizDto({ period: 'month', expectedPrice: 0 }), 'biz-1', 'user-1'),
    ).rejects.toThrow('판매하지 않는');
    expect(values).not.toHaveBeenCalled();
  });

  it('전체 챌린지 자리는 하나라 관리자 등록도 다른 공모전 광고와 겹치면 거부한다', async () => {
    const day = new Date(dateKey(1));
    const { db, values, wheres } = stub([
      [{ ...PRODUCT, id: 'explore', placement: 'explore' }],
      [CHALLENGE],
      [{ challengeId: 'challenge-2', startDate: day, endDate: day }],
    ]);

    await expect(
      service(db).createByAdmin(
        {
          productId: 'explore',
          challengeId: 'challenge-1',
          title: '목록 광고',
          startDate: dateKey(1),
          endDate: dateKey(1),
        },
        'admin-1',
      ),
    ).rejects.toThrow('이미 예약된 기간과 겹칩니다');
    expect(referencesColumn(wheres[2], ads.challengeId)).toBe(false);
    expect(values).not.toHaveBeenCalled();
  });

  it.each([
    ['공모전 미선택', bizDto({ challengeId: undefined }), CHALLENGE, '공모전을 선택해'],
    ['다른 기관 공모전', bizDto(), { ...CHALLENGE, businessId: 'biz-2' }, '우리 기관이 등록한'],
    ['비공개 공모전', bizDto(), { ...CHALLENGE, visibility: 'private' }, '접수 중인 공개'],
    ['게시 전 공모전', bizDto(), { ...CHALLENGE, status: 'draft' }, '접수 중인 공개'],
    ['접수 마감 공모전', bizDto(), { ...CHALLENGE, endDate: new Date(0) }, '접수 중인 공개'],
    [
      '접수 마감 뒤까지 광고',
      bizDto({ period: 'week', expectedPrice: 300_000 }),
      CHALLENGE,
      '접수 마감일을',
    ],
  ])('%s이면 주문을 만들지 않고 거부한다', async (_name, dto, challenge, message) => {
    const { db, values } = stub([[PRODUCT], [], [challenge]]);

    await expect(service(db).create(dto, 'biz-1', 'user-1')).rejects.toThrow(message);
    expect(values).not.toHaveBeenCalled();
  });

  it('이미지 배너 상품에는 공모전을 지정할 수 없다', async () => {
    const { db, values } = stub([[{ ...PRODUCT, id: 'hero', placement: 'hero' }], []]);

    await expect(service(db).create(bizDto(), 'biz-1', 'user-1')).rejects.toThrow(
      '공모전을 지정할 수 없습니다',
    );
    expect(values).not.toHaveBeenCalled();
  });

  it('관리자는 기관·이미지 없이 공모전만 골라 그 공모전의 기관 광고로 등록한다', async () => {
    const { db, values, wheres } = stub([[PRODUCT], [CHALLENGE], []]);

    await service(db).createByAdmin(
      {
        productId: 'recommend',
        challengeId: 'challenge-1',
        title: '추천 광고',
        startDate: dateKey(0),
        endDate: dateKey(1),
      },
      'admin-1',
    );

    expect(values.mock.calls[0]![1]).toMatchObject({
      businessId: 'biz-1',
      challengeId: 'challenge-1',
      imageFileId: null,
      status: 'active',
      paidAmount: 0,
    });
    // 같은 기관의 다른 공모전은 함께 노출할 수 있게 공모전 단위로만 겹침을 막는다.
    expect(referencesColumn(wheres[2], ads.challengeId)).toBe(true);
    expect(referencesColumn(wheres[2], ads.businessId)).toBe(false);
  });

  it('게재 중인 광고에서 공모전이 없거나 중복된 행은 뺀다', async () => {
    const orderBy = vi.fn().mockResolvedValue([
      { adId: 'ad-1', challengeId: 'c1' },
      { adId: 'ad-2', challengeId: null },
      { adId: 'ad-3', challengeId: 'c1' },
      { adId: 'ad-4', challengeId: 'c2' },
    ]);
    const where = vi.fn((_condition: unknown) => ({ orderBy }));
    const db = {
      select: vi.fn(() => ({ from: vi.fn(() => ({ innerJoin: vi.fn(() => ({ where })) })) })),
    };

    expect(await service(db).listActiveContestAds('recommend')).toEqual([
      { adId: 'ad-1', challengeId: 'c1' },
      { adId: 'ad-4', challengeId: 'c2' },
    ]);
    const condition = where.mock.calls[0]![0];
    expect(hasPairedPredicate(condition, ads.status, '=', (v) => v === 'active')).toBe(true);
    expect(referencesColumn(condition, ads.startDate)).toBe(true);
    expect(referencesColumn(condition, ads.endDate)).toBe(true);
  });
});

describe('AdsService.listProducts', () => {
  const PRODUCT = {
    id: 'hero',
    name: '홈 히어로 배너',
    placement: 'hero',
    dailyPrice: 100_000,
    weeklyPrice: 600_000,
    monthlyPrice: 2_000_000,
  };

  it('모든 업체의 예약 기간을 업체 식별 정보 없이 내려준다', async () => {
    const reservedAd = {
      businessId: 'biz-other',
      title: '다른 업체 광고',
      productId: 'hero',
      startDate: new Date('2026-10-26T00:00:00Z'),
      endDate: new Date('2026-10-30T00:00:00Z'),
    };
    const where = vi.fn((_condition: unknown) => Promise.resolve([reservedAd]));
    const db: any = {
      select: vi
        .fn()
        .mockImplementationOnce(() => ({ from: vi.fn(() => Promise.resolve([PRODUCT])) }))
        .mockImplementationOnce(() => ({ from: vi.fn(() => ({ where })) })),
    };
    const service = new AdsService(db, createBusinessesStub() as any);

    const products = await service.listProducts();

    expect(referencesColumn(where.mock.calls[0]![0], ads.businessId)).toBe(false);
    expect(products[0]?.reservedPeriods).toEqual([
      { startDate: reservedAd.startDate.toISOString(), endDate: reservedAd.endDate.toISOString() },
    ]);
  });
});

describe('AdsService.listMine', () => {
  const DAY_MS = 86_400_000;

  function createListMineDbStub(rows: unknown[]) {
    const where = vi.fn((..._args: unknown[]) => ({ orderBy: vi.fn().mockResolvedValue(rows) }));
    const db: any = { select: vi.fn(() => ({ from: vi.fn(() => ({ where })) })) };
    return { db, where };
  }

  // 스텁은 drizzle 조건을 평가할 수 없으니, 서빙 기간 필터의 DB 적용 결과를
  // listPublic과 동일한 startDate/endDate 규칙으로 재현한다.
  function simulateServingWindow<T extends { startDate: Date; endDate: Date }>(
    rows: T[],
    now: Date,
  ) {
    const today = adToday(now);
    return rows.filter((row) => row.startDate <= today && row.endDate >= today);
  }

  it('excludes expired-but-active ads when withinServingWindow is set', async () => {
    const before = new Date();
    const liveAd = {
      ...AD,
      id: 'ad-live',
      startDate: new Date(before.getTime() - 2 * DAY_MS),
      endDate: new Date(before.getTime() + 5 * DAY_MS),
    };
    const expiredAd = {
      ...AD,
      id: 'ad-expired',
      startDate: new Date(before.getTime() - 30 * DAY_MS),
      endDate: new Date(before.getTime() - 3 * DAY_MS),
    };
    const { db, where } = createListMineDbStub(simulateServingWindow([liveAd, expiredAd], before));
    const service = new AdsService(db, createBusinessesStub() as any);

    const result = await service.listMine('biz-1', 'active', { withinServingWindow: true });

    expect(result.map((ad) => ad.id)).toEqual(['ad-live']);
    const condition = where.mock.calls[0]![0];
    const expectedTodayStart = adToday(before);
    // startDate <= 오늘, endDate >= 오늘(KST 날짜, adToday 기준) — 열·연산자·값이 뒤바뀐 구현은 통과하지 못한다.
    expect(
      hasPairedPredicate(
        condition,
        ads.startDate,
        '<=',
        (v) => v instanceof Date && v.getTime() === expectedTodayStart.getTime(),
      ),
    ).toBe(true);
    expect(
      hasPairedPredicate(
        condition,
        ads.endDate,
        '>=',
        (v) => v instanceof Date && v.getTime() === expectedTodayStart.getTime(),
      ),
    ).toBe(true);
  });

  it('excludes a not-yet-started active ad when withinServingWindow is set', async () => {
    const now = new Date();
    const futureAd = {
      ...AD,
      id: 'ad-future',
      startDate: new Date(now.getTime() + DAY_MS),
      endDate: new Date(now.getTime() + 5 * DAY_MS),
    };
    const { db } = createListMineDbStub(simulateServingWindow([futureAd], now));
    const service = new AdsService(db, createBusinessesStub() as any);

    const result = await service.listMine('biz-1', 'active', { withinServingWindow: true });

    expect(result.map((ad) => ad.id)).toEqual([]);
  });

  it('keeps an active ad whose contract ends today when withinServingWindow is set', async () => {
    const now = new Date();
    const endsTodayAd = {
      ...AD,
      id: 'ad-ends-today',
      startDate: new Date(now.getTime() - 2 * DAY_MS),
      endDate: adToday(now),
    };
    const { db, where } = createListMineDbStub(simulateServingWindow([endsTodayAd], now));
    const service = new AdsService(db, createBusinessesStub() as any);

    const result = await service.listMine('biz-1', 'active', { withinServingWindow: true });

    expect(result.map((ad) => ad.id)).toEqual(['ad-ends-today']);
    expect(referencesColumn(where.mock.calls[0]![0], ads.endDate)).toBe(true);
  });

  it('adds no date conditions when the option is not set', async () => {
    const now = new Date();
    const expiredAd = {
      ...AD,
      id: 'ad-expired',
      startDate: new Date(now.getTime() - 30 * DAY_MS),
      endDate: new Date(now.getTime() - 3 * DAY_MS),
    };
    const { db, where } = createListMineDbStub([expiredAd]);
    const service = new AdsService(db, createBusinessesStub() as any);

    // GET /ads 경로(status 유무 모두)는 기존처럼 만료 여부와 무관하게 전부 남긴다.
    const withStatus = await service.listMine('biz-1', 'active');
    const withoutStatus = await service.listMine('biz-1');

    expect(withStatus.map((ad) => ad.id)).toEqual(['ad-expired']);
    expect(withoutStatus.map((ad) => ad.id)).toEqual(['ad-expired']);
    expect(where).toHaveBeenCalledTimes(2);
    for (const call of where.mock.calls) {
      expect(referencesColumn(call[0], ads.startDate)).toBe(false);
      expect(referencesColumn(call[0], ads.endDate)).toBe(false);
    }
  });
});

describe('AdsService.listPublic', () => {
  it('returns only image-ready minimal public fields for the requested placement', async () => {
    const where = vi.fn(() => ({
      orderBy: vi.fn().mockResolvedValue([
        {
          id: 'ad-visible',
          title: '진행 중 히어로 광고',
          imageFileId: 'file-visible',
          landingUrl: 'https://example.com/landing',
          placement: 'hero',
          startDate: new Date('2026-09-21T00:00:00.000Z'),
          createdAt: new Date('2026-09-01T00:00:00.000Z'),
        },
        {
          id: 'ad-no-image',
          title: '이미지 없는 광고',
          imageFileId: null,
          landingUrl: null,
          placement: 'hero',
          startDate: new Date('2026-09-21T00:00:00.000Z'),
          createdAt: new Date('2026-09-02T00:00:00.000Z'),
        },
      ]),
    }));
    const db: any = {
      select: vi
        .fn()
        .mockImplementationOnce(() => ({
          from: vi.fn(() => ({ innerJoin: vi.fn(() => ({ where })) })),
        }))
        .mockImplementationOnce(() => ({
          from: vi.fn(() => ({
            where: vi
              .fn()
              .mockResolvedValue([{ id: 'file-visible', cardKey: 'ads/visible.card.webp' }]),
          })),
        })),
    };
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(service.listPublic('hero')).resolves.toEqual([
      {
        id: 'ad-visible',
        title: '진행 중 히어로 광고',
        imageUrl: 'https://cdn.example.com/ads/visible.card.webp',
        landingUrl: 'https://example.com/landing',
        placement: 'hero',
      },
    ]);
    expect(where).toHaveBeenCalledOnce();
  });
});

describe('AdsService.report', () => {
  const businesses = () => createBusinessesStub({ id: 'biz-1' });

  it('rejects a non-owning business with 403', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-other' }) as any);

    await expect(service.report('ad-1', {}, OWNER)).rejects.toThrow('해당 기업만');
  });

  it('returns honest zeros: 7-day default range, 24 hourly slots, empty monthlyClicks', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, businesses() as any);

    const report = await service.report('ad-1', {}, OWNER);

    expect(report.totals).toEqual({ impressions: 0, clicks: 0, ctr: 0 });
    expect(report.daily).toHaveLength(7);
    const seoulDate = (value: Date) =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(value);
    const today = seoulDate(new Date());
    const sixDaysAgo = seoulDate(new Date(Date.now() - 6 * 86_400_000));
    expect(report.daily![0]!.date).toBe(sixDaysAgo);
    expect(report.daily![6]!.date).toBe(today);
    for (const row of report.daily!) {
      expect(row).toMatchObject({ impressions: 0, clicks: 0, ctr: 0 });
    }
    expect(report.hourly).toHaveLength(24);
    expect(report.hourly![0]).toEqual({
      hour: 0,
      label: '0시~1시',
      impressions: 0,
      clicks: 0,
      ctr: 0,
    });
    expect(report.hourly![23]).toEqual({
      hour: 23,
      label: '23시~24시',
      impressions: 0,
      clicks: 0,
      ctr: 0,
    });
    expect(report.monthlyClicks).toEqual([]);
  });

  it('honours an explicit from/to range', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, businesses() as any);

    const report = await service.report('ad-1', { from: '2026-09-01', to: '2026-09-03' }, OWNER);

    expect(report.daily.map((row) => row.date)).toEqual(['2026-09-01', '2026-09-02', '2026-09-03']);
  });

  it('caps the range at 31 days', async () => {
    const { db } = createDbStub(AD);
    const service = new AdsService(db, businesses() as any);

    const report = await service.report('ad-1', { from: '2026-01-01', to: '2026-09-14' }, OWNER);

    expect(report.daily).toHaveLength(31);
    expect(report.daily[0]!.date).toBe('2026-08-15');
    expect(report.daily[30]!.date).toBe('2026-09-14');
  });

  it('aggregates counters by Seoul day/hour and calculates CTR and monthly clicks', async () => {
    const db = createReportDbStub([
      { bucketStart: new Date('2026-09-01T00:00:00Z'), impressions: 3, clicks: 1 },
      { bucketStart: new Date('2026-09-01T15:00:00Z'), impressions: 2, clicks: 2 },
    ]);
    const service = new AdsService(db, businesses() as any);

    const report = await service.report('ad-1', { from: '2026-09-01', to: '2026-09-02' }, OWNER);

    expect(report.totals).toEqual({ impressions: 5, clicks: 3, ctr: 60 });
    expect(report.daily[0]).toEqual({ date: '2026-09-01', impressions: 3, clicks: 1, ctr: 33.33 });
    expect(report.daily[1]).toEqual({ date: '2026-09-02', impressions: 2, clicks: 2, ctr: 100 });
    expect(report.hourly[9]).toMatchObject({ impressions: 3, clicks: 1, ctr: 33.33 });
    expect(report.hourly[0]).toMatchObject({ impressions: 2, clicks: 2, ctr: 100 });
    expect(report.monthlyClicks).toEqual([{ label: '9월', value: 3 }]);
  });
});

describe('AdsService.recordEvent', () => {
  it('records active ads once per event id and ignores inactive ads', async () => {
    const insert = vi.fn(() => ({
      values: vi.fn(() => ({ onConflictDoUpdate: vi.fn().mockResolvedValue(undefined) })),
    }));
    const select = vi.fn((..._args: unknown[]) => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn().mockResolvedValue([{ id: 'ad-1', status: 'active' }]),
        })),
      })),
    }));
    const db: any = { select, insert };
    const service = new AdsService(db, createBusinessesStub() as any);

    await expect(
      service.recordEvent('ad-1', 'impressions', { eventId: crypto.randomUUID() }),
    ).resolves.toEqual({ recorded: true });
    const eventId = crypto.randomUUID();
    await service.recordEvent('ad-1', 'clicks', { eventId });
    await service.recordEvent('ad-1', 'clicks', { eventId });
    expect(insert).toHaveBeenCalledTimes(2);

    select.mockImplementationOnce(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn().mockResolvedValue([{ id: 'ad-2', status: 'paused' }]),
        })),
      })),
    }));
    await expect(service.recordEvent('ad-2', 'impressions', {})).resolves.toEqual({
      recorded: false,
    });
    expect(insert).toHaveBeenCalledTimes(2);
  });
});

describe('AdsService.deletePending', () => {
  function createDeleteDbStub(
    ad: Record<string, unknown>,
    order: Record<string, unknown> | undefined,
    lockedAd: Record<string, unknown> | undefined = ad,
  ) {
    const set = vi.fn();
    const locked = [
      Promise.resolve(order ? [order] : []),
      Promise.resolve(lockedAd ? [lockedAd] : []),
    ];
    const db: any = {
      select: vi
        .fn()
        .mockImplementationOnce(() => ({
          from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([ad]) })) })),
        }))
        .mockImplementation(() => ({
          from: vi.fn(() => ({ where: vi.fn(() => ({ for: vi.fn(() => locked.shift()) })) })),
        })),
      update: vi.fn(() => ({
        set: vi.fn((value: unknown) => {
          set(value);
          return { where: vi.fn().mockResolvedValue(undefined) };
        }),
      })),
      transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(db)),
    };
    return { db, set };
  }
  const PENDING_AD = { ...AD, status: 'preparing' };

  it('cancels the pending order and the preparing ad', async () => {
    const { db, set } = createDeleteDbStub(PENDING_AD, { id: 'order-1', status: 'pending' });
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.deletePending('ad-1', OWNER)).resolves.toEqual({ id: 'ad-1' });

    expect(set).toHaveBeenCalledWith({ status: 'canceled' });
    expect(set).toHaveBeenCalledTimes(2);
  });

  it('rejects a non-owning business with 403', async () => {
    const { db, set } = createDeleteDbStub(PENDING_AD, undefined);
    const service = new AdsService(db, createBusinessesStub({ id: 'other' }) as any);

    await expect(service.deletePending('ad-1', OWNER)).rejects.toThrow('해당 기업만');
    expect(set).not.toHaveBeenCalled();
  });

  it('rejects an ad that is no longer preparing', async () => {
    const { db, set } = createDeleteDbStub(PENDING_AD, { id: 'order-1', status: 'pending' }, AD);
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.deletePending('ad-1', OWNER)).rejects.toThrow('결제 대기 중인 광고만');
    expect(set).not.toHaveBeenCalled();
  });

  it('rejects when the order is already paid', async () => {
    const { db, set } = createDeleteDbStub(PENDING_AD, { id: 'order-1', status: 'paid' });
    const service = new AdsService(db, createBusinessesStub({ id: 'biz-1' }) as any);

    await expect(service.deletePending('ad-1', OWNER)).rejects.toThrow('결제 대기 중인 광고만');
    expect(set).not.toHaveBeenCalled();
  });
});
