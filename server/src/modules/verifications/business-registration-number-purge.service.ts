import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { businesses } from '../../db/schema.js';
import { NtsClient } from './clients/nts.client.js';

const BATCH_SIZE = 50;

/**
 * 사업자번호 최소 보관. 가입 때 국세청 조회가 안 됐거나(unavailable) 이 정책 전에 가입해
 * 아직 조회하지 않은(null) 기관의 번호를 워커가 주기적으로 국세청에 다시 확인하고,
 * 등록된 사업자로 확인되면 번호를 지운다. 미등록(unregistered)은 관리자 확인용으로 번호를 남긴다.
 *
 * NTS_API_KEY가 없으면 아무것도 하지 않는다. 번호는 로그에 남기지 않는다(기관 id만).
 * 조회 결과 반영은 번호가 그대로일 때만 하므로 다중 워커에서도 안전하다.
 * https://www.data.go.kr/data/15081808/openapi.do
 */
@Injectable()
export class BusinessRegistrationNumberPurgeService {
  private readonly logger = new Logger(BusinessRegistrationNumberPurgeService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly ntsClient: NtsClient,
  ) {}

  async purgeVerified(): Promise<{ purged: number; unregistered: number; failed: number }> {
    const result = { purged: 0, unregistered: 0, failed: 0 };
    if (!env.ntsApiKey) return result;

    const rows = await this.db
      .select({ id: businesses.id, registrationNumber: businesses.registrationNumber })
      .from(businesses)
      .where(
        and(
          isNotNull(businesses.registrationNumber),
          or(isNull(businesses.ntsResult), eq(businesses.ntsResult, 'unavailable')),
        ),
      )
      .limit(BATCH_SIZE);

    for (const row of rows) {
      if (!row.registrationNumber) continue;
      let status: 'registered' | 'unregistered';
      try {
        status = await this.ntsClient.lookupRegistration(row.registrationNumber);
      } catch (error) {
        // 형식이 잘못된 옛 번호나 조회 장애 — 다음 주기에 다시 본다.
        result.failed += 1;
        const name = error instanceof Error ? error.name : 'UnknownError';
        this.logger.warn(`NTS re-check failed for business ${row.id} (${name})`);
        continue;
      }
      const sameNumber = and(
        eq(businesses.id, row.id),
        eq(businesses.registrationNumber, row.registrationNumber),
      );
      if (status === 'registered') {
        await this.db
          .update(businesses)
          .set({ registrationNumber: null, ntsResult: 'registered' })
          .where(sameNumber);
        result.purged += 1;
      } else {
        await this.db.update(businesses).set({ ntsResult: 'unregistered' }).where(sameNumber);
        result.unregistered += 1;
      }
    }
    return result;
  }
}
