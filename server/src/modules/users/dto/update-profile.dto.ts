import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { OCCUPATIONS } from '../occupations.js';

export class ExternalLinkDto {
  @IsString()
  @MaxLength(50)
  label!: string;

  @IsString()
  @MaxLength(500)
  url!: string;

  // 포트폴리오 뱃지 신청 상태. 링크만 추가해서는 뱃지가 붙지 않는다.
  // 'approved'는 서버가 기존 승인 이력과 대조해 검증하므로 클라이언트가 임의로 올릴 수 없다.
  @IsOptional()
  @IsIn(['pending', 'approved'])
  portfolioBadge?: 'pending' | 'approved';
}

export class AwardRecordDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(200)
  organization!: string;

  @IsString()
  @MaxLength(50)
  date!: string;

  @IsString()
  @MaxLength(50)
  prize!: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  // NOTE: request field is named `role` in the spec, but its description ("포지션") and the
  // `User.position` schema field make clear it targets the profile position, not the
  // account role (user | business | admin) — that must stay out of self-service reach.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string;

  // 직업(현재 활동). null이면 미입력으로 되돌린다.
  @IsOptional()
  @IsIn(OCCUPATIONS)
  occupation?: string | null;

  // 한 줄 소개. 빈 문자열은 소개 삭제로 취급한다.
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  bio?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stacks?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExternalLinkDto)
  externalLinks?: ExternalLinkDto[];

  // 프로필 뱃지 라벨 목록. 전체 치환 방식(빈 배열이면 전체 삭제). 서비스에서 trim·빈 값 제거·중복 제거 후 저장한다.
  @IsOptional()
  // 인증서 승인으로 수상·활동 뱃지(20종)가 쌓일 수 있어, 보유분 전체를 다시 보내도 400이 나지 않게 여유를 둔다.
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  badges?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AwardRecordDto)
  awardHistory?: AwardRecordDto[];

  // files.id (public 버킷에 finalize된 본인 이미지). null이면 프로필 이미지를 삭제한다.
  @IsOptional()
  @IsUUID()
  profileImageFileId?: string | null;

  // 프로필 비공개: true면 팀원 찾기 목록·추천에서 빠진다.
  @IsOptional()
  @IsBoolean()
  profilePrivate?: boolean;
}
