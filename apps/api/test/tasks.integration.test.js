'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} = require('@nestjs/common');
const {
  OrgMemberStatus,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  UserStatus,
} = require('@prisma/client');
const { TasksService } = require('../src/tasks/tasks.service');
const { ProjectsService } = require('../src/projects/projects.service');
const { ProjectMembersService } = require('../src/projects/project-members.service');
const { ProjectTenantGuard } = require('../src/auth/guards/project-tenant.guard');
const { seedRbac } = require('../prisma/seed');

const API_DIR = path.resolve(__dirname, '..');
const MIGRATION_SQL_PATH = path.join(
  API_DIR,
  'prisma',
  'migrations',
  '20261107120000_init',
  'migration.sql',
);
const PG_BIN_DIR = process.env.PG_BIN_DIR || 'C:\\Program Files\\PostgreSQL\\18\\bin';
const INITDB_EXE = path.join(PG_BIN_DIR, 'initdb.exe');
const PG_CTL_EXE = path.join(PG_BIN_DIR, 'pg_ctl.exe');
const PSQL_EXE = path.join(PG_BIN_DIR, 'psql.exe');
const PG_ISREADY_EXE = path.join(PG_BIN_DIR, 'pg_isready.exe');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForPostgresReady(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      execFileSync(PG_ISREADY_EXE, ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres'], {
        stdio: 'ignore',
      });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error(`PostgreSQL did not become ready on port ${port} within ${timeoutMs}ms`);
}

