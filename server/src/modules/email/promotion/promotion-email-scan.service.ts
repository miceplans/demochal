import { Inject, Injectable } from '@nestjs/common';
import { count, gte } from 'drizzle-orm';
import { env } from '../../../config/env.js';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import { promotionEmails } from '../../../db/schema.js';
import { isKoreanHoliday } from './korean-holidays.js';
import { PromotionEmailService } from './promotion-email.service.js';
import { selectPromotionRecipients } from './promotion-recipients.js';

export const PROMOTION_DAILY_LIMIT = 50;
const SEND_HOUR_KST = 10;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const SHEET_TIMEOUT_MS = 30_000;

@Injectable()
export class PromotionEmailScanService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly promotionEmailService: PromotionEmailService,
  ) {}

  /**
   * 공휴일을 뺀 평일 10시대(KST)에만 그날 남은 수량을 대기열에 넣는다. 오늘 보낸 수를 DB에서 세므로
   * 10시대에 워커가 재시작하거나 스캔이 여러 번 돌아도 하루 상한을 넘지 않는다.
   */
  async scan(now = new Date()): Promise<{ queued: number }> {
    const kst = new Date(now.getTime() + KST_OFFSET_MS);
    const isWeekend = kst.getUTCDay() === 0 || kst.getUTCDay() === 6;
    if (!env.promotionSheetCsvUrl || isWeekend || kst.getUTCHours() !== SEND_HOUR_KST) {
      return { queued: 0 };
    }

    const today = kst.toISOString().slice(0, 10);
    const [sentToday] = await this.db
      .select({ value: count() })
      .from(promotionEmails)
      .where(gte(promotionEmails.createdAt, new Date(`${today}T00:00:00+09:00`)));
    const remaining = PROMOTION_DAILY_LIMIT - (sentToday?.value ?? 0);
    if (remaining <= 0) return { queued: 0 };
    if (await isKoreanHoliday(today)) return { queued: 0 };

    const response = await fetch(env.promotionSheetCsvUrl, {
      signal: AbortSignal.timeout(SHEET_TIMEOUT_MS),
    });
    // 시트 공유가 꺼지면 200으로 로그인 HTML이 올 수 있어 형식도 확인한다.
    if (!response.ok || !response.headers.get('content-type')?.includes('text/csv')) {
      throw new Error(`Promotion sheet is not readable (${response.status})`);
    }

    let queued = 0;
    for (const recipient of selectPromotionRecipients(await response.text(), today)) {
      if (queued >= remaining) break;
      if ((await this.promotionEmailService.enqueue(recipient)) === 'queued') queued++;
    }
    return { queued };
  }
}
