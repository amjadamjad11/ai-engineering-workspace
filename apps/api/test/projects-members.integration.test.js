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
  ConflictException,
  ForbiddenException,
  NotFoundException,
} = require('@nestjs/common');
const {
  OrgMemberStatus,
  PrismaClient,
  ProjectRole,
  UserStatus,
} = require('@prisma/client');
const { ProjectMembersService } = require('../src/projects/project-members.service');
const { ProjectsService } = require('../src/projects/projects.service');
const { ProjectAccessPolicy } = require('../src/auth/policies/project-access.policy');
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg_proj_members_int_test_'));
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

    const [ownerRole, adminRole, memberRole] = await Promise.all([
      prisma.role.findFirst({ where: { name: 'OWNER', isSystemRole: true, organizationId: null } }),
      prisma.role.findFirst({ where: { name: 'ADMIN', isSystemRole: true, organizationId: null } }),
      prisma.role.findFirst({ where: { name: 'MEMBER', isSystemRole: true, organizationId: null } }),
    ]);

    const leadUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000001', email: 'lead@test.local', fullName: 'Lead User', status: UserStatus.ACTIVE },
    });
    const contribUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000002', email: 'contrib@test.local', fullName: 'Contrib User', status: UserStatus.ACTIVE },
    });
    const inactiveOrgUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000003', email: 'inactive@test.local', fullName: 'Inactive User', status: UserStatus.ACTIVE },
    });
    const adminUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000004', email: 'admin@test.local', fullName: 'Admin User', status: UserStatus.ACTIVE },
    });
    const outsiderUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000005', email: 'outsider@test.local', fullName: 'Outsider User', status: UserStatus.ACTIVE },
    });

    const orgA = await prisma.organization.create({
      data: { name: 'Org A', slug: 'org-a', createdById: leadUser.id },
    });
    const orgB = await prisma.organization.create({
      data: { name: 'Org B', slug: 'org-b', createdById: outsiderUser.id },
    });

    const omLead = await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: leadUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: contribUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: inactiveOrgUser.id, roleId: memberRole.id, status: OrgMemberStatus.INACTIVE },
    });
    const omAdmin = await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: adminUser.id, roleId: adminRole.id, status: OrgMemberStatus.ACTIVE },
    });
    await prisma.organizationMember.create({
      data: { organizationId: orgB.id, userId: outsiderUser.id, roleId: ownerRole.id, status: OrgMemberStatus.ACTIVE },
    });

    const ctxLead = { organizationId: orgA.id, organizationMemberId: omLead.id, roleId: memberRole.id, roleName: 'MEMBER', isSystemRole: true };
    const ctxAdmin = { organizationId: orgA.id, organizationMemberId: omAdmin.id, roleId: adminRole.id, roleName: 'ADMIN', isSystemRole: true };

    const projectsService = new ProjectsService(prisma);
    const membersService = new ProjectMembersService(prisma);
    const policy = new ProjectAccessPolicy(prisma);

    const project = await projectsService.create(leadUser.id, ctxLead, {
      name: 'Membership Project',
      slug: 'membership-project',
    });

    let passed = 0;

    // 1. Add member (default CONTRIBUTOR), list members, duplicate -> 409
    const added = await membersService.addMember(ctxLead, project.id, { userId: contribUser.id });
    assert.equal(added.projectRole, ProjectRole.CONTRIBUTOR);
    const listed = await membersService.listMembers(ctxLead, project.id);
    assert.equal(listed.length, 2);
    await assert.rejects(
      () => membersService.addMember(ctxLead, project.id, { userId: contribUser.id }),
      ConflictException,
    );
    passed += 1;

    // 2. Cross-org & inactive org member rejected
    await assert.rejects(
      () => membersService.addMember(ctxLead, project.id, { userId: outsiderUser.id }),
      BadRequestException,
    );
    await assert.rejects(
      () => membersService.addMember(ctxLead, project.id, { userId: inactiveOrgUser.id }),
      BadRequestException,
    );
    passed += 1;

    // 3. Authorization: projects:manage_all (ADMIN) allowed; CONTRIBUTOR denied (403)
    await policy.authorizeProjectAccess({
      userId: adminUser.id,
      orgContext: ctxAdmin,
      projectId: project.id,
      mode: 'MANAGE_MEMBERS',
    });
    await assert.rejects(
      () =>
        policy.authorizeProjectAccess({
          userId: contribUser.id,
          orgContext: { ...ctxLead, organizationMemberId: omLead.id },
          projectId: project.id,
          mode: 'MANAGE_MEMBERS',
        }),
      ForbiddenException,
    );
    passed += 1;

    // 4. Final-LEAD protection: cannot demote or remove last LEAD (409)
    await assert.rejects(
      () =>
        membersService.updateMemberRole(ctxLead, project.id, leadUser.id, {
          projectRole: ProjectRole.CONTRIBUTOR,
        }),
      ConflictException,
    );
    await assert.rejects(
      () => membersService.removeMember(ctxLead, project.id, leadUser.id),
      ConflictException,
    );
    passed += 1;

    // 5. Concurrent last-LEAD protection: promote contribUser to LEAD, then race two removals
    await membersService.updateMemberRole(ctxLead, project.id, contribUser.id, {
      projectRole: ProjectRole.LEAD,
    });
    const results = await Promise.allSettled([
      membersService.removeMember(ctxLead, project.id, leadUser.id),
      membersService.removeMember(ctxLead, project.id, contribUser.id),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0].reason instanceof ConflictException);

    const remainingLeads = await prisma.projectMember.count({
      where: { projectId: project.id, projectRole: ProjectRole.LEAD },
    });
    assert.equal(remainingLeads, 1);
    passed += 1;

    // 6. Concurrent last-LEAD demotion protection: 2 LEADs concurrently demoted to CONTRIBUTOR
    const demoteProject = await projectsService.create(leadUser.id, ctxLead, {
      name: 'Demote Race Project',
      slug: 'demote-race-project',
    });
    await membersService.addMember(ctxLead, demoteProject.id, {
      userId: contribUser.id,
      projectRole: ProjectRole.LEAD,
    });
    const demoteResults = await Promise.allSettled([
      membersService.updateMemberRole(ctxLead, demoteProject.id, leadUser.id, {
        projectRole: ProjectRole.CONTRIBUTOR,
      }),
      membersService.updateMemberRole(ctxLead, demoteProject.id, contribUser.id, {
        projectRole: ProjectRole.CONTRIBUTOR,
      }),
    ]);
    const demoteFulfilled = demoteResults.filter((r) => r.status === 'fulfilled');
    const demoteRejected = demoteResults.filter((r) => r.status === 'rejected');
    assert.equal(demoteFulfilled.length, 1);
    assert.equal(demoteRejected.length, 1);
    assert.ok(demoteRejected[0].reason instanceof ConflictException);
    const remainingDemoteLeads = await prisma.projectMember.count({
      where: { projectId: demoteProject.id, projectRole: ProjectRole.LEAD },
    });
    assert.equal(remainingDemoteLeads, 1);
    passed += 1;

    // 7. Removed member cannot pass ProjectTenantGuard (task execution)
    const removedUserId =
      results[0].status === 'fulfilled' ? leadUser.id : contribUser.id;
    const tenantGuard = new ProjectTenantGuard({ getAllAndOverride: () => false }, prisma);
    await assert.rejects(
      () =>
        tenantGuard.canActivate({
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({
            getRequest: () => ({
              user: { id: removedUserId },
              orgContext: ctxLead,
              params: { projectId: project.id },
            }),
          }),
        }),
      NotFoundException,
    );
    passed += 1;

    console.log(`projects-members.integration.test.js: ${passed}/7 tests passed`);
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