function runStage(exe, args, options = {}) {
  execFileSync(exe, args, {
    stdio: options.stdio || 'pipe',
    timeout: options.timeoutMs || 30000,
    encoding: 'utf8',
  });
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg_tasks_int_test_'));
  const dataDir = path.join(tmpDir, 'data');
  const logFile = path.join(tmpDir, 'postgres.log');
  const port = await getFreePort();
  const dbUrl = `postgresql://postgres@127.0.0.1:${port}/postgres?schema=public`;
  let pgStarted = false;
  let prisma = null;

  try {
    runStage(INITDB_EXE, ['-D', dataDir, '-U', 'postgres', '-A', 'trust', '--encoding=UTF8', '--locale=C']);
    const pgProc = spawn(
      PG_CTL_EXE,
      ['-D', dataDir, '-l', logFile, '-o', `-p ${port} -k "${tmpDir}" -c listen_addresses=127.0.0.1`, 'start'],
      { stdio: 'ignore', detached: false },
    );
    await new Promise((resolve, reject) => {
      pgProc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`pg_ctl start exited ${code}`))));
    });
    pgStarted = true;

    await waitForPostgresReady(port);
    runStage(PSQL_EXE, ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', 'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;']);
    runStage(PSQL_EXE, ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-f', MIGRATION_SQL_PATH]);

    prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    await prisma.$connect();
    await seedRbac(prisma);

    const [adminRole, memberRole] = await Promise.all([
      prisma.role.findFirst({ where: { name: 'ADMIN', isSystemRole: true, organizationId: null } }),
      prisma.role.findFirst({ where: { name: 'MEMBER', isSystemRole: true, organizationId: null } }),
    ]);

    const leadUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000001', email: 'lead@test.local', fullName: 'Lead User', status: UserStatus.ACTIVE },
    });
    const contribUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000002', email: 'contrib@test.local', fullName: 'Contrib User', status: UserStatus.ACTIVE },
    });
    const viewerUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000003', email: 'viewer@test.local', fullName: 'Viewer User', status: UserStatus.ACTIVE },
    });
    const adminNonMember = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000004', email: 'admin@test.local', fullName: 'Admin User', status: UserStatus.ACTIVE },
    });

    const org = await prisma.organization.create({
      data: { name: 'Task Org', slug: 'task-org', createdById: leadUser.id },
    });

    const omLead = await prisma.organizationMember.create({
      data: { organizationId: org.id, userId: leadUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    await prisma.organizationMember.create({
      data: { organizationId: org.id, userId: contribUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    await prisma.organizationMember.create({
      data: { organizationId: org.id, userId: viewerUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    const omAdmin = await prisma.organizationMember.create({
      data: { organizationId: org.id, userId: adminNonMember.id, roleId: adminRole.id, status: OrgMemberStatus.ACTIVE },
    });

    const orgCtxLead = { organizationId: org.id, organizationMemberId: omLead.id, roleId: memberRole.id, roleName: 'MEMBER', isSystemRole: true };
    const orgCtxAdmin = { organizationId: org.id, organizationMemberId: omAdmin.id, roleId: adminRole.id, roleName: 'ADMIN', isSystemRole: true };

    const projectsService = new ProjectsService(prisma);
    const membersService = new ProjectMembersService(prisma);
    const tasksService = new TasksService(prisma);

    const projectA = await projectsService.create(leadUser.id, orgCtxLead, { name: 'Proj A', slug: 'proj-a' });
    const projectB = await projectsService.create(leadUser.id, orgCtxLead, { name: 'Proj B', slug: 'proj-b' });

    const pmLead = await prisma.projectMember.findUnique({
      where: { uq_project_user: { projectId: projectA.id, userId: leadUser.id } },
    });
    const pmContrib = await membersService.addMember(orgCtxLead, projectA.id, { userId: contribUser.id, projectRole: ProjectRole.CONTRIBUTOR });
    const pmViewer = await membersService.addMember(orgCtxLead, projectA.id, { userId: viewerUser.id, projectRole: ProjectRole.VIEWER });

    const ctxLead = { projectId: projectA.id, organizationId: org.id, projectMemberId: pmLead.id, projectRole: ProjectRole.LEAD };
    const ctxContrib = { projectId: projectA.id, organizationId: org.id, projectMemberId: pmContrib.id, projectRole: ProjectRole.CONTRIBUTOR };
    const ctxViewer = { projectId: projectA.id, organizationId: org.id, projectMemberId: pmViewer.id, projectRole: ProjectRole.VIEWER };

    let passed = 0;

    // 1. Concurrent task creation produces unique sequential taskNumbers
    const concurrentTasks = await Promise.all([
      tasksService.create(leadUser.id, ctxLead, { title: 'Task A' }),
      tasksService.create(contribUser.id, ctxContrib, { title: 'Task B', priority: TaskPriority.HIGH }),
      tasksService.create(leadUser.id, ctxLead, { title: 'Task C' }),
    ]);
    const numbers = concurrentTasks.map((t) => t.taskNumber).sort((a, b) => a - b);
    assert.deepEqual(numbers, [1, 2, 3]);
    passed += 1;

    // 2. VIEWER read-only, CONTRIBUTOR create/update (no delete), LEAD full access
    const list = await tasksService.findAll(ctxViewer, {});
    assert.equal(list.total, 3);
    await assert.rejects(() => tasksService.create(viewerUser.id, ctxViewer, { title: 'X' }), ForbiddenException);
    await assert.rejects(() => tasksService.delete(ctxContrib, concurrentTasks[0].id), ForbiddenException);
    passed += 1;

    // 3. ProjectTenantGuard blocks org-wide ADMIN without ProjectMember (404)
    const tenantGuard = new ProjectTenantGuard({ getAllAndOverride: () => false }, prisma);
    await assert.rejects(
      () =>
        tenantGuard.canActivate({
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({
            getRequest: () => ({
              user: { id: adminNonMember.id },
              orgContext: orgCtxAdmin,
              params: { projectId: projectA.id },
            }),
          }),
        }),
      NotFoundException,
    );
    passed += 1;

    // 4. Assignment to active member, cross-project rejection, and member removal -> assigneeMemberId = NULL
    const assigned = await tasksService.update(ctxContrib, concurrentTasks[0].id, {
      assigneeMemberId: pmContrib.id,
      status: TaskStatus.IN_PROGRESS,
    });
    assert.equal(assigned.assigneeMemberId, pmContrib.id);

    const pmProjectB = await prisma.projectMember.findUnique({
      where: { uq_project_user: { projectId: projectB.id, userId: leadUser.id } },
    });
    await assert.rejects(
      () => tasksService.update(ctxLead, concurrentTasks[0].id, { assigneeMemberId: pmProjectB.id }),
      BadRequestException,
    );

    await membersService.removeMember(orgCtxLead, projectA.id, contribUser.id);
    const afterRemoval = await tasksService.findOne(ctxLead, concurrentTasks[0].id);
    assert.equal(afterRemoval.assigneeMemberId, null);
    passed += 1;

    // 5. Archived project: readable, mutations blocked (403); LEAD delete on active project
    await tasksService.delete(ctxLead, concurrentTasks[2].id);
    await assert.rejects(() => tasksService.findOne(ctxLead, concurrentTasks[2].id), NotFoundException);

    await prisma.project.update({ where: { id: projectA.id }, data: { status: ProjectStatus.ARCHIVED } });
    const archivedRead = await tasksService.findOne(ctxViewer, concurrentTasks[0].id);
    assert.equal(archivedRead.id, concurrentTasks[0].id);
    await assert.rejects(() => tasksService.create(leadUser.id, ctxLead, { title: 'Blocked' }), ForbiddenException);
    await assert.rejects(() => tasksService.update(ctxLead, concurrentTasks[0].id, { title: 'Blocked' }), ForbiddenException);
    await assert.rejects(() => tasksService.delete(ctxLead, concurrentTasks[0].id), ForbiddenException);
    passed += 1;

    console.log(`tasks.integration.test.js: ${passed}/5 tests passed`);
  } finally {
    if (prisma) {
      await prisma.$disconnect();
    }
    if (pgStarted) {
      try {
        execFileSync(PG_CTL_EXE, ['-D', dataDir, 'stop', '-m', 'fast'], { stdio: 'ignore' });
      } catch {}
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
