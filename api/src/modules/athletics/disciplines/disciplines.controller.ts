import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { RequirePermission } from '../../../common/decorators/permissions.decorator.js';
import { AuditEntity } from '../../../common/decorators/audit-entity.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { extractRequestContext } from '../../../common/utils/request-context.util.js';
import type { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface.js';
import { DisciplinesService } from './disciplines.service.js';
import { CreateDisciplineDto } from './dto/create-discipline.dto.js';
import { UpdateDisciplineDto } from './dto/update-discipline.dto.js';
import {
  CompetitionVisibilityDto,
  CreateCompetitionDto,
  DisciplineVisibilityDto,
  OrderDto,
  UpdateCompetitionDto,
} from './dto/competition.dto.js';
import { PublishingService } from '../../workflow/publishing/publishing.service.js';
import { EditorialStateDto } from '../../workflow/publishing/editorial-state.dto.js';
import { PublishEditorialDto, RestoreEditorialDto } from '../../workflow/publishing/editorial-actions.dto.js';

const ENTITY_TYPE = 'disciplines' as const;

/**
 * Implements: disciplines collection, Domain 3 (extended in Phase 1 Task 5).
 *
 * Three kinds of write, each under its own grant:
 *
 * - Content — the discipline's fields and its competitions — is a draft:
 *   `Update`, refused while a review holds it (`assertCanEdit`, checked at the
 *   write), and reaches the site only through the editorial routes below.
 * - The switches — visibility, availability in clubs, order, a competition's
 *   visibility — are operational: `Publish`, at once, no review, and allowed
 *   while a review runs (the About page's `PATCH :id/active` reasoning).
 * - Archive/Restore, as everywhere.
 *
 * Literal segments (`public`, `order`) are declared before `:id`.
 */
@ApiTags('disciplines')
@Controller('disciplines')
export class DisciplinesController {
  constructor(
    private readonly service: DisciplinesService,
    private readonly publishingService: PublishingService,
  ) {}

  @Post()
  @RequirePermission('disciplines', 'Create')
  create(@Body() dto: CreateDisciplineDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, new Types.ObjectId(user.userId));
  }

  /** The admin listing, in public order, with the operational switches. */
  @Get()
  @RequirePermission('disciplines', 'Read')
  findAll() {
    return this.service.findAll();
  }

  /** Every visible discipline with something Live, in order. */
  @Get('public')
  @Public()
  listPublic() {
    return this.service.listPublic();
  }

  /** One visible discipline by its published slug, or `null` — still 200 —
   *  when it is hidden, unpublished or unknown. */
  @Get('public/:slug')
  @Public()
  getPublicBySlug(@Param('slug') slug: string) {
    return this.service.getPublicBySlug(slug);
  }

  /** The public order: every live discipline's id, once, in order. */
  @Put('order')
  @RequirePermission('disciplines', 'Publish')
  setOrder(@Body() dto: OrderDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.setOrder(dto.ids, new Types.ObjectId(user.userId));
  }

  @Get(':id')
  @RequirePermission('disciplines', 'Read')
  findOne(@Param('id') id: string) {
    return this.service.findById(id);
  }

  /** Everything the dashboard's status panel draws. */
  @Get(':id/editorial-state')
  @RequirePermission('disciplines', 'Read')
  @ApiOkResponse({ type: EditorialStateDto })
  editorialState(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.publishingService.editorialState(ENTITY_TYPE, new Types.ObjectId(id), user);
  }

  /** Saves the discipline's own fields to the draft. */
  @Patch(':id')
  @RequirePermission('disciplines', 'Update')
  async update(@Param('id') id: string, @Body() dto: UpdateDisciplineDto, @CurrentUser() user: AuthenticatedUser) {
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.update(id, dto, new Types.ObjectId(user.userId));
  }

  /** Visibility and availability in clubs, at once, no review. */
  @Patch(':id/visibility')
  @RequirePermission('disciplines', 'Publish')
  setVisibility(@Param('id') id: string, @Body() dto: DisciplineVisibilityDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.setVisibility(id, dto, new Types.ObjectId(user.userId));
  }

  /** Appends a competition to the draft. */
  @Post(':id/competitions')
  @RequirePermission('disciplines', 'Update')
  async addCompetition(@Param('id') id: string, @Body() dto: CreateCompetitionDto, @CurrentUser() user: AuthenticatedUser) {
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.addCompetition(id, dto, new Types.ObjectId(user.userId));
  }

  /** Reorders the draft's competitions: every competition id, once. Declared
   *  before `:competitionId` routes so `order` is never read as an id. */
  @Put(':id/competitions/order')
  @RequirePermission('disciplines', 'Update')
  async reorderCompetitions(@Param('id') id: string, @Body() dto: OrderDto, @CurrentUser() user: AuthenticatedUser) {
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.reorderCompetitions(id, dto.ids, new Types.ObjectId(user.userId));
  }

  /** Changes one competition's fields in the draft, in place. */
  @Patch(':id/competitions/:competitionId')
  @RequirePermission('disciplines', 'Update')
  async updateCompetition(
    @Param('id') id: string,
    @Param('competitionId') competitionId: string,
    @Body() dto: UpdateCompetitionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.updateCompetition(id, competitionId, dto, new Types.ObjectId(user.userId));
  }

  /** Removes one competition from the draft. Audited as an Update of the
   *  discipline, which is not deleted (the albums `removePhoto` precedent). */
  @Delete(':id/competitions/:competitionId')
  @RequirePermission('disciplines', 'Update')
  @AuditEntity({ action: 'Update' })
  async removeCompetition(
    @Param('id') id: string,
    @Param('competitionId') competitionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.publishingService.assertCanEdit(ENTITY_TYPE, new Types.ObjectId(id), user);
    return this.service.removeCompetition(id, competitionId, new Types.ObjectId(user.userId));
  }

  /** Takes one competition off the site or puts it back, at once, no review. */
  @Patch(':id/competitions/:competitionId/visibility')
  @RequirePermission('disciplines', 'Publish')
  setCompetitionVisibility(
    @Param('id') id: string,
    @Param('competitionId') competitionId: string,
    @Body() dto: CompetitionVisibilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.setCompetitionVisibility(id, competitionId, dto.isVisible, new Types.ObjectId(user.userId));
  }

  /** Publishes with no review, only where the policy requires none. */
  @Post(':id/publish')
  @RequirePermission('disciplines', 'Publish')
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
  @RequirePermission('disciplines', 'Update')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.submit({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Publishes what a completed review approved. */
  @Post(':id/publish-approved')
  @RequirePermission('disciplines', 'Publish')
  publishApproved(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.publishApproved({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Copies a past revision back over the draft. Publishes nothing, and
   *  cannot change a switch: those are never frozen into a revision. */
  @Post(':id/restore')
  @RequirePermission('disciplines', 'Update')
  restore(
    @Param('id') id: string,
    @Body() dto: RestoreEditorialDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.publishingService.restore({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      revisionId: dto.revisionId,
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Refused with `disciplineInUse` while it holds competitions or people
   *  records point at it. */
  @Delete(':id')
  @RequirePermission('disciplines', 'Archive')
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.remove(id, new Types.ObjectId(user.userId));
  }

  /** See ADR-0120: not `:id/restore`, which is the revision restore. */
  @Post(':id/unarchive')
  @RequirePermission('disciplines', 'Restore')
  unarchive(@Param('id') id: string) {
    return this.service.unarchive(id);
  }
}
