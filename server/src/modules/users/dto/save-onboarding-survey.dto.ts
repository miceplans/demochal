import { IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { OCCUPATIONS } from '../occupations.js';

export class SaveOnboardingSurveyDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // 1단계 현재 활동(직업). users.occupation에도 저장한다.
  @IsOptional()
  @IsIn(OCCUPATIONS)
  occupation?: string;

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
