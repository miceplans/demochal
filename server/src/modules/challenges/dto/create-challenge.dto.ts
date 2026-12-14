import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUrl,
  Min,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FEE_PAYMENT_METHODS, type FeePaymentMethod } from '../challenge-fee-payment.js';
import { Type } from 'class-transformer';
import { ChallengeAttachmentDto, MAX_CHALLENGE_ATTACHMENTS } from './challenge-attachment.dto.js';
import { CHALLENGE_ORGANIZER_TYPES, CHALLENGE_TARGETS } from '../challenge-filter-options.js';

export class CreateChallengeDto {
  @IsUUID()
  businessId!: string;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(100_000)
  description!: string;

  @IsInt()
  @Min(0)
  price!: number;

  // 참가비 납부 방법. 유료면 bank_transfer | external_link 중 하나가 필수다.
  @IsOptional()
  @IsIn(FEE_PAYMENT_METHODS)
  feePaymentMethod?: FeePaymentMethod;

  // bank_transfer일 때 필수 — 서비스 레벨에서 검사한다. null이면 비운다.
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(50)
  feeBankName?: string | null;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(50)
  feeAccountNumber?: string | null;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(50)
  feeAccountHolder?: string | null;

  // external_link일 때 필수 — 서비스 레벨에서 검사한다.
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  feePaymentUrl?: string | null;

  // 접수 기간(시각 포함)
  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  // 행사 기간(선택, 시작·종료를 함께 보낸다)
  @IsOptional()
  @IsDateString()
  eventStartDate?: string;

  @IsOptional()
  @IsDateString()
  eventEndDate?: string;

  // 주최는 필수, 주관·협찬·후원은 선택
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  host!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  supervisor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  sponsor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  supporter?: string;

  // 대상에 '기타'를 고른 경우 직접 입력한 내용
  @IsOptional()
  @IsString()
  @MaxLength(100)
  targetOther?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHALLENGE_ATTACHMENTS)
  @ValidateNested({ each: true })
  @Type(() => ChallengeAttachmentDto)
  attachments?: ChallengeAttachmentDto[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(['seMOchall', 'external'])
  recruitMethod?: 'seMOchall' | 'external';

  // 공개(published)/비공개(draft). 생략하면 `contestAutoPublish` 설정을 따른다.
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';

  // recruitMethod가 external(기본값 포함)이면 필수 — 서비스 레벨에서 검사한다.
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  recruitUrl?: string;

  // 공모전/주최 기관 홈페이지 링크(선택).
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  homepageUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(CHALLENGE_TARGETS, { each: true })
  targets?: string[];

  @IsOptional()
  @IsIn(CHALLENGE_ORGANIZER_TYPES)
  organizerType?: string;

  // 총상금(만원)
  @IsOptional()
  @IsInt()
  @Min(0)
  prizeAmount?: number;

  @IsOptional()
  @IsUUID()
  posterFileId?: string;

  // 포스터에서 잘라 만든 카드 썸네일 파일. 공개+ready 파일만 참조할 수 있다.
  @IsOptional()
  @IsUUID()
  thumbnailFileId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  summary?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  hashtags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  topics?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  inquiryContact?: string;

  @IsOptional()
  @IsIn(['public', 'private'])
  visibility?: 'public' | 'private';
}
