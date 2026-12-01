import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateChallengeAwardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  rank!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  winnerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
