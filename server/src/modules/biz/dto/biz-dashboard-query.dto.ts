import { IsOptional, Matches } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** 대시보드 추이 기간(KST 날짜, 양 끝 포함). 둘 다 비우면 최근 30일. */
export class BizDashboardQueryDto {
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from은 YYYY-MM-DD 형식이어야 합니다.' })
  from?: string;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to는 YYYY-MM-DD 형식이어야 합니다.' })
  to?: string;
}
