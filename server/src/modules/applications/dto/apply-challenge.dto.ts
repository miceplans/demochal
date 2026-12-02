import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ApplicationAnswerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  questionId!: string;

  // The saved question determines the allowed value shape in ApplicationsService.
  @IsDefined()
  value!: string | string[];
}

export class ApplyChallengeDto {
  @IsUUID()
  challengeId!: string;

  // 개인정보 제3자 제공 동의(주최 기관회원에게 신청서 제공). 새 지원서는 true여야 한다 —
  // 이미 있는 지원서의 재시도(멱등 재사용)는 처음 제출 때 받은 동의를 그대로 쓴다.
  @IsOptional()
  @IsBoolean()
  thirdPartyConsent?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  teammates?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ApplicationAnswerDto)
  formAnswers?: ApplicationAnswerDto[];
}
