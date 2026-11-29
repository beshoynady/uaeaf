import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '../../../../common/dto/localized-text.dto.js';
import { AGE_BASES } from '../schemas/age-category-set.schema.js';
import type { AgeBasis } from '../age-category-rules.js';

/** A calendar date with no time: 'YYYY-MM-DD'. The ISO check that follows it
 *  refuses a day that does not exist (2027-02-29). */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_ONLY_MESSAGE = '$property must be a date written YYYY-MM-DD.';

/**
 * One row of the set.
 *
 * `_id` is optional: a row carrying an id the stored set already holds keeps
 * it, anything else is new, so the dashboard never has to know which rows are
 * new (the About page's list convention). The array order is the printed
 * order.
 *
 * The four bounds may be omitted or null — both mean open-ended. Which pair
 * is read depends on the set's `basis`; the service checks the pair that
 * applies.
 */
export class AgeCategoryRowDto {
  @ApiProperty({ required: false, description: 'An existing row id to keep. Omit for a new row.' })
  @IsOptional()
  @IsMongoId()
  _id?: string;

  @ApiProperty({ type: LocalizedTextDto, description: 'Bilingual name, e.g. { ar: "تحت 16", en: "Under 16" }.' })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  name: LocalizedTextDto;

  @ApiProperty({ description: 'Short code competitions point at, e.g. "U16". Unique within the set, ignoring case.' })
  @IsString()
  @Matches(/\S/, { message: '$property must not be empty.' })
  code: string;

  @ApiProperty({ type: Number, nullable: true, required: false, description: 'Youngest completed age, inclusive (AgeAtDate).' })
  @IsOptional()
  @IsInt()
  @Min(0)
  minAge?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, description: 'Oldest completed age, inclusive (AgeAtDate).' })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxAge?: number | null;

  @ApiProperty({ type: String, nullable: true, required: false, example: '2011-01-01', description: 'First birth date, inclusive (BirthDateRange).' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_ONLY_MESSAGE })
  @IsISO8601({ strict: true })
  bornFrom?: string | null;

  @ApiProperty({ type: String, nullable: true, required: false, example: '2012-12-31', description: 'Last birth date, inclusive (BirthDateRange).' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_ONLY_MESSAGE })
  @IsISO8601({ strict: true })
  bornTo?: string | null;
}

/**
 * Request body for `PATCH /age-category-sets/:id`: the whole draft.
 *
 * Not partial, deliberately. Whether two rows overlap depends on the basis,
 * the reference date and every row together, so the save carries all three
 * and the check reads exactly what will be stored.
 */
export class UpdateAgeCategorySetDto {
  @ApiProperty({ enum: AGE_BASES })
  @IsIn(AGE_BASES)
  basis: AgeBasis;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-31',
    description: 'The day completed ages are measured on. Required under AgeAtDate; may be null under BirthDateRange.',
  })
  @ValidateIf((body: UpdateAgeCategorySetDto) => body.basis === 'AgeAtDate' || (body.referenceDate !== null && body.referenceDate !== undefined))
  @Matches(DATE_ONLY, { message: DATE_ONLY_MESSAGE })
  @IsISO8601({ strict: true })
  referenceDate: string | null;

  @ApiProperty({ type: [AgeCategoryRowDto], description: 'The rows, in printed order. Replaces the stored rows.' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AgeCategoryRowDto)
  categories: AgeCategoryRowDto[];
}
