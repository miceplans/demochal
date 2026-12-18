import { PutObjectCommand } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { and, asc, eq, gt, isNull, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from './config/env.js';
import { createPoolOptions } from './db/pool-options.js';
import { files } from './db/schema.js';
import {
  CARD_IMAGE_CACHE_CONTROL,
  cardImageKey,
  createCardImage,
} from './modules/files/card-image.js';
import { buildPublicFileUrl } from './modules/files/public-file-url.js';
import { createS3Client } from './modules/files/s3-client.js';

// 축소본이 없는 기존 공개 이미지를 일괄 변환하는 일회성 작업 — API 이미지에서 실행한다.
//   node dist/backfill-card-images.js           (변환 결과 크기만 확인, 쓰기 없음)
//   node dist/backfill-card-images.js --apply   (S3 저장 + files.card_key 갱신)
// 원본은 수정하지 않고, 다시 실행하면 아직 축소본이 없는 파일만 처리한다.
// API 태스크 역할에는 공개 버킷 읽기 권한이 없어 원본은 CDN URL로 받는다.
const BATCH_SIZE = 50;

async function run() {
  const logger = new Logger('BackfillCardImages');
  const apply = process.argv.includes('--apply');
  if (!env.publicAssetsBaseUrl) throw new Error('PUBLIC_ASSETS_BASE_URL이 필요합니다.');
  const pool = new Pool(createPoolOptions(env.databaseUrl, env.databaseSslCaPath));
  const db = drizzle(pool);
  const s3 = createS3Client();
  const total = { converted: 0, skipped: 0, failed: 0, beforeBytes: 0, afterBytes: 0 };
  let lastId: string | undefined;

  try {
    for (;;) {
      const rows = await db
        .select()
        .from(files)
        .where(
          and(
            eq(files.bucket, 'public'),
            eq(files.uploadStatus, 'ready'),
            like(files.contentType, 'image/%'),
            isNull(files.cardKey),
            lastId ? gt(files.id, lastId) : undefined,
          ),
        )
        .orderBy(asc(files.id))
        .limit(BATCH_SIZE);
      if (rows.length === 0) break;
      lastId = rows.at(-1)!.id;

      for (const file of rows) {
        try {
          const response = await fetch(buildPublicFileUrl(file)!, {
            signal: AbortSignal.timeout(30_000),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const source = Buffer.from(await response.arrayBuffer());
          const card = await createCardImage(source);
          if (!card) {
            total.skipped += 1;
            continue;
          }
          if (apply) {
            const key = cardImageKey(file.id);
            await s3.send(
              new PutObjectCommand({
                Bucket: env.s3PublicBucket,
                Key: key,
                Body: card,
                ContentType: 'image/webp',
                ContentLength: card.length,
                CacheControl: CARD_IMAGE_CACHE_CONTROL,
              }),
            );
            await db.update(files).set({ cardKey: key }).where(eq(files.id, file.id));
          }
          total.converted += 1;
          total.beforeBytes += source.length;
          total.afterBytes += card.length;
        } catch (error) {
          total.failed += 1;
          logger.warn(`축소본 생성 실패: ${file.id}`, error);
        }
      }
    }
  } finally {
    await pool.end();
  }
  logger.log(`${apply ? '적용 완료' : '미리보기(쓰기 없음)'}: ${JSON.stringify(total)}`);
  if (total.failed > 0) process.exitCode = 1;
}

try {
  await run();
} catch (error) {
  new Logger('BackfillCardImages').error('Backfill failed', error);
  process.exitCode = 1;
}
