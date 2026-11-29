import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '../../../../common/dto/localized-text.dto.js';
import { PageSeoDto } from '../../../../common/dto/page-seo.dto.js';
import { ATHLETICS_SECTION_KEYS, START_STEP_COUNT } from '../schemas/athletics-page.schema.js';
import type { AthleticsSectionKey } from '../schemas/athletics-page.schema.js';

/**
 * Request shapes for `PATCH /athletics-page/draft`.
 *
 * A section the body leaves out is untouched. A section the body names is
 * replaced whole, so each section's required fields are required here: the
 * dashboard saves the section the editor has open, complete.
 */

export class AthleticsHeroDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  description: LocalizedTextDto;

  @ApiProperty({ type: String, required: false, nullable: true, description: 'mediaAssets, an image.' })
  @IsOptional()
  @IsMongoId()
  imageId?: string | null;
}

export class AthleticsWhatIsDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  body: LocalizedTextDto;

  @ApiProperty({ type: String, required: false, nullable: true, description: 'mediaAssets, an image. Printed under the text.' })
  @IsOptional()
  @IsMongoId()
  imageId?: string | null;

  @ApiProperty({ required: false, description: 'Omitted keeps the stored year (1974 on a first save).', example: 1974 })
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2100)
  foundingYear?: number;
}

export class AthleticsStartStepDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  body: LocalizedTextDto;
}

export class AthleticsFaqItemDto {
  @ApiProperty({ required: false, description: 'An existing item id to keep. Omit for a new item.' })
  @IsOptional()
  @IsMongoId()
  _id?: string;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  question: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  answer: LocalizedTextDto;
}

/** Validated when sent at all: `undefined` leaves the section untouched,
 *  and `null` is validated — and refused — rather than skipped, since no
 *  section below has an empty state to clear to. */
const SENT = (_dto: object, value: unknown): boolean => value !== undefined;

export class UpdateAthleticsPageDto {
  @ApiProperty({ type: AthleticsHeroDto, required: false })
  @ValidateIf(SENT)
  @ValidateNested()
  @Type(() => AthleticsHeroDto)
  hero?: AthleticsHeroDto;

  @ApiProperty({ type: AthleticsWhatIsDto, required: false })
  @ValidateIf(SENT)
  @ValidateNested()
  @Type(() => AthleticsWhatIsDto)
  whatIs?: AthleticsWhatIsDto;

  @ApiProperty({ type: [AthleticsStartStepDto], required: false, description: `Exactly ${START_STEP_COUNT}, in order.` })
  @ValidateIf(SENT)
  @IsArray()
  @ArrayMinSize(START_STEP_COUNT)
  @ArrayMaxSize(START_STEP_COUNT)
  @ValidateNested({ each: true })
  @Type(() => AthleticsStartStepDto)
  startSteps?: AthleticsStartStepDto[];

  @ApiProperty({ type: [AthleticsFaqItemDto], required: false, description: 'In printed order. Replaces the stored list.' })
  @ValidateIf(SENT)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AthleticsFaqItemDto)
  faq?: AthleticsFaqItemDto[];

  @ApiProperty({ enum: ATHLETICS_SECTION_KEYS, isArray: true, required: false, description: 'Every section key once, in printed order. The hero is not a key.' })
  @ValidateIf(SENT)
  @IsArray()
  @ArrayMinSize(ATHLETICS_SECTION_KEYS.length)
  @ArrayMaxSize(ATHLETICS_SECTION_KEYS.length)
  @ArrayUnique()
  @IsIn(ATHLETICS_SECTION_KEYS, { each: true })
  sectionOrder?: AthleticsSectionKey[];

  @ApiProperty({ enum: ATHLETICS_SECTION_KEYS, isArray: true, required: false, description: 'The sections switched off. The hero is not a key.' })
  @ValidateIf(SENT)
  @IsArray()
  @ArrayUnique()
  @IsIn(ATHLETICS_SECTION_KEYS, { each: true })
  hiddenSections?: AthleticsSectionKey[];

  @ApiProperty({ type: PageSeoDto, required: false, nullable: true, description: 'null clears all three fields.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageSeoDto)
  seo?: PageSeoDto | null;
}
