import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SendApplicationEmailsDto {
  @IsUUID()
  challengeId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  applicationIds!: string[];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  subject!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body!: string;

  /** true면 합격·불합격 평가를 지원자에게 보이는 신청 상태(accepted/rejected)에 함께 반영한다. */
  @IsBoolean()
  publishResult!: boolean;

  /** 발송 시도마다 클라이언트가 만드는 ID. 같은 값으로 다시 보내면 중복 발송하지 않는다. */
  @IsUUID()
  requestId!: string;
}
