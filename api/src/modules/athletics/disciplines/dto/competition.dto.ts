import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '../../../../common/dto/localized-text.dto.js';
import { COMPETITION_GENDERS, COMPETITION_MEASUREMENTS, RECORD_SCOPES } from '../schemas/discipline.schema.js';
import type { CompetitionGender, CompetitionMeasurement, RecordScope } from '../schemas/discipline.schema.js';

/** The articles' slug rule (`ARTICLE_SLUG_PATTERN`): lowercase Latin letters
 *  and digits joined by single hyphens. It becomes the competition's anchor
 *  on the discipline page (`#100m`), shared by both languages. */
export const COMPETITION_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `http:`/`https:` only, as the articles' source link (`SOURCE_URL_RULES`). */
const SOURCE_URL_RULES: Parameters<typeof IsUrl>[0] = { protocols: ['http', 'https'], require_protocol: true };

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** One record. At most one per `(scope, gender)` within a competition. */
export class CompetitionRecordDto {
  @ApiProperty({ enum: RECORD_SCOPES, description: 'World (World Athletics) or National (UAE).' })
  @IsIn(RECORD_SCOPES)
  scope: RecordScope;

  @ApiProperty({ enum: COMPETITION_GENDERS })
  @IsIn(COMPETITION_GENDERS)
  gender: CompetitionGender;

  @ApiProperty({ description: 'The mark as printed, e.g. "9.58" or "2:00:35".', example: '9.58' })
  @Transform(trimmed)
  @IsString()
  @Matches(/\S/, { message: '$property must not be empty.' })
  @MaxLength(40)
  mark: string;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  athleteName: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto, required: false, nullable: true, description: 'Where it was set.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  place?: LocalizedTextDto | null;

  @ApiProperty({ type: String, required: false, nullable: true, example: '2009-08-16', description: 'YYYY-MM-DD.' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: '$property must be a date written YYYY-MM-DD.' })
  @IsISO8601({ strict: true })
  date?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true, description: 'Where the record is published, http(s) only.' })
  @IsOptional()
  @Transform(trimmed)
  @IsUrl(SOURCE_URL_RULES)
  @MaxLength(2048)
  sourceUrl?: string | null;
}

/** Request body for `POST /disciplines/:id/competitions`. */
export class CreateCompetitionDto {
  @ApiProperty({ description: 'Unique within the discipline; the anchor on the site.', example: '100m' })
  @Matches(COMPETITION_SLUG_PATTERN, { message: 'slug must be lowercase letters and digits joined by single hyphens, e.g. "100m" or "high-jump".' })
  slug: string;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  name: LocalizedTextDto;

  @ApiProperty({ enum: COMPETITION_MEASUREMENTS })
  @IsIn(COMPETITION_MEASUREMENTS)
  measurement: CompetitionMeasurement;

  @ApiProperty({ enum: COMPETITION_GENDERS, isArray: true, description: 'At least one, no repeats.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(COMPETITION_GENDERS, { each: true })
  genders: CompetitionGender[];

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    description: "The youngest age category's code. Must exist in the current season's age-category set (its stored draft).",
    example: 'U16',
  })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @Matches(/\S/, { message: '$property must not be empty; send null for none.' })
  minAgeCategoryCode?: string | null;

  @ApiProperty({ type: LocalizedTextDto, required: false, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  description?: LocalizedTextDto | null;

  @ApiProperty({ type: [LocalizedTextDto], required: false, description: 'One entry per rule, in printed order. Replaces the stored list.' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LocalizedTextDto)
  rules?: LocalizedTextDto[];

  @ApiProperty({ type: String, required: false, nullable: true, description: 'mediaAssets, an image.' })
  @IsOptional()
  @IsMongoId()
  imageId?: string | null;

  @ApiProperty({ type: [CompetitionRecordDto], required: false, description: 'Replaces the stored list.' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompetitionRecordDto)
  records?: CompetitionRecordDto[];
}

/** Request body for `PATCH /disciplines/:id/competitions/:competitionId`.
 *  Every field optional; one left out is untouched. `null` clears an optional
 *  field and is refused on a required one. */
export class UpdateCompetitionDto extends PartialType(CreateCompetitionDto, { skipNullProperties: false }) {}

/** Request body for both order routes: every id, in the new order. */
export class OrderDto {
  @ApiProperty({ type: [String], description: 'Every id of the list, each once, in the new order.' })
  @IsArray()
  @ArrayUnique()
  @IsMongoId({ each: true })
  ids: string[];
}

/** Request body for `PATCH /disciplines/:id/visibility`. At least one. */
export class DisciplineVisibilityDto {
  @ApiProperty({ required: false, description: 'Shown on the site at all.' })
  @IsOptional()
  @IsBoolean()
  isVisible?: boolean;

  @ApiProperty({ required: false, description: 'Practised in the country\'s clubs today; false shows the "not currently available" badge.' })
  @IsOptional()
  @IsBoolean()
  isAvailableInClubs?: boolean;
}

/** Request body for `PATCH /disciplines/:id/competitions/:competitionId/visibility`. */
export class CompetitionVisibilityDto {
  @ApiProperty({ description: 'false takes the competition off the site without touching the published content.' })
  @IsBoolean()
  isVisible: boolean;
}
