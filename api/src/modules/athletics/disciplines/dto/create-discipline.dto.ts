import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsMongoId, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { LocalizedTextDto } from '../../../../common/dto/localized-text.dto.js';
import { PageSeoDto } from '../../../../common/dto/page-seo.dto.js';

/** The card line's limit, per language (plan Task 5; the form counts down
 *  from it). */
export const DISCIPLINE_DESCRIPTION_MAX = 180;

/** `{en, ar}`, each at most `DISCIPLINE_DESCRIPTION_MAX` characters. */
export class DisciplineDescriptionDto {
  @ApiProperty({ description: 'English text.', maxLength: DISCIPLINE_DESCRIPTION_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(DISCIPLINE_DESCRIPTION_MAX)
  en: string;

  @ApiProperty({ description: 'Arabic text.', maxLength: DISCIPLINE_DESCRIPTION_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(DISCIPLINE_DESCRIPTION_MAX)
  ar: string;
}

/** Request body for POST /disciplines. Saves a Draft; publishing is its own
 *  route. The operational switches (visibility, availability, order) are
 *  not here: they have their own routes under the Publish grant. */
export class CreateDisciplineDto {
  @ApiProperty({ description: 'Bilingual discipline name, e.g. { en: "Jumps", ar: "القفز" }.', type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  name: LocalizedTextDto;

  @ApiProperty({ description: 'Unique slug for the category detail page.' })
  @IsString()
  @MinLength(1)
  slug: string;

  @ApiProperty({ description: 'Hero background image for the category detail page (mediaAssets, an image).', required: false, nullable: true })
  @IsOptional()
  @IsMongoId()
  coverImage?: string | null;

  @ApiProperty({ description: 'Bilingual short line for the discipline card, ≤ 180 characters per language.', type: DisciplineDescriptionDto })
  @ValidateNested()
  @Type(() => DisciplineDescriptionDto)
  description: DisciplineDescriptionDto;

  @ApiProperty({ description: 'The longer introduction printed above the competitions.', type: LocalizedTextDto, required: false, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  about?: LocalizedTextDto | null;

  @ApiProperty({ description: 'Drives the "internationally certified" badge. Defaults to false.', required: false })
  @IsOptional()
  @IsBoolean()
  isInternationallyCertified?: boolean;

  @ApiProperty({ description: 'Client-resolved icon token.' })
  @IsString()
  @MinLength(1)
  iconKey: string;

  @ApiProperty({ type: PageSeoDto, required: false, nullable: true, description: 'Meta title/description and the share image (`ogImageId`).' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageSeoDto)
  seo?: PageSeoDto | null;
}
