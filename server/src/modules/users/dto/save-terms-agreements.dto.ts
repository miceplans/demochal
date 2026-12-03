import { ArrayUnique, IsArray, IsIn } from 'class-validator';
import { MEMBER_TERMS_KEYS } from '../terms-agreements.js';

export class SaveTermsAgreementsDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(MEMBER_TERMS_KEYS, { each: true })
  agreements!: (typeof MEMBER_TERMS_KEYS)[number][];
}
