import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  PutObjectTaggingCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { v4 as uuid } from 'uuid';
import { env } from '../../config/env.js';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { files } from '../../db/schema.js';
import {
  type AllowedUploadContentType,
  type PresignedUploadRequest,
} from './dto/presigned-upload-request.dto.js';
import { MAX_POSTER_UPLOAD_BYTES, MAX_UPLOAD_BYTES } from './dto/request-upload.dto.js';
import { CARD_IMAGE_CACHE_CONTROL, cardImageKey, createCardImage } from './card-image.js';
import { buildCardImageUrl, buildPublicFileUrl } from './public-file-url.js';
import { createS3Client } from './s3-client.js';

const EXTENSION_BY_CONTENT_TYPE: Record<AllowedUploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/x-hwp': 'hwp',
  'application/hwp+zip': 'hwpx',
};

// Object tag that the private bucket's lifecycle rule expires on
// (aws_s3_bucket_lifecycle_configuration.private in infra/terraform/data.tf). Business
// documents share the pending/ key prefix with other private files, so a tag — not a
// prefix — is what lets S3 enforce a hard retention cap on them alone.
export const BUSINESS_DOCUMENT_TAG = { Key: 'data-class', Value: 'business-document' } as const;

function hasExpectedMagicBytes(contentType: AllowedUploadContentType, bytes: Uint8Array): boolean {
  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);
  switch (contentType) {
    case 'image/jpeg':
      return startsWith(0xff, 0xd8, 0xff);
    case 'image/png':
      return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'image/webp':
      return startsWith(0x52, 0x49, 0x46, 0x46) && startsWithAt(bytes, 8, 0x57, 0x45, 0x42, 0x50);
    case 'application/pdf':
      return startsWith(0x25, 0x50, 0x44, 0x46, 0x2d);
    // zip 컨테이너(zip/docx/xlsx/pptx/hwpx)는 PK 시그니처
    case 'application/zip':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    case 'application/hwp+zip':
      return startsWith(0x50, 0x4b, 0x03, 0x04);
    // 구형 한글(hwp)은 OLE 복합 문서
    case 'application/x-hwp':
      return startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  }
}

