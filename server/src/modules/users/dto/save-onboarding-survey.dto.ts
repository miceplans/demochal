import { IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { ONBOARDING_ACTIVITIES, OCCUPATIONS } from '../occupations.js';

export class SaveOnboardingSurveyDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // 1단계 현재 활동(직업). users.occupation에도 저장한다.
  @IsOptional()
  @IsIn(OCCUPATIONS)
  occupation?: string;

  // 1단계 활동 휠 원본 값(초·중·고등학생 등). occupation은 초·중·고를 '청소년'으로 합치므로
  // 나이대 표시용으로 원본을 함께 남긴다(마이페이지 관심분야 화면).
  @IsOptional()
  @IsIn(ONBOARDING_ACTIVITIES)
  activity?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  interests?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  purposes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  challengeTypes?: string[];
}
