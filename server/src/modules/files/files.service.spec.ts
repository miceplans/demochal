import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';

const { sharpMock, createCardImageMock } = vi.hoisted(() => ({
  sharpMock: vi.fn(),
  createCardImageMock: vi.fn(),
}));
vi.mock('sharp', () => ({ default: sharpMock }));
vi.mock('./card-image.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./card-image.js')>()),
  createCardImage: createCardImageMock,
}));
vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn().mockResolvedValue('https://signed.example/upload'),
}));

// env는 모듈 임포트 시점에 파싱되므로, FilesService를 불러오기 전에 CDN 기본 URL을 고정한다.
vi.hoisted(() => {
  process.env.PUBLIC_ASSETS_BASE_URL = 'https://cdn.test';
});

const { FilesService } = await import('./files.service.js');

type FileRow = {
  id: string;
  bucket: string;
  uploadStatus: string;
  key: string;
  cardKey?: string | null;
};

function fileRow(overrides: Partial<FileRow> = {}): FileRow {
  return {
    id: 'file-1',
    bucket: 'public',
    uploadStatus: 'ready',
    key: 'uploads/file-1.webp',
    ...overrides,
  };
}

// where은 `.limit(1)`로 체인되기도 하고(`assertReadyPublic`류) 그대로 await되기도 한다(`inArray` 배치).
function selectChain(rows: unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  const whereResult = Object.assign(Promise.resolve(rows), { limit });
  const where = vi.fn().mockReturnValue(whereResult);
  const from = vi.fn().mockReturnValue({ where });
  return { from, where };
}

function createService(rows: unknown[]) {
  const db = { select: vi.fn().mockReturnValue(selectChain(rows)) };
  return { service: new FilesService(db as any), db };
}

