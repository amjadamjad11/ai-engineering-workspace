'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const { ForbiddenException, NotFoundException } = require('@nestjs/common');
const { ProjectRole, ProjectStatus } = require('@prisma/client');
const { TaskCommentsService } = require('../src/task-comments/task-comments.service');

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const PROJECT_ID = '22222222-2222-4222-8222-222222222222';
const TASK_ID = '33333333-3333-4333-8333-333333333333';
const AUTHOR_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_USER_ID = '55555555-5555-4555-8555-555555555555';
const COMMENT_ID = '66666666-6666-4666-8666-666666666666';

const leadCtx = {
  projectId: PROJECT_ID,
  organizationId: ORG_ID,
  projectMemberId: '77777777-7777-4777-8777-777777777777',
  projectRole: ProjectRole.LEAD,
};
const contribCtx = { ...leadCtx, projectRole: ProjectRole.CONTRIBUTOR };
const viewerCtx = { ...leadCtx, projectRole: ProjectRole.VIEWER };

function makeComment(overrides = {}) {
  return {
    id: COMMENT_ID,
    taskId: TASK_ID,
    authorId: AUTHOR_ID,
    content: 'Initial comment',
    isAiGenerated: false,
    createdAt: new Date('2026-12-21T00:00:00Z'),
    updatedAt: new Date('2026-12-21T00:00:00Z'),
    author: {
      id: AUTHOR_ID,
      fullName: 'Author User',
      displayName: 'Author',
      avatarUrl: null,
    },
    ...overrides,
  };
}

async function run() {
  let passed = 0;

  // 1. list: pagination, ordering, null author, missing task -> 404
  {
    let capturedOrderBy = null;
    const svc = new TaskCommentsService({
      task: { findFirst: async () => ({ id: TASK_ID }) },
      taskComment: {
        findMany: async ({ orderBy }) => {
          capturedOrderBy = orderBy;
          return [makeComment({ authorId: null, author: null })];
        },
        count: async () => 1,
      },
    });
    const res = await svc.list(viewerCtx, TASK_ID, {});
    assert.equal(res.total, 1);
    assert.equal(res.limit, 50);
    assert.equal(res.offset, 0);
    assert.equal(res.items[0].author, null);
    assert.deepEqual(capturedOrderBy, [{ createdAt: 'asc' }, { id: 'asc' }]);

    const missingSvc = new TaskCommentsService({
      task: { findFirst: async () => null },
    });
    await assert.rejects(
      () => missingSvc.list(viewerCtx, TASK_ID, {}),
      NotFoundException,
    );
    passed += 1;
  }

  // 2. create: VIEWER denied, ARCHIVED denied, authorId & isAiGenerated: false enforced
  {
    let createdData = null;
    const svc = new TaskCommentsService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: { findFirst: async () => ({ id: TASK_ID }) },
          taskComment: {
            create: async ({ data }) => {
              createdData = data;
              return makeComment(data);
            },
          },
        }),
    });
    const created = await svc.create(AUTHOR_ID, contribCtx, TASK_ID, {
      content: 'Hello',
    });
    assert.equal(createdData.authorId, AUTHOR_ID);
    assert.equal(createdData.isAiGenerated, false);
    assert.equal(created.content, 'Hello');

    await assert.rejects(
      () => svc.create(AUTHOR_ID, viewerCtx, TASK_ID, { content: 'Nope' }),
      ForbiddenException,
    );

    const archivedSvc = new TaskCommentsService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ARCHIVED }],
        }),
    });
    await assert.rejects(
      () => archivedSvc.create(AUTHOR_ID, leadCtx, TASK_ID, { content: 'Archived' }),
      ForbiddenException,
    );
    passed += 1;
  }

  // 3. update: author allowed, non-author (even LEAD) denied, VIEWER denied
  {
    const svc = new TaskCommentsService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: { findFirst: async () => ({ id: TASK_ID }) },
          taskComment: {
            findFirst: async () => ({ id: COMMENT_ID, authorId: AUTHOR_ID }),
            update: async ({ data }) => makeComment({ content: data.content }),
          },
        }),
    });

    const updated = await svc.update(AUTHOR_ID, contribCtx, TASK_ID, COMMENT_ID, {
      content: 'Edited',
    });
    assert.equal(updated.content, 'Edited');

    await assert.rejects(
      () =>
        svc.update(OTHER_USER_ID, leadCtx, TASK_ID, COMMENT_ID, {
          content: 'Lead override',
        }),
      ForbiddenException,
    );
    await assert.rejects(
      () =>
        svc.update(AUTHOR_ID, viewerCtx, TASK_ID, COMMENT_ID, {
          content: 'Viewer edit',
        }),
      ForbiddenException,
    );
    passed += 1;
  }

  // 4. remove: author allowed, LEAD moderation allowed, non-author CONTRIBUTOR denied, VIEWER denied
  {
    let deletedId = null;
    const svc = new TaskCommentsService({
      $transaction: async (fn) =>
        fn({
          $queryRaw: async () => [{ id: PROJECT_ID, status: ProjectStatus.ACTIVE }],
          task: { findFirst: async () => ({ id: TASK_ID }) },
          taskComment: {
            findFirst: async () => ({ id: COMMENT_ID, authorId: AUTHOR_ID }),
            delete: async ({ where }) => {
              deletedId = where.id;
            },
          },
        }),
    });

    await svc.remove(AUTHOR_ID, contribCtx, TASK_ID, COMMENT_ID);
    assert.equal(deletedId, COMMENT_ID);

    deletedId = null;
    await svc.remove(OTHER_USER_ID, leadCtx, TASK_ID, COMMENT_ID);
    assert.equal(deletedId, COMMENT_ID);

    await assert.rejects(
      () => svc.remove(OTHER_USER_ID, contribCtx, TASK_ID, COMMENT_ID),
      ForbiddenException,
    );
    await assert.rejects(
      () => svc.remove(AUTHOR_ID, viewerCtx, TASK_ID, COMMENT_ID),
      ForbiddenException,
    );
    passed += 1;
  }

  console.log(`task-comments.service.test.js: ${passed}/4 tests passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
