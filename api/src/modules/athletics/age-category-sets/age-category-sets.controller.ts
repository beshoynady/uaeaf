import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { RequirePermission } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { extractRequestContext } from '../../../common/utils/request-context.util.js';
import type { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface.js';
import { AgeCategorySetsService } from './age-category-sets.service.js';
import { CreateAgeCategorySetDto, ListAgeCategorySetsQueryDto } from './dto/create-age-category-set.dto.js';
import { UpdateAgeCategorySetDto } from './dto/update-age-category-set.dto.js';
import { PublishingService } from '../../workflow/publishing/publishing.service.js';
import { EditorialStateDto } from '../../workflow/publishing/editorial-state.dto.js';
import { PublishEditorialDto, RestoreEditorialDto } from '../../workflow/publishing/editorial-actions.dto.js';

const ENTITY_TYPE = 'ageCategorySets' as const;

/**
 * Implements: `ageCategorySets` collection, Domain 3 — Athletics (Phase 1,
 * Task 3).
 *
 * The editorial routes are the About page's, on this entity type: saving is
 * not publishing, and publishing is its own grant.
 */
@ApiTags('age-category-sets')
@Controller('age-category-sets')
export class AgeCategorySetsController {
  constructor(
    private readonly service: AgeCategorySetsService,
    private readonly publishingService: PublishingService,
  ) {}

  /** Opens a season's draft, empty or copied from another season's set. */
  @Post()
  @RequirePermission('ageCategorySets', 'Create')
  create(@Body() dto: CreateAgeCategorySetDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, new Types.ObjectId(user.userId));
  }

  /** Every live set, or the one set of `seasonId`, as the dashboard edits it. */
  @Get()
  @RequirePermission('ageCategorySets', 'Read')
  findAll(@Query() query: ListAgeCategorySetsQueryDto) {
    return this.service.findAll(query.seasonId);
  }

  /** The current season's published categories, or `null` — still 200 — when
   *  no season is current or nothing of its set is Live. Declared ahead of
   *  every `:id` route so `public` is never read as an id. */
  @Get('public/current')
  @Public()
  getPublicCurrent() {
    return this.service.getPublicCurrent();
  }

  /** Everything the dashboard's status panel draws, including which actions
   *  this caller may take, computed on the server. */
  @Get(':id/editorial-state')
  @RequirePermission('ageCategorySets', 'Read')
  @ApiOkResponse({ type: EditorialStateDto })
  editorialState(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.publishingService.editorialState(ENTITY_TYPE, new Types.ObjectId(id), user);
  }

  /** Saves the whole draft. Never changes `publicationState` and never moves
   *  content to the public site. */
  @Patch(':id')
  @RequirePermission('ageCategorySets', 'Update')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateAgeCategorySetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // While a review is running the draft belongs to that review. Checked
    // here, at the save, not when the editor opened the form (CLAUDE.md §31).
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.update(id, dto, new Types.ObjectId(user.userId));
  }

  /** Publishes with no review, only where the policy requires none and the
   *  caller holds Publish. */
  @Post(':id/publish')
  @RequirePermission('ageCategorySets', 'Publish')
  publish(
    @Param('id') id: string,
    @Body() dto: PublishEditorialDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.publishingService.publishDirect({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      expectedUpdatedAt: new Date(dto.expectedUpdatedAt),
      context: extractRequestContext(req),
    });
  }

  /** Opens a review; the workflow definition comes from the policy. */
  @Post(':id/submit')
  @RequirePermission('ageCategorySets', 'Update')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.submit({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Publishes what a completed review approved — a separate act from
   *  approving it, and a separate grant from editing it. */
  @Post(':id/publish-approved')
  @RequirePermission('ageCategorySets', 'Publish')
  publishApproved(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.publishApproved({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Copies a past revision back over the draft. Publishes nothing. Refused
   *  first when the version would drop a code a competition still uses. */
  @Post(':id/restore')
  @RequirePermission('ageCategorySets', 'Update')
  async restore(
    @Param('id') id: string,
    @Body() dto: RestoreEditorialDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    await this.service.assertRestoreKeepsCodesInUse(id, dto.revisionId);
    return this.publishingService.restore({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      revisionId: dto.revisionId,
      actor: user,
      context: extractRequestContext(req),
    });
  }

  @Delete(':id')
  @RequirePermission('ageCategorySets', 'Archive')
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.remove(id, new Types.ObjectId(user.userId));
  }

  /** See ADR-0120: not `:id/restore`, which is the revision restore. */
  @Post(':id/unarchive')
  @RequirePermission('ageCategorySets', 'Restore')
  unarchive(@Param('id') id: string) {
    return this.service.unarchive(id);
  }
}