function startsWithAt(bytes: Uint8Array, offset: number, ...signature: number[]): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly s3 = createS3Client();

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async requestUpload(dto: PresignedUploadRequest, uploaderUserId: string) {
    // 공개 버킷의 이미지(광고·프로필 등)는 클라이언트 변환에 의존하지 않고 서버에서 WebP로 강제한다.
    // 공고 포스터만 원본 JPG/PNG/WebP를 그대로 올릴 수 있다(finalize에서 실제 바이트 시그니처를 검증).
    const preserveOriginal = dto.bucket === 'public' && dto.purpose === 'poster';
    if (!preserveOriginal && dto.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('파일은 10MB 이하만 업로드할 수 있습니다.');
    }
    const posterTypes: string[] = ['image/jpeg', 'image/png', 'image/webp'];
    if (
      dto.bucket === 'public' &&
      !(preserveOriginal ? posterTypes.includes(dto.contentType) : dto.contentType === 'image/webp')
    ) {
      throw new BadRequestException(
        preserveOriginal
          ? '포스터는 JPG, PNG, WebP 이미지만 업로드할 수 있습니다.'
          : '공개 이미지는 WebP 형식만 업로드할 수 있습니다.',
      );
    }

    // Never write an untrusted object directly to the public bucket.  A caller
    // must finalize it, which verifies the actual bytes before promotion.
    const key = `pending/${uuid()}.${EXTENSION_BY_CONTENT_TYPE[dto.contentType]}`;

    const [file] = await this.db
      .insert(files)
      .values({
        bucket: 'private',
        requestedBucket: dto.bucket,
        preserveOriginal,
        key,
        contentType: dto.contentType,
        uploadStatus: 'pending',
        uploaderUserId,
      })
      .returning();

    const uploadUrl = await getSignedUrl(
      this.s3,
      new PutObjectCommand({
        Bucket: env.s3PrivateBucket,
        Key: key,
        ContentType: dto.contentType,
        ContentLength: dto.sizeBytes,
      }),
      { expiresIn: 60 * 5 },
    );

    // insert().returning() always yields the inserted row.
    return { uploadUrl, fileId: file!.id, key };
  }

  private withPublicUrl<T extends typeof files.$inferSelect>(file: T): T & { url: string | null } {
    return { ...file, url: buildPublicFileUrl(file) };
  }

  async finalizeUpload(id: string, userId: string) {
    const file = await this.findOwnedFile(id, userId);
    if (file.uploadStatus === 'ready') return this.withPublicUrl(file);

    let head;
    try {
      head = await this.s3.send(
        new HeadObjectCommand({ Bucket: env.s3PrivateBucket, Key: file.key }),
      );
    } catch (error) {
      const name = (error as { name?: string } | undefined)?.name;
      if (name !== 'NotFound' && name !== 'NoSuchKey') throw error;
      // A concurrent finalize may have already promoted (and removed) the pending
      // object — return its result instead of failing.
      const current = await this.findOwnedFile(id, userId);
      if (current.uploadStatus === 'ready') return this.withPublicUrl(current);
      throw new NotFoundException(
        '업로드된 파일을 찾을 수 없습니다. 업로드를 마친 뒤 다시 시도해 주세요.',
      );
    }
    const maxBytes = file.preserveOriginal ? MAX_POSTER_UPLOAD_BYTES : MAX_UPLOAD_BYTES;
    if (
      head.ContentType !== file.contentType ||
      !head.ContentLength ||
      head.ContentLength > maxBytes
    ) {
      await this.rejectUpload(file.key, id);
      throw new NotFoundException('업로드된 파일이 유효하지 않습니다.');
    }

    const object = await this.s3.send(
      new GetObjectCommand({ Bucket: env.s3PrivateBucket, Key: file.key, Range: 'bytes=0-31' }),
    );
    const bytes = new Uint8Array(await object.Body!.transformToByteArray());
    if (!hasExpectedMagicBytes(file.contentType as AllowedUploadContentType, bytes)) {
      await this.rejectUpload(file.key, id);
      throw new NotFoundException('업로드된 파일이 유효하지 않습니다.');
    }

    const targetBucket =
      file.requestedBucket === 'public' ? env.s3PublicBucket : env.s3PrivateBucket;
    let sourceBytes: Buffer | undefined;
    let convertedWebp: Buffer | undefined;
    if (
      targetBucket !== env.s3PrivateBucket &&
      file.contentType !== 'image/webp' &&
      !file.preserveOriginal
    ) {
      try {
        sourceBytes = await this.downloadPending(file.key);
        convertedWebp = await sharp(sourceBytes).webp().toBuffer();
      } catch (error) {
        await this.rejectUpload(file.key, id);
        this.logger.warn(`Failed to convert upload ${id} to WebP`, error);
        throw new NotFoundException('업로드된 이미지 변환에 실패했습니다.');
      }
    }
    const targetKey =
      targetBucket === env.s3PrivateBucket
        ? file.key
        : `uploads/${file.id}.${convertedWebp ? 'webp' : EXTENSION_BY_CONTENT_TYPE[file.contentType as AllowedUploadContentType]}`;
    if (targetBucket !== env.s3PrivateBucket) {
      if (convertedWebp) {
        await this.s3.send(
          new PutObjectCommand({
            Bucket: targetBucket,
            Key: targetKey,
            Body: convertedWebp,
            ContentType: 'image/webp',
            ContentLength: convertedWebp.length,
          }),
        );
      } else {
        await this.s3.send(
          new CopyObjectCommand({
            Bucket: targetBucket,
            Key: targetKey,
            CopySource: `${env.s3PrivateBucket}/${file.key}`,
            ContentType: file.contentType,
            MetadataDirective: 'REPLACE',
          }),
        );
      }
    }

    const cardKey =
      targetBucket !== env.s3PrivateBucket && file.contentType.startsWith('image/')
        ? await this.createCardCopy(id, file.key, sourceBytes)
        : null;

    const [readyFile] = await this.db
      .update(files)
      .set({
        bucket: file.requestedBucket,
        key: targetKey,
        cardKey,
        contentType: convertedWebp ? 'image/webp' : file.contentType,
        uploadStatus: 'ready',
      })
      .where(eq(files.id, id))
      .returning();

    // Remove the pending original only after the DB points at the promoted copy —
    // deleting first would lose the file if the update failed. A failed delete
    // just leaves an orphan under pending/.
    if (targetBucket !== env.s3PrivateBucket) {
      try {
        await this.s3.send(new DeleteObjectCommand({ Bucket: env.s3PrivateBucket, Key: file.key }));
      } catch (error) {
        this.logger.warn(`Failed to delete promoted pending object for file ${id}`, error);
      }
    }
    return this.withPublicUrl(readyFile!);
  }

  // 축소본은 표시 최적화용이라 실패해도 업로드는 성공시킨다 — cardKey가 null이면 원본을 쓴다.
  private async createCardCopy(
    id: string,
    pendingKey: string,
    sourceBytes?: Buffer,
  ): Promise<string | null> {
    try {
      const card = await createCardImage(sourceBytes ?? (await this.downloadPending(pendingKey)));
      if (!card) return null;
      const key = cardImageKey(id);
      await this.s3.send(
        new PutObjectCommand({
          Bucket: env.s3PublicBucket,
          Key: key,
          Body: card,
          ContentType: 'image/webp',
          ContentLength: card.length,
          CacheControl: CARD_IMAGE_CACHE_CONTROL,
        }),
      );
      return key;
    } catch (error) {
      this.logger.warn(`Failed to create card image for file ${id}`, error);
      return null;
    }
  }

  private async downloadPending(key: string): Promise<Buffer> {
    const object = await this.s3.send(
      new GetObjectCommand({ Bucket: env.s3PrivateBucket, Key: key }),
    );
    return Buffer.from(await object.Body!.transformToByteArray());
  }

  private async rejectUpload(key: string, id: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: env.s3PrivateBucket, Key: key }));
    await this.db.update(files).set({ uploadStatus: 'rejected' }).where(eq(files.id, id));
  }

  async findById(id: string, userId: string) {
    const [file] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!file) throw new NotFoundException('파일을 찾을 수 없습니다.');
    // 공개 버킷의 업로드 완료 파일은 어차피 CloudFront 공개 URL로 누구나 볼 수 있으므로
    // (공고 포스터처럼) 업로더 본인만 조회할 수 있을 필요가 없다. 그 외 파일은 기존처럼 소유자만 조회한다.
    const publiclyServed = file.bucket === 'public' && file.uploadStatus === 'ready';
    if (!publiclyServed && file.uploaderUserId !== userId) {
      throw new NotFoundException('파일을 찾을 수 없습니다.');
    }
    return this.withPublicUrl(file);
  }

  // Lets a trusted backend caller (e.g. the verifications worker) hand a
  // private object to a third-party provider without making the bucket public.
  async getPrivateReadUrl(key: string): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: env.s3PrivateBucket, Key: key }), {
      expiresIn: 60 * 5,
    });
  }

  // 공고 첨부파일처럼 공개 화면에서 내려받는 private 파일용. 다운로드 파일명을 지정하고 인라인 렌더를 막는다.
  async getDownloadUrl(id: string, fileName: string): Promise<string> {
    const [file] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!file || file.uploadStatus !== 'ready' || file.bucket !== 'private') {
      throw new NotFoundException('파일을 찾을 수 없습니다.');
    }
    return getSignedUrl(
      this.s3,
      new GetObjectCommand({
        Bucket: env.s3PrivateBucket,
        Key: file.key,
        ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        ResponseContentType: 'application/octet-stream',
      }),
      { expiresIn: 60 * 5 },
    );
  }

  // 사업자 서류로 제출된 private 객체에 태그를 달아 S3 수명주기 규칙이 최대 보관 기한을 강제하게 한다.
  async tagBusinessDocument(key: string): Promise<void> {
    await this.s3.send(
      new PutObjectTaggingCommand({
        Bucket: env.s3PrivateBucket,
        Key: key,
        Tagging: { TagSet: [{ ...BUSINESS_DOCUMENT_TAG }] },
      }),
    );
  }

  // 보관 기한이 지난 private 파일을 지우고 행을 'deleted'로 남긴다(참조 무결성 유지, 재사용 차단).
  // S3 DeleteObject는 이미 없는 키에도 성공하므로 재시도·다중 워커에서 안전하다.
  async deletePrivateFile(file: { id: string; key: string }): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: env.s3PrivateBucket, Key: file.key }));
    await this.db.update(files).set({ uploadStatus: 'deleted' }).where(eq(files.id, file.id));
  }

  async assertOwnedReadyPrivate(id: string, userId: string) {
    const file = await this.findOwnedFile(id, userId);
    if (file.uploadStatus !== 'ready' || file.bucket !== 'private') {
      throw new BadRequestException('검증된 개인 파일이 필요합니다.');
    }
    return file;
  }

  // 누구나 열어보는 컨텐츠(공고 포스터 등)에서 파일을 참조하기 전 검증한다.
  // 존재하지 않거나 pending/rejected/private 파일이면 FK 500·깨진 이미지를 막기 위해 400으로 거절한다.
  async assertReadyPublic(id: string) {
    const [file] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!file || file.uploadStatus !== 'ready' || file.bucket !== 'public') {
      throw new BadRequestException('A ready public file is required');
    }
    return file;
  }

  // public+ready 파일의 CDN URL을 돌려준다. 그 외 상태·비공개 파일은 null — 서버가 응답에
  // URL을 실어 별도 권한 없이 렌더할 수 있게 하는 전용 경로다.
  async resolvePublicUrl(id: string | null | undefined): Promise<string | null> {
    if (!id) return null;
    const [file] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    return file ? buildPublicFileUrl(file) : null;
  }

  // 목록 응답용 — id들의 공개 URL을 한 번의 쿼리로 묶어 resolve한다.
  async resolvePublicUrls(ids: (string | null | undefined)[]): Promise<Map<string, string | null>> {
    const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (unique.length === 0) return new Map();
    const rows = await this.db.select().from(files).where(inArray(files.id, unique));
    const rowById = new Map(rows.map((file) => [file.id, file]));
    return new Map(
      unique.map((id) => {
        const row = rowById.get(id);
        return [id, row ? buildPublicFileUrl(row) : null];
      }),
    );
  }

  /**
   * 카드 썸네일 URL을 입력 순서대로 돌려준다. 지정 썸네일(축소본 → 원본) → 포스터 축소본 순이며,
   * 모두 없으면 null이라 클라이언트가 posterUrl로 폴백한다.
   */
  async resolveThumbnailUrls(
    items: { posterFileId: string | null; thumbnailFileId: string | null }[],
  ): Promise<(string | null)[]> {
    const ids = [
      ...new Set(
        items
          .flatMap((item) => [item.thumbnailFileId, item.posterFileId])
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (ids.length === 0) return items.map(() => null);
    const rows = await this.db.select().from(files).where(inArray(files.id, ids));
    const rowById = new Map(rows.map((file) => [file.id, file]));
    return items.map(({ posterFileId, thumbnailFileId }) => {
      const thumbnail = thumbnailFileId ? rowById.get(thumbnailFileId) : undefined;
      const poster = posterFileId ? rowById.get(posterFileId) : undefined;
      return (
        (thumbnail && (buildCardImageUrl(thumbnail) ?? buildPublicFileUrl(thumbnail))) ||
        (poster && buildCardImageUrl(poster)) ||
        null
      );
    });
  }

  async resolveThumbnailUrl(item: {
    posterFileId: string | null;
    thumbnailFileId: string | null;
  }): Promise<string | null> {
    const [url] = await this.resolveThumbnailUrls([item]);
    return url ?? null;
  }

  private async findOwnedFile(id: string, userId: string) {
    const [file] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    if (!file || file.uploaderUserId !== userId)
      throw new NotFoundException('파일을 찾을 수 없습니다.');
    return file;
  }
}
