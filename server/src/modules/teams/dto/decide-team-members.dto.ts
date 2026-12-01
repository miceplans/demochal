import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUrl,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class TeamMemberDecisionDto {
  @IsUUID()
  memberId!: string;

  @IsIn(['accepted', 'rejected'])
  status!: 'accepted' | 'rejected';
}

export class DecideTeamMembersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TeamMemberDecisionDto)
  decisions!: TeamMemberDecisionDto[];

  // 합격자 전원에게 함께 전송할 채팅방 링크. 불합격에는 저장되지 않는다.
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  chatLink?: string;
}
