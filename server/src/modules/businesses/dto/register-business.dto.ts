import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { BUSINESS_TERMS_KEYS, type BusinessTermsKey } from '../../users/terms-agreements.js';

export const BUSINESS_TYPES = ['기업', '학교', '비영리', '협회', '공공기관'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export class RegisterBusinessDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @Matches(/^\d{10}$/)
  registrationNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsIn(BUSINESS_TYPES)
  type!: BusinessType;

  // 소셜 로그인으로 들어온 계정은 이메일 가입(register)에서 동의를 받지 않았으므로 기관 등록과 함께 받는다.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(BUSINESS_TERMS_KEYS, { each: true })
  agreements?: BusinessTermsKey[];
}
