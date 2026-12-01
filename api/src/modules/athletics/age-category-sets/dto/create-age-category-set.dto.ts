import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

/** Request body for `POST /age-category-sets`: opens a season's draft, empty
 *  or copied from another season's set. */
export class CreateAgeCategorySetDto {
  @ApiProperty({ description: 'The season the new set belongs to. One live set per season.' })
  @IsMongoId()
  seasonId: string;

  @ApiProperty({
    required: false,
    description:
      "Another season whose set (draft or published row, as it stands now) is copied: basis, reference date and rows, each row with a new id. Omit for an empty set.",
  })
  @IsOptional()
  @IsMongoId()
  copyFromSeasonId?: string;
}

/** Query for `GET /age-category-sets`. */
export class ListAgeCategorySetsQueryDto {
  @ApiProperty({ required: false, description: 'Only the set of this season (zero or one row).' })
  @IsOptional()
  @IsMongoId()
  seasonId?: string;
}
