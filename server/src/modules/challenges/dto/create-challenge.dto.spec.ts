import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateChallengeDto } from './create-challenge.dto.js';

const base = {
  businessId: '123e4567-e89b-42d3-a456-426614174000',
  title: '공고 제목',
  description: '공고 설명',
  price: 1000,
  host: '주최사',
  startDate: '2029-01-01T00:00:00Z',
  endDate: '2029-02-01T00:00:00Z',
};

describe('CreateChallengeDto', () => {
  it('accepts both recruitMethod values', async () => {
    for (const recruitMethod of ['seMOchall', 'external'] as const) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, recruitMethod });

      const errors = await validate(dto);

      expect(errors.map((error) => error.property)).not.toContain('recruitMethod');
    }
  });

  it('rejects recruitMethod values outside the seMOchall/external enum', async () => {
    for (const recruitMethod of ['semo', 'SEMOCHALL', 'google-form', '']) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, recruitMethod });

      const errors = await validate(dto);

      expect(errors.map((error) => error.property)).toEqual(['recruitMethod']);
    }
  });

  it('accepts only draft/published as status and allows omitting it', async () => {
    for (const status of ['draft', 'published', undefined]) {
      const dto = Object.assign(
        new CreateChallengeDto(),
        status === undefined ? base : { ...base, status },
      );
      expect(await validate(dto)).toEqual([]);
    }
    for (const status of ['closed', 'public', '']) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, status });
      expect((await validate(dto)).map((error) => error.property)).toEqual(['status']);
    }
  });

  it('accepts a valid http(s) recruitUrl or omitting it entirely', async () => {
    for (const recruitUrl of [
      'https://example.com/apply',
      'http://forms.example.com/path?x=1',
      undefined,
    ]) {
      const dto = Object.assign(
        new CreateChallengeDto(),
        recruitUrl === undefined ? base : { ...base, recruitUrl },
      );

      const errors = await validate(dto);

      expect(errors.map((error) => error.property)).not.toContain('recruitUrl');
    }
  });

  it('rejects an invalid or non-http(s) recruitUrl', async () => {
    for (const recruitUrl of ['not-a-url', 'ftp://example.com/file', '   ', 'example.com']) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, recruitUrl });

      const errors = await validate(dto);

      expect(errors.map((error) => error.property)).toEqual(['recruitUrl']);
    }
  });

  it('rejects a recruitUrl longer than 2048 characters', async () => {
    const recruitUrl = `https://example.com/${'a'.repeat(2040)}`;
    const dto = Object.assign(new CreateChallengeDto(), { ...base, recruitUrl });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(['recruitUrl']);
  });

  it('accepts a valid http(s) homepageUrl or omitting it, and rejects unsafe URLs', async () => {
    for (const homepageUrl of ['https://example.com', 'http://example.com/contest', undefined]) {
      const dto = Object.assign(
        new CreateChallengeDto(),
        homepageUrl === undefined ? base : { ...base, homepageUrl },
      );
      expect((await validate(dto)).map((error) => error.property)).not.toContain('homepageUrl');
    }
    for (const homepageUrl of ['javascript:alert(1)', 'not-a-url', 'ftp://example.com']) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, homepageUrl });
      expect((await validate(dto)).map((error) => error.property)).toContain('homepageUrl');
    }
  });

  it('주최는 필수이고 비어 있으면 거절한다', async () => {
    for (const host of [undefined, '']) {
      const dto = Object.assign(new CreateChallengeDto(), { ...base, host });
      const errors = await validate(dto);
      expect(errors.map((error) => error.property)).toContain('host');
    }
  });

  it('주관·협찬·후원과 행사 기간은 생략할 수 있다', async () => {
    const dto = Object.assign(new CreateChallengeDto(), base);
    expect(await validate(dto)).toEqual([]);
  });

  it('첨부파일은 10개까지, 각 항목은 fileId·이름·크기를 갖춰야 한다', async () => {
    const item = { fileId: '123e4567-e89b-42d3-a456-426614174001', name: 'a.pdf', size: 10 };
    const ok = plainToInstance(CreateChallengeDto, { ...base, attachments: [item] });
    expect(await validate(ok)).toEqual([]);
    const tooMany = plainToInstance(CreateChallengeDto, {
      ...base,
      attachments: Array.from({ length: 11 }, () => item),
    });
    expect((await validate(tooMany)).map((error) => error.property)).toContain('attachments');
  });
});
