import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { RequirePermission } from '../../../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../common/decorators/public.decorator.js';
import { extractRequestContext } from '../../../common/utils/request-context.util.js';
import type { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface.js';
import { ToggleActiveDto } from '../../../common/dto/toggle-active.dto.js';
import { AthleticsPageService } from './athletics-page.service.js';
import { UpdateAthleticsPageDto } from './dto/update-athletics-page.dto.js';
import { PublishingService } from '../../workflow/publishing/publishing.service.js';
import { EditorialStateDto } from '../../workflow/publishing/editorial-state.dto.js';
import { PublishEditorialDto, RestoreEditorialDto } from '../../workflow/publishing/editorial-actions.dto.js';

const ENTITY_TYPE = 'athleticsPage' as const;

/**
 * Implements: `athleticsPage` collection, Domain 3 — Athletics (Phase 1,
 * Task 8). The editorial routes are the About page's, on this entity type.
 * `draft` and `public` are declared before every `:id` route.
 */
@ApiTags('athletics-page')
@Controller('athletics-page')
export class AthleticsPageController {
  constructor(
    private readonly service: AthleticsPageService,
    private readonly publishingService: PublishingService,
  ) {}

  /** The draft with its switch, or `null` before the first save. */
  @Get('draft')
  @RequirePermission('athleticsPage', 'Read')
  getDraft() {
    return this.service.getDraft();
  }

  /** Saves the draft; the first save creates the one row. */
  @Patch('draft')
  @RequirePermission('athleticsPage', 'Update')
  async saveDraft(@Body() dto: UpdateAthleticsPageDto, @CurrentUser() user: AuthenticatedUser) {
    // While a review is running the draft belongs to it. Asked at the save,
    // about the row as it is now (CLAUDE.md §31). Before the first save there
    // is no row and so no review to collide with.
    const id = await this.service.draftId();
    if (id) {
      await this.publishingService.assertCanEdit(ENTITY_TYPE, id, user);
    }
    return this.service.saveDraft(dto, new Types.ObjectId(user.userId));
  }

  /** `{ isActive: false }` while switched off; `null` while on but never
   *  published; otherwise the published page. */
  @Get('public')
  @Public()
  getPublic() {
    return this.service.getPublic();
  }

  @Get(':id/editorial-state')
  @RequirePermission('athleticsPage', 'Read')
  @ApiOkResponse({ type: EditorialStateDto })
  editorialState(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.publishingService.editorialState(ENTITY_TYPE, new Types.ObjectId(id), user);
  }

  /** Switches the finished page on or off, at once, outside the review
   *  cycle, under Publish; allowed while a review holds the draft (the About
   *  page's `PATCH :id/active`). */
  @Patch(':id/active')
  @RequirePermission('athleticsPage', 'Publish')
  setActive(@Param('id') id: string, @Body() dto: ToggleActiveDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.setActive(id, dto.isActive, new Types.ObjectId(user.userId));
  }

  @Post(':id/publish')
  @RequirePermission('athleticsPage', 'Publish')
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

  @Post(':id/submit')
  @RequirePermission('athleticsPage', 'Update')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.submit({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  @Post(':id/publish-approved')
  @RequirePermission('athleticsPage', 'Publish')
  publishApproved(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.publishingService.publishApproved({
      entityType: ENTITY_TYPE,
      entityId: new Types.ObjectId(id),
      actor: user,
      context: extractRequestContext(req),
    });
  }

  /** Copies a past revision over the draft. Publishes nothing, and cannot
   *  change `isActive`: the switch is never frozen into a revision. */
  @Post(':id/restore')
  @RequirePermission('athleticsPage', 'Update')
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
}