describe('FilesService.assertReadyPublic', () => {
  it('accepts a ready public file', async () => {
    const { service } = createService([fileRow()]);

    await expect(service.assertReadyPublic('file-1')).resolves.toMatchObject({ id: 'file-1' });
  });

  it('rejects with 400 for a missing, pending, or private file', async () => {
    const missing = createService([]);
    await expect(missing.service.assertReadyPublic('file-x')).rejects.toThrow(BadRequestException);

    const pending = createService([fileRow({ uploadStatus: 'pending' })]);
    await expect(pending.service.assertReadyPublic('file-1')).rejects.toThrow(BadRequestException);

    const privateBucket = createService([fileRow({ bucket: 'private' })]);
    await expect(privateBucket.service.assertReadyPublic('file-1')).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('FilesService.resolvePublicUrl', () => {
  it('returns the CDN URL for a ready public file', async () => {
    const { service } = createService([fileRow()]);

    await expect(service.resolvePublicUrl('file-1')).resolves.toBe(
      'https://cdn.test/uploads/file-1.webp',
    );
  });

  it('returns null without querying when no id is given', async () => {
    const { service, db } = createService([]);

    await expect(service.resolvePublicUrl(null)).resolves.toBeNull();
    await expect(service.resolvePublicUrl(undefined)).resolves.toBeNull();
    expect(db.select).not.toHaveBeenCalled();
  });

  it('returns null for missing or non-public-ready files', async () => {
    const missing = createService([]);
    await expect(missing.service.resolvePublicUrl('file-x')).resolves.toBeNull();

    const pending = createService([fileRow({ uploadStatus: 'pending' })]);
    await expect(pending.service.resolvePublicUrl('file-1')).resolves.toBeNull();
  });

  it.each([
    { bucket: 'private', uploadStatus: 'ready' },
    { bucket: 'public', uploadStatus: 'rejected' },
  ])('does not expose a $bucket/$uploadStatus file', async (state) => {
    const { service } = createService([fileRow(state)]);
    await expect(service.resolvePublicUrl('file-1')).resolves.toBeNull();
  });
});

describe('FilesService.findById', () => {
  it('lets anyone read a ready public file — its CloudFront URL is already public', async () => {
    const { service } = createService([fileRow({ uploaderUserId: 'owner-1' } as any)]);

    const file = await service.findById('file-1', 'visitor-1');

    expect(file).toMatchObject({ id: 'file-1', url: 'https://cdn.test/uploads/file-1.webp' });
  });

  it('still restricts non-public files to the uploader', async () => {
    const pending = createService([
      fileRow({ uploadStatus: 'pending', uploaderUserId: 'owner-1' } as any),
    ]);
    await expect(pending.service.findById('file-1', 'visitor-1')).rejects.toThrow(
      '파일을 찾을 수 없습니다.',
    );
    await expect(pending.service.findById('file-1', 'owner-1')).resolves.toMatchObject({
      id: 'file-1',
    });

    const privateBucket = createService([
      fileRow({ bucket: 'private', uploaderUserId: 'owner-1' } as any),
    ]);
    await expect(privateBucket.service.findById('file-1', 'visitor-1')).rejects.toThrow(
      '파일을 찾을 수 없습니다.',
    );

    const missing = createService([]);
    await expect(missing.service.findById('file-x', 'owner-1')).rejects.toThrow(
      '파일을 찾을 수 없습니다.',
    );
  });
});

describe('FilesService.resolvePublicUrls', () => {
  it('returns an empty map without querying for no ids', async () => {
    const { service, db } = createService([]);

    await expect(service.resolvePublicUrls([null, undefined])).resolves.toEqual(new Map());
    expect(db.select).not.toHaveBeenCalled();
  });

  it('resolves a batch of ids in one query, mapping missing files to null', async () => {
    const rows = [fileRow(), fileRow({ id: 'file-2', key: 'uploads/file-2.webp' })];
    const { service } = createService(rows);

    const result = await service.resolvePublicUrls(['file-1', 'file-2', 'file-1', 'file-missing']);

    expect(result.get('file-1')).toBe('https://cdn.test/uploads/file-1.webp');
    expect(result.get('file-2')).toBe('https://cdn.test/uploads/file-2.webp');
    expect(result.get('file-missing')).toBeNull();
  });

  it('does not expose private, pending, or rejected files in a batch', async () => {
    const { service, db } = createService([
      fileRow({ id: 'ready' }),
      fileRow({ id: 'private', bucket: 'private' }),
      fileRow({ id: 'pending', uploadStatus: 'pending' }),
      fileRow({ id: 'rejected', uploadStatus: 'rejected' }),
    ]);
    const result = await service.resolvePublicUrls(['ready', 'private', 'pending', 'rejected']);
    expect(result.get('ready')).toBe('https://cdn.test/uploads/file-1.webp');
    expect(result.get('private')).toBeNull();
    expect(result.get('pending')).toBeNull();
    expect(result.get('rejected')).toBeNull();
    expect(db.select).toHaveBeenCalledOnce();
  });
});

describe('FilesService.resolveThumbnailUrls', () => {
  it('prefers the thumbnail, then the poster card copy, in input order with one query', async () => {
    const { service, db } = createService([
      fileRow({ id: 'thumb', key: 'uploads/thumb.webp', cardKey: 'uploads/thumb.card.webp' }),
      fileRow({ id: 'thumb-old', key: 'uploads/thumb-old.webp' }),
      fileRow({ id: 'poster', key: 'uploads/poster.png', cardKey: 'uploads/poster.card.webp' }),
      fileRow({ id: 'poster-old', key: 'uploads/poster-old.png' }),
      fileRow({ id: 'private', bucket: 'private', cardKey: 'uploads/private.card.webp' }),
    ]);

    await expect(
      service.resolveThumbnailUrls([
        { posterFileId: 'poster', thumbnailFileId: 'thumb' },
        { posterFileId: 'poster', thumbnailFileId: 'thumb-old' },
        { posterFileId: 'poster', thumbnailFileId: null },
        { posterFileId: 'poster-old', thumbnailFileId: null },
        { posterFileId: 'private', thumbnailFileId: null },
        { posterFileId: null, thumbnailFileId: null },
      ]),
    ).resolves.toEqual([
      'https://cdn.test/uploads/thumb.card.webp',
      'https://cdn.test/uploads/thumb-old.webp',
      'https://cdn.test/uploads/poster.card.webp',
      null,
      null,
      null,
    ]);
    expect(db.select).toHaveBeenCalledTimes(1);
  });
});

describe('FilesService.requestUpload', () => {
  it('rejects non-image types for a public poster upload', async () => {
    const { service } = createService([]);
    await expect(
      service.requestUpload(
        {
          bucket: 'public',
          contentType: 'application/pdf',
          fileName: 'a',
          sizeBytes: 1,
          purpose: 'poster',
        },
        'user-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows posters up to 20MB while keeping non-poster uploads at 10MB', async () => {
    const { service } = createService([]);
    const insertChain = {
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'file-1', key: 'pending/file-1.png' }]),
      }),
    };
    (service as any).db = { insert: vi.fn().mockReturnValue(insertChain) };
    Object.defineProperty(service, 's3', { value: { send: vi.fn().mockResolvedValue('') } });

    await expect(
      service.requestUpload(
        {
          bucket: 'public',
          contentType: 'image/png',
          fileName: 'poster.png',
          sizeBytes: 15 * 1024 * 1024,
          purpose: 'poster',
        },
        'user-1',
      ),
    ).resolves.toMatchObject({ fileId: 'file-1' });

    await expect(
      service.requestUpload(
        {
          bucket: 'public',
          contentType: 'image/webp',
          fileName: 'a.webp',
          sizeBytes: 15 * 1024 * 1024,
        },
        'user-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(['image/png', 'image/jpeg'] as const)(
    'rejects %s for the public bucket',
    async (contentType) => {
      const { service, db } = createService([]);

      await expect(
        service.requestUpload(
          { bucket: 'public', contentType, fileName: 'a', sizeBytes: 1 },
          'user-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.select).not.toHaveBeenCalled();
    },
  );
});

describe('FilesService.finalizeUpload', () => {
  const pending = {
    id: 'file-1',
    bucket: 'private',
    requestedBucket: 'public',
    uploadStatus: 'pending',
    key: 'pending/file-1.png',
    contentType: 'image/png',
    uploaderUserId: 'user-1',
  };
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const convertedWebp = Buffer.from('converted-webp');

  function setup(
    selectRows: unknown[][],
    send: (cmd: { constructor: { name: string } }) => unknown,
  ) {
    const order: string[] = [];
    const updateReturning = vi.fn().mockImplementation(async () => {
      order.push('db-update');
      return [
        {
          ...pending,
          bucket: 'public',
          key: 'uploads/file-1.webp',
          contentType: 'image/webp',
          uploadStatus: 'ready',
        },
      ];
    });
    const selects = selectRows.map((rows) => selectChain(rows));
    const select = vi.fn();
    selects.forEach((chain) => select.mockReturnValueOnce(chain));
    const db = {
      select,
      update: vi.fn().mockReturnValue({
        set: vi
          .fn()
          .mockReturnValue({ where: vi.fn().mockReturnValue({ returning: updateReturning }) }),
      }),
    };
    const service = new FilesService(db as any);
    (service as any).s3 = {
      send: vi.fn(async (cmd: { constructor: { name: string } }) => {
        order.push(cmd.constructor.name);
        return send(cmd);
      }),
    };
    return { service, order, db };
  }

  it('turns a missing uploaded object into a 404 instead of a 500', async () => {
    const { service } = setup([[pending], [pending]], () => {
      throw Object.assign(new Error('nf'), { name: 'NotFound' });
    });

    await expect(service.finalizeUpload('file-1', 'user-1')).rejects.toThrow(NotFoundException);
  });

  it('returns the promoted file when a concurrent finalize already removed the pending object', async () => {
    const ready = {
      ...pending,
      bucket: 'public',
      key: 'uploads/file-1.png',
      uploadStatus: 'ready',
    };
    const { service } = setup([[pending], [ready]], () => {
      throw Object.assign(new Error('nf'), { name: 'NotFound' });
    });

    await expect(service.finalizeUpload('file-1', 'user-1')).resolves.toMatchObject({
      id: 'file-1',
      uploadStatus: 'ready',
    });
  });

  it('deletes the pending original only after the DB update succeeds', async () => {
    sharpMock.mockReturnValue({ webp: () => ({ toBuffer: async () => convertedWebp }) });
    const { service, order } = setup([[pending]], (cmd) => {
      const name = cmd.constructor.name;
      if (name === 'HeadObjectCommand') return { ContentType: 'image/png', ContentLength: 8 };
      if (name === 'GetObjectCommand') return { Body: { transformToByteArray: async () => png } };
      return {};
    });

    await service.finalizeUpload('file-1', 'user-1');

    expect(order).toEqual([
      'HeadObjectCommand',
      'GetObjectCommand',
      'GetObjectCommand',
      'PutObjectCommand',
      'GetObjectCommand',
      'db-update',
      'DeleteObjectCommand',
    ]);
  });

  it('converts a public PNG to WebP before promotion', async () => {
    sharpMock.mockReturnValue({ webp: () => ({ toBuffer: async () => convertedWebp }) });
    const { service } = setup([[pending]], (cmd) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentType: 'image/png', ContentLength: png.length };
      }
      return { Body: { transformToByteArray: async () => png } };
    });

    const result = await service.finalizeUpload('file-1', 'user-1');

    expect(sharpMock).toHaveBeenCalledWith(Buffer.from(png));
    expect(result).toMatchObject({ key: 'uploads/file-1.webp', contentType: 'image/webp' });
  });

  it('keeps a poster PNG as the original (no WebP conversion) when preserveOriginal is set', async () => {
    sharpMock.mockClear();
    const { service, order, db } = setup([[{ ...pending, preserveOriginal: true }]], (cmd) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentType: 'image/png', ContentLength: png.length };
      }
      return { Body: { transformToByteArray: async () => png } };
    });

    await service.finalizeUpload('file-1', 'user-1');

    expect(sharpMock).not.toHaveBeenCalled();
    expect(order).toContain('CopyObjectCommand');
    expect(db.update().set).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'uploads/file-1.png', contentType: 'image/png' }),
    );
  });

  function setupPoster() {
    return setup([[{ ...pending, preserveOriginal: true }]], (cmd) =>
      cmd.constructor.name === 'HeadObjectCommand'
        ? { ContentType: 'image/png', ContentLength: png.length }
        : { Body: { transformToByteArray: async () => png } },
    );
  }

  it('stores a card copy next to the original poster', async () => {
    createCardImageMock.mockResolvedValueOnce(Buffer.from('card'));
    const { service, order, db } = setupPoster();

    await service.finalizeUpload('file-1', 'user-1');

    expect(order.indexOf('PutObjectCommand')).toBeLessThan(order.indexOf('db-update'));
    expect(db.update().set).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'uploads/file-1.png',
        cardKey: 'uploads/file-1.card.webp',
        uploadStatus: 'ready',
      }),
    );
  });

  it('still completes the upload when the card copy fails', async () => {
    createCardImageMock.mockRejectedValueOnce(new Error('decode failed'));
    const { service, db } = setupPoster();

    await service.finalizeUpload('file-1', 'user-1');

    expect(db.update().set).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'uploads/file-1.png', cardKey: null, uploadStatus: 'ready' }),
    );
  });

  it('accepts a 15MB original poster at finalize but rejects 15MB non-poster and >20MB poster', async () => {
    const fifteenMb = 15 * 1024 * 1024;
    const posterOk = setup([[{ ...pending, preserveOriginal: true }]], (cmd) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentType: 'image/png', ContentLength: fifteenMb };
      }
      return { Body: { transformToByteArray: async () => png } };
    });
    await expect(posterOk.service.finalizeUpload('file-1', 'user-1')).resolves.toBeTruthy();

    const regularTooBig = setup([[{ ...pending, preserveOriginal: false }]], (cmd) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentType: 'image/png', ContentLength: fifteenMb };
      }
      return { Body: { transformToByteArray: async () => png } };
    });
    await expect(regularTooBig.service.finalizeUpload('file-1', 'user-1')).rejects.toThrow(
      NotFoundException,
    );

    const posterTooBig = setup([[{ ...pending, preserveOriginal: true }]], (cmd) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentType: 'image/png', ContentLength: 21 * 1024 * 1024 };
      }
      return { Body: { transformToByteArray: async () => png } };
    });
    await expect(posterTooBig.service.finalizeUpload('file-1', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('FilesService business document retention helpers', () => {
  it('tags a submitted business document so the private bucket lifecycle rule expires it', async () => {
    const { service } = createService([]);
    const send = vi.fn().mockResolvedValue({});
    Object.defineProperty(service, 's3', { value: { send } });

    await service.tagBusinessDocument('pending/doc.pdf');

    expect(send.mock.calls[0]![0].input).toEqual({
      Bucket: 'semochal-private-dev',
      Key: 'pending/doc.pdf',
      Tagging: { TagSet: [{ Key: 'data-class', Value: 'business-document' }] },
    });
  });

  it('deletes the private object before marking the row deleted', async () => {
    const where = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn().mockReturnValue({ where });
    const update = vi.fn().mockReturnValue({ set });
    const service = new FilesService({ update } as any);
    const send = vi.fn().mockResolvedValue({});
    Object.defineProperty(service, 's3', { value: { send } });

    await service.deletePrivateFile({ id: 'file-1', key: 'pending/doc.pdf' });

    expect(send.mock.calls[0]![0].input).toEqual({
      Bucket: 'semochal-private-dev',
      Key: 'pending/doc.pdf',
    });
    expect(set).toHaveBeenCalledWith({ uploadStatus: 'deleted' });
    expect(send.mock.invocationCallOrder[0]).toBeLessThan(update.mock.invocationCallOrder[0]!);
  });

  it('keeps the row untouched when the S3 delete fails', async () => {
    const update = vi.fn();
    const service = new FilesService({ update } as any);
    Object.defineProperty(service, 's3', {
      value: { send: vi.fn().mockRejectedValue(new Error('AccessDenied')) },
    });

    await expect(
      service.deletePrivateFile({ id: 'file-1', key: 'pending/doc.pdf' }),
    ).rejects.toThrow('AccessDenied');
    expect(update).not.toHaveBeenCalled();
  });
});
