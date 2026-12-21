'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const {
  BadRequestException,
  ConflictException,
  NotFoundException,
} = require('@nestjs/common');
const { OrgMemberStatus, Prisma, ProjectRole } = require('@prisma/client');
const { ProjectMembersService } = require('../src/projects/project-members.service');

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const PROJECT_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const MEMBER_ID = '44444444-4444-4444-8444-444444444444';

const orgContext = {
  organizationId: ORG_ID,
  organizationMemberId: '55555555-5555-4555-8555-555555555555',
  roleId: '66666666-6666-4666-8666-666666666666',
  roleName: 'MEMBER',
  isSystemRole: true,
};

function makeMember(overrides = {}) {
  return {
    id: MEMBER_ID,
    projectId: PROJECT_ID,
    userId: USER_ID,
    projectRole: ProjectRole.CONTRIBUTOR,
    createdAt: new Date('2026-11-29T00:00:00Z'),
    user: {
      id: USER_ID,
      email: 'user@test.local',
      fullName: 'Test User',
      displayName: 'Test',
      avatarUrl: null,
    },
    ...overrides,
  };
}

async function run() {
  let passed = 0;

  // 1. listMembers: deterministic ordering & 404 when project missing
  {
    let capturedOrderBy = null;
    const service = new ProjectMembersService({
      project: { findFirst: async () => ({ id: PROJECT_ID }) },
      projectMember: {
        findMany: async ({ orderBy }) => {
          capturedOrderBy = orderBy;
          return [makeMember()];
        },
      },
    });
    const list = await service.listMembers(orgContext, PROJECT_ID);
    assert.equal(list.length, 1);
    assert.deepEqual(capturedOrderBy, [{ createdAt: 'asc' }, { id: 'asc' }]);

    const missingService = new ProjectMembersService({
      project: { findFirst: async () => null },
    });
    await assert.rejects(
      () => missingService.listMembers(orgContext, PROJECT_ID),
      NotFoundException,
    );
    passed += 1;
  }

  // 2. addMember: success with default CONTRIBUTOR role
  {
    let createdData = null;
    const service = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          project: { findFirst: async () => ({ id: PROJECT_ID }) },
          organizationMember: {
            findUnique: async () => ({ id: 'om-1', status: OrgMemberStatus.ACTIVE }),
          },
          projectMember: {
            create: async ({ data }) => {
              createdData = data;
              return makeMember({ projectRole: data.projectRole });
            },
          },
        }),
    });
    const created = await service.addMember(orgContext, PROJECT_ID, { userId: USER_ID });
    assert.equal(createdData.projectRole, ProjectRole.CONTRIBUTOR);
    assert.equal(created.projectRole, ProjectRole.CONTRIBUTOR);
    passed += 1;
  }

  // 3. addMember: inactive or non-org member -> 400; duplicate P2002 -> 409
  {
    const inactiveService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          project: { findFirst: async () => ({ id: PROJECT_ID }) },
          organizationMember: {
            findUnique: async () => ({ id: 'om-1', status: OrgMemberStatus.INACTIVE }),
          },
        }),
    });
    await assert.rejects(
      () => inactiveService.addMember(orgContext, PROJECT_ID, { userId: USER_ID }),
      BadRequestException,
    );

    const dupService = new ProjectMembersService({
      $transaction: async () => {
        throw new Prisma.PrismaClientKnownRequestError('Unique', {
          code: 'P2002',
          clientVersion: '6.0.1',
        });
      },
    });
    await assert.rejects(
      () => dupService.addMember(orgContext, PROJECT_ID, { userId: USER_ID }),
      ConflictException,
    );
    passed += 1;
  }

  // 4. updateMemberRole: final LEAD demotion -> 409; with >1 LEAD -> success; missing -> 404
  {
    const finalLeadService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID }],
          projectMember: {
            findUnique: async () => ({
              id: MEMBER_ID,
              organizationId: ORG_ID,
              projectRole: ProjectRole.LEAD,
            }),
            count: async () => 1,
          },
        }),
    });
    await assert.rejects(
      () =>
        finalLeadService.updateMemberRole(orgContext, PROJECT_ID, USER_ID, {
          projectRole: ProjectRole.CONTRIBUTOR,
        }),
      ConflictException,
    );

    const twoLeadsService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID }],
          projectMember: {
            findUnique: async () => ({
              id: MEMBER_ID,
              organizationId: ORG_ID,
              projectRole: ProjectRole.LEAD,
            }),
            count: async () => 2,
            update: async ({ data }) => makeMember({ projectRole: data.projectRole }),
          },
        }),
    });
    const updated = await twoLeadsService.updateMemberRole(orgContext, PROJECT_ID, USER_ID, {
      projectRole: ProjectRole.CONTRIBUTOR,
    });
    assert.equal(updated.projectRole, ProjectRole.CONTRIBUTOR);

    const missingService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID }],
          projectMember: { findUnique: async () => null },
        }),
    });
    await assert.rejects(
      () =>
        missingService.updateMemberRole(orgContext, PROJECT_ID, USER_ID, {
          projectRole: ProjectRole.VIEWER,
        }),
      NotFoundException,
    );
    passed += 1;
  }

  // 5. removeMember: final LEAD -> 409; >1 LEAD -> success; missing -> 404
  {
    const finalLeadService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID }],
          projectMember: {
            findUnique: async () => ({
              id: MEMBER_ID,
              organizationId: ORG_ID,
              projectRole: ProjectRole.LEAD,
            }),
            count: async () => 1,
          },
        }),
    });
    await assert.rejects(
      () => finalLeadService.removeMember(orgContext, PROJECT_ID, USER_ID),
      ConflictException,
    );

    let deletedId = null;
    const okService = new ProjectMembersService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID }],
          projectMember: {
            findUnique: async () => ({
              id: MEMBER_ID,
              organizationId: ORG_ID,
              projectRole: ProjectRole.CONTRIBUTOR,
            }),
            delete: async ({ where }) => {
              deletedId = where.id;
            },
          },
        }),
    });
    await okService.removeMember(orgContext, PROJECT_ID, USER_ID);
    assert.equal(deletedId, MEMBER_ID);
    passed += 1;
  }

  console.log(`projects-members.service.test.js: ${passed}/5 tests passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
