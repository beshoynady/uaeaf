import { jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { REQUIRED_PERMISSION_KEY } from '../../common/decorators/permissions.decorator.js';
import type { RequiredPermission } from '../../common/decorators/permissions.decorator.js';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/jwt-payload.interface.js';
import type { AuditLogsService } from '../workflow/audit-logs/audit-logs.service.js';
import { AthleticsPageController } from './athletics-page/athletics-page.controller.js';
import { DisciplinesController } from './disciplines/disciplines.controller.js';
import { AgeCategorySetsController } from './age-category-sets/age-category-sets.controller.js';

// Every athletics route and the grant it needs (api-contracts.md). 'public' = no token.
// Switches (activation, visibility, order) need Publish, not Update.
const ROUTES = {
  athleticsPage: {
    controller: AthleticsPageController,
    handlers: {
      getDraft: 'Read',
      saveDraft: 'Update',
      getPublic: 'public',
      editorialState: 'Read',
      setActive: 'Publish',
      publish: 'Publish',
      submit: 'Update',
      publishApproved: 'Publish',
      restore: 'Update',
    },
  },
  disciplines: {
    controller: DisciplinesController,
    handlers: {
      create: 'Create',
      findAll: 'Read',
      listPublic: 'public',
      getPublicBySlug: 'public',
      setOrder: 'Publish',
      findOne: 'Read',
      editorialState: 'Read',
      update: 'Update',
      setVisibility: 'Publish',
      addCompetition: 'Update',
      reorderCompetitions: 'Update',
      updateCompetition: 'Update',
      removeCompetition: 'Update',
      setCompetitionVisibility: 'Publish',
      publish: 'Publish',
      submit: 'Update',
      publishApproved: 'Publish',
      restore: 'Update',
      remove: 'Archive',
      unarchive: 'Restore',
    },
  },
  ageCategorySets: {
    controller: AgeCategorySetsController,
    handlers: {
      create: 'Create',
      findAll: 'Read',
      getPublicCurrent: 'public',
      editorialState: 'Read',
      update: 'Update',
      publish: 'Publish',
      submit: 'Update',
      publishApproved: 'Publish',
      restore: 'Update',
      remove: 'Archive',
      unarchive: 'Restore',
    },
  },
} as const;

const ACTIONS = ['Read', 'Create', 'Update', 'Publish', 'Archive', 'Restore'] as const;

type Controller = { prototype: object };

const handlerOf = (controller: Controller, name: string) =>
  (controller.prototype as Record<string, (...args: unknown[]) => unknown>)[name];

const routeNames = (controller: Controller): string[] =>
  Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .filter((name) => Reflect.getMetadata(METHOD_METADATA, handlerOf(controller, name)) !== undefined);

const contextFor = (controller: Controller, name: string, user: AuthenticatedUser): ExecutionContext =>
  ({
    getHandler: () => handlerOf(controller, name),
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ user, params: {}, method: 'POST', url: '/athletics', headers: {} }),
    }),
  }) as unknown as ExecutionContext;

const userWith = (permissions: RequiredPermission[]): AuthenticatedUser => ({
  userId: '507f1f77bcf86cd799439011',
  roleIds: [],
  permissions,
});

const guard = () =>
  new PermissionsGuard(new Reflector(), { write: jest.fn() } as unknown as AuditLogsService);

describe.each(Object.entries(ROUTES))('%s routes', (resource, { controller, handlers }) => {
  const resourceType = resource as RequiredPermission['resourceType'];
  const table = Object.entries(handlers) as [string, string][];
  const guarded = table.filter(([, action]) => action !== 'public');
  const open = table.filter(([, action]) => action === 'public');

  // Named, so a new route without a row here fails instead of going unchecked.
  it('lists every route of the controller', () => {
    expect(routeNames(controller).sort()).toEqual(table.map(([name]) => name).sort());
  });

  it.each(guarded)('%s refuses a caller holding every grant except %s', async (name, action) => {
    const others = ACTIONS.filter((other) => other !== action).map((other) => ({
      resourceType,
      action: other,
    }));

    await expect(guard().canActivate(contextFor(controller, name, userWith(others)))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it.each(guarded)('%s lets in a caller holding %s', async (name, action) => {
    const user = userWith([{ resourceType, action: action as RequiredPermission['action'] }]);

    await expect(guard().canActivate(contextFor(controller, name, user))).resolves.toBe(true);
  });

  it.each(open)('%s is public and asks for no grant', (name) => {
    const handler = handlerOf(controller, name);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(REQUIRED_PERMISSION_KEY, handler)).toBeUndefined();
  });
});
