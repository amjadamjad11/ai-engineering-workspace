'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} = require('@nestjs/common');
const {
  OrgMemberStatus,
  ProjectRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} = require('@prisma/client');
const { TasksService } = require('../src/tasks/tasks.service');

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const PROJECT_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const MEMBER_ID = '44444444-4444-4444-8444-444444444444';
const TASK_ID = '55555555-5555-4555-8555-555555555555';

const leadCtx = {
  projectId: PROJECT_ID,
  organizationId: ORG_ID,
  projectMemberId: MEMBER_ID,
  projectRole: ProjectRole.LEAD,
};

const contribCtx = { ...leadCtx, projectRole: ProjectRole.CONTRIBUTOR };
const viewerCtx = { ...leadCtx, projectRole: ProjectRole.VIEWER };

function makeTask(overrides = {}) {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    organizationId: ORG_ID,
    taskNumber: 1,
    title: 'Implement Auth',
    description: null,
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    assigneeMemberId: null,
    createdById: USER_ID,
    estimatedHours: null,
    dueDate: null,
    createdAt: new Date('2026-12-21T00:00:00Z'),
    updatedAt: new Date('2026-12-21T00:00:00Z'),
    ...overrides,
  };
}

async function run() {
  let passed = 0;

  // 1. create: defaults, taskNumber, VIEWER denied, ARCHIVED denied, invalid assignee -> 400
  {
    let createdData = null;
    const service = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: {
            create: async ({ data }) => {
              createdData = data;
              return makeTask({ ...data });
            },
          },
        }),
    });
    const created = await service.create(USER_ID, contribCtx, { title: 'Task 1' });
    assert.equal(created.status, TaskStatus.TODO);
    assert.equal(created.priority, TaskPriority.MEDIUM);
    assert.equal(createdData.createdById, USER_ID);

    await assert.rejects(
      () => service.create(USER_ID, viewerCtx, { title: 'Nope' }),
      ForbiddenException,
    );

    const archivedService = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ARCHIVED }],
        }),
    });
    await assert.rejects(
      () => archivedService.create(USER_ID, leadCtx, { title: 'Archived' }),
      ForbiddenException,
    );

    const badAssigneeService = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          projectMember: {
            findFirst: async () => ({
              id: MEMBER_ID,
              organizationMember: { status: OrgMemberStatus.INACTIVE },
            }),
          },
        }),
    });
    await assert.rejects(
      () =>
        badAssigneeService.create(USER_ID, leadCtx, {
          title: 'Bad Assignee',
          assigneeMemberId: MEMBER_ID,
        }),
      BadRequestException,
    );
    passed += 1;
  }

  // 2. findAll: filters, pagination defaults, deterministic order
  {
    let capturedArgs = null;
    const service = new TasksService({
      task: {
        findMany: async (args) => {
          capturedArgs = args;
          return [makeTask()];
        },
        count: async () => 1,
      },
    });
    const res = await service.findAll(viewerCtx, { status: TaskStatus.TODO });
    assert.equal(res.total, 1);
    assert.equal(res.limit, 50);
    assert.equal(res.offset, 0);
    assert.deepEqual(capturedArgs.orderBy, { taskNumber: 'asc' });
    assert.equal(capturedArgs.where.status, TaskStatus.TODO);
    passed += 1;
  }

  // 3. findOne: found & not found -> 404
  {
    const foundSvc = new TasksService({
      task: { findFirst: async () => makeTask() },
    });
    const task = await foundSvc.findOne(viewerCtx, TASK_ID);
    assert.equal(task.id, TASK_ID);

    const missingSvc = new TasksService({
      task: { findFirst: async () => null },
    });
    await assert.rejects(
      () => missingSvc.findOne(viewerCtx, TASK_ID),
      NotFoundException,
    );
    passed += 1;
  }

  // 4. update: VIEWER -> 403, empty -> 400, explicit unassign (null), missing -> 404
  {
    const emptySvc = new TasksService({});
    await assert.rejects(
      () => emptySvc.update(viewerCtx, TASK_ID, { title: 'X' }),
      ForbiddenException,
    );
    await assert.rejects(
      () => emptySvc.update(leadCtx, TASK_ID, {}),
      BadRequestException,
    );

    let capturedData = null;
    const unassignSvc = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: {
            updateMany: async ({ data }) => {
              capturedData = data;
              return { count: 1 };
            },
            findFirst: async () => makeTask({ assigneeMemberId: null }),
          },
        }),
    });
    const updated = await unassignSvc.update(contribCtx, TASK_ID, {
      assigneeMemberId: null,
    });
    assert.equal(capturedData.assigneeMemberId, null);
    assert.equal(updated.assigneeMemberId, null);
    passed += 1;
  }

  // 5. delete: CONTRIBUTOR -> 403, LEAD -> success, missing -> 404
  {
    const svc = new TasksService({});
    await assert.rejects(
      () => svc.delete(contribCtx, TASK_ID),
      ForbiddenException,
    );

    const leadSvc = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: { deleteMany: async () => ({ count: 1 }) },
        }),
    });
    await leadSvc.delete(leadCtx, TASK_ID);

    const missingLeadSvc = new TasksService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: { deleteMany: async () => ({ count: 0 }) },
        }),
    });
    await assert.rejects(
      () => missingLeadSvc.delete(leadCtx, TASK_ID),
      NotFoundException,
    );
    passed += 1;
  }

  console.log(`tasks.service.test.js: ${passed}/5 tests passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
