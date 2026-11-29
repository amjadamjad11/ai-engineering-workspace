'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} = require('@nestjs/common');
const { Prisma, ProjectRole, OrgMemberStatus } = require('@prisma/client');
const { ProjectsService } = require('../src/projects/projects.service');

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ORG_MEMBER_ID = '33333333-3333-4333-8333-333333333333';
const PROJECT_ID = '44444444-4444-4444-8444-444444444444';

const orgContext = {
  organizationId: ORG_ID,
  organizationMemberId: ORG_MEMBER_ID,
  roleId: '55555555-5555-4555-8555-555555555555',
  roleName: 'MEMBER',
  isSystemRole: true,
};

function makeProject(overrides = {}) {
  return {
    id: PROJECT_ID,
    organizationId: ORG_ID,
    name: 'Core API',
    slug: 'core-api',
    description: 'Backend service',
    status: 'PLANNING',
    createdById: USER_ID,
    createdAt: new Date('2026-11-29T00:00:00Z'),
    updatedAt: new Date('2026-11-29T00:00:00Z'),
    ...overrides,
  };
}

async function run() {
  let passed = 0;

  // 1. create: transactional project + LEAD membership
  {
    let createdProjectData = null;
    let createdMemberData = null;
    const prisma = {
      $transaction: async (fn) =>
        fn({
          project: {
            create: async ({ data }) => {
              createdProjectData = data;
              return makeProject({
                name: data.name,
                slug: data.slug,
                description: data.description,
              });
            },
          },
          projectMember: {
            create: async ({ data }) => {
              createdMemberData = data;
              return { id: 'pm-1', ...data };
            },
          },
        }),
    };
    const service = new ProjectsService(prisma);
    const result = await service.create(USER_ID, orgContext, {
      name: 'Core API',
      slug: 'core-api',
      description: 'Backend service',
    });

    assert.equal(result.id, PROJECT_ID);
    assert.equal(createdProjectData.organizationId, ORG_ID);
    assert.equal(createdProjectData.createdById, USER_ID);
    assert.equal(createdMemberData.projectId, PROJECT_ID);
    assert.equal(createdMemberData.userId, USER_ID);
    assert.equal(createdMemberData.organizationId, ORG_ID);
    assert.equal(createdMemberData.projectRole, ProjectRole.LEAD);
    passed += 1;
  }

  // 2. create: P2002 -> 409 ConflictException
  {
    const prisma = {
      $transaction: async () => {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.0.1',
        });
      },
    };
    const service = new ProjectsService(prisma);
    await assert.rejects(
      () =>
        service.create(USER_ID, orgContext, {
          name: 'Core API',
          slug: 'core-api',
        }),
      ConflictException,
    );
    passed += 1;
  }

  // 3. create: membership insertion failure propagates (transaction rollback)
  {
    const prisma = {
      $transaction: async (fn) =>
        fn({
          project: {
            create: async () => makeProject(),
          },
          projectMember: {
            create: async () => {
              throw new Error('FK violation');
            },
          },
        }),
    };
    const service = new ProjectsService(prisma);
    await assert.rejects(
      () =>
        service.create(USER_ID, orgContext, {
          name: 'Core API',
          slug: 'core-api',
        }),
      /FK violation/,
    );
    passed += 1;
  }

  // 4. findAll: explicit member (no org-wide permissions) filters by members.some.userId
  {
    let capturedWhere = null;
    const prisma = {
      organizationMember: {
        findUnique: async () => ({
          id: ORG_MEMBER_ID,
          status: OrgMemberStatus.ACTIVE,
          role: {
            isSystemRole: true,
            organizationId: null,
            permissions: [],
          },
        }),
      },
      project: {
        findMany: async ({ where }) => {
          capturedWhere = where;
          return [makeProject()];
        },
      },
    };
    const service = new ProjectsService(prisma);
    const list = await service.findAll(USER_ID, orgContext);

    assert.equal(list.length, 1);
    assert.equal(capturedWhere.organizationId, ORG_ID);
    assert.equal(capturedWhere.deletedAt, null);
    assert.deepEqual(capturedWhere.members, { some: { userId: USER_ID } });
    passed += 1;
  }

  // 5. findAll: projects:read_all omits members filter
  {
    let capturedWhere = null;
    const prisma = {
      organizationMember: {
        findUnique: async () => ({
          id: ORG_MEMBER_ID,
          status: OrgMemberStatus.ACTIVE,
          role: {
            isSystemRole: true,
            organizationId: null,
            permissions: [{ permission: { code: 'projects:read_all' } }],
          },
        }),
      },
      project: {
        findMany: async ({ where }) => {
          capturedWhere = where;
          return [makeProject()];
        },
      },
    };
    const service = new ProjectsService(prisma);
    const list = await service.findAll(USER_ID, orgContext);

    assert.equal(list.length, 1);
    assert.equal(capturedWhere.members, undefined);
    passed += 1;
  }

  // 6. findAll: projects:manage_all omits members filter
  {
    let capturedWhere = null;
    const prisma = {
      organizationMember: {
        findUnique: async () => ({
          id: ORG_MEMBER_ID,
          status: OrgMemberStatus.ACTIVE,
          role: {
            isSystemRole: true,
            organizationId: null,
            permissions: [{ permission: { code: 'projects:manage_all' } }],
          },
        }),
      },
      project: {
        findMany: async ({ where }) => {
          capturedWhere = where;
          return [makeProject()];
        },
      },
    };
    const service = new ProjectsService(prisma);
    await service.findAll(USER_ID, orgContext);

    assert.equal(capturedWhere.members, undefined);
    passed += 1;
  }

  // 7. findAll: inactive orgMember throws ForbiddenException
  {
    const prisma = {
      organizationMember: {
        findUnique: async () => ({
          id: ORG_MEMBER_ID,
          status: OrgMemberStatus.INACTIVE,
          role: { isSystemRole: true, organizationId: null, permissions: [] },
        }),
      },
    };
    const service = new ProjectsService(prisma);
    await assert.rejects(
      () => service.findAll(USER_ID, orgContext),
      ForbiddenException,
    );
    passed += 1;
  }

  // 8. findOne: found & not found -> 404
  {
    const prismaFound = {
      project: { findFirst: async () => makeProject() },
    };
    const serviceFound = new ProjectsService(prismaFound);
    const found = await serviceFound.findOne(orgContext, PROJECT_ID);
    assert.equal(found.id, PROJECT_ID);

    const prismaMissing = {
      project: { findFirst: async () => null },
    };
    const serviceMissing = new ProjectsService(prismaMissing);
    await assert.rejects(
      () => serviceMissing.findOne(orgContext, PROJECT_ID),
      NotFoundException,
    );
    passed += 1;
  }

  // 9. update: empty DTO -> 400, deleted project -> 404, valid update -> updated
  {
    const serviceEmpty = new ProjectsService({});
    await assert.rejects(
      () => serviceEmpty.update(orgContext, PROJECT_ID, {}),
      BadRequestException,
    );

    const prismaDeleted = {
      project: { updateMany: async () => ({ count: 0 }) },
    };
    const serviceDeleted = new ProjectsService(prismaDeleted);
    await assert.rejects(
      () => serviceDeleted.update(orgContext, PROJECT_ID, { name: 'New Name' }),
      NotFoundException,
    );

    let capturedData = null;
    const prismaValid = {
      project: {
        updateMany: async ({ data }) => {
          capturedData = data;
          return { count: 1 };
        },
        findFirst: async () => makeProject({ name: 'New Name' }),
      },
    };
    const serviceValid = new ProjectsService(prismaValid);
    const updated = await serviceValid.update(orgContext, PROJECT_ID, {
      name: 'New Name',
    });
    assert.equal(updated.name, 'New Name');
    assert.deepEqual(capturedData, { name: 'New Name' });
    passed += 1;
  }

  // 10. softDelete: success & repeated deletion -> 404
  {
    const prismaOk = {
      project: { updateMany: async () => ({ count: 1 }) },
    };
    const serviceOk = new ProjectsService(prismaOk);
    await serviceOk.softDelete(orgContext, PROJECT_ID);

    const prismaAlreadyDeleted = {
      project: { updateMany: async () => ({ count: 0 }) },
    };
    const serviceAlreadyDeleted = new ProjectsService(prismaAlreadyDeleted);
    await assert.rejects(
      () => serviceAlreadyDeleted.softDelete(orgContext, PROJECT_ID),
      NotFoundException,
    );
    passed += 1;
  }

  console.log(`projects.service.test.js: ${passed}/10 tests passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
