import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
} from 'class-validator';
import type { AdPeriodUnit } from '../ad-period.js';

export class CreateAdDto {
  // ad_products.id is a stable string slot ID (for example, "hero"), not a UUID.
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  productId!: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsUUID()
  imageFileId?: string;

  // 공모전 카드 상품(recommend·explore) 전용 — 노출할 내 공모전. 이미지 대신 공모전 카드를 쓴다.
  @IsOptional()
  @IsUUID()
  challengeId?: string;

  // 랜딩 링크는 공개 광고로 노출되므로 http/https만 허용한다 — javascript:/data:
  // 같은 스킴은 저장 단계에서 거부한다.
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  landingUrl?: string;

  @IsDateString()
  startDate!: string;

  // 하루·일주일(7일)·한 달(30일) 상품. 종료일은 서버가 시작일에서 계산한다.
  @IsIn(['day', 'week', 'month'])
  period!: AdPeriodUnit;

  // SNS 홍보 옵션(인스타그램·페이스북 1회 업로드). 고르면 옵션 가격이 결제 금액에 더해진다.
  @IsOptional()
  @IsBoolean()
  snsPromotion?: boolean;

  // 블로그 홍보 옵션. 고르면 옵션 가격이 결제 금액에 더해진다.
  @IsOptional()
  @IsBoolean()
  blogPromotion?: boolean;

  // Required: the total the buyer confirmed (chosen period + options). The server
  // rejects the request (409) if it no longer matches the current price.
  @IsInt()
  @IsPositive()
  expectedPrice!: number;
}
