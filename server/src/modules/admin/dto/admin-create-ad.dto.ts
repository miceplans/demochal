import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

// 관리자 광고 직접 등록(POST /admin/ads). 결제·주문 없이 바로 진행중(active)으로 만든다.
export class AdminCreateAdDto {
  // 공모전 카드 상품(recommend·explore)은 공모전을 등록한 기관으로 자동 지정하므로 생략한다. 그 밖의 상품은 서비스에서 필수로 검사한다.
  @IsOptional()
  @IsUUID()
  businessId?: string;

  // ad_products.id는 UUID가 아닌 고정 문자열 슬롯 ID다(예: "hero").
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  productId!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title!: string;

  // 이미지가 없으면 공개 노출(listPublic)에서 빠지므로 이미지 배너 상품은 서비스에서 필수로 검사한다.
  @IsOptional()
  @IsUUID()
  imageFileId?: string;

  // 공모전 카드 상품(recommend·explore) 전용 — 노출할 공모전(모든 기관의 공개 공모전).
  @IsOptional()
  @IsUUID()
  challengeId?: string;

  @IsOptional()
  @IsUrl()
  landingUrl?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}
