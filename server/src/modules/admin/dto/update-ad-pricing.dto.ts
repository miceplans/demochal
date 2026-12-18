import { IsIn, IsInt, Max, Min } from 'class-validator';

// The PUT body is a bare JSON array, so the controller binds it via
// ParseArrayPipe with this class as the per-item validated type.
export class AdPricingEntryDto {
  @IsIn(['hero', 'gallery', 'team', 'recommend'])
  slot!: 'hero' | 'gallery' | 'team' | 'recommend';

  @IsInt()
  @Min(1)
  @Max(100_000_000)
  dailyPrice!: number;
}

export { AdPricingEntryDto as AdPricingSlotDto };
