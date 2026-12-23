import { IsIn, IsInt, Max, Min } from 'class-validator';

// The PUT body is a bare JSON array, so the controller binds it via
// ParseArrayPipe with this class as the per-item validated type.
export class AdPricingEntryDto {
  @IsIn(['hero', 'gallery', 'team', 'recommend', 'explore'])
  slot!: 'hero' | 'gallery' | 'team' | 'recommend' | 'explore';

  @IsInt()
  @Min(1)
  @Max(100_000_000)
  dailyPrice!: number;

  @IsInt()
  @Min(1)
  @Max(100_000_000)
  weeklyPrice!: number;

  @IsInt()
  @Min(1)
  @Max(100_000_000)
  monthlyPrice!: number;
}

export { AdPricingEntryDto as AdPricingSlotDto };
