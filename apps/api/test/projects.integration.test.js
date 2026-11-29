'use strict';

require('ts-node/register');
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} = require('@nestjs/common');
const {
  OrgMemberStatus,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  UserStatus,
} = require('@prisma/client');
const { ProjectsService } = require('../src/projects/projects.service');
const { ProjectAccessPolicy } = require('../src/auth/policies/project-access.policy');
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg_projects_int_test_'));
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

    const ownerUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000001', email: 'owner@test.local', fullName: 'Owner User', status: UserStatus.ACTIVE },
    });
    const memberUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000002', email: 'member@test.local', fullName: 'Member User', status: UserStatus.ACTIVE },
    });
    const adminUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000003', email: 'admin@test.local', fullName: 'Admin User', status: UserStatus.ACTIVE },
    });
    const outsiderUser = await prisma.profile.create({
      data: { id: '10000000-0000-4000-8000-000000000004', email: 'outsider@test.local', fullName: 'Outsider User', status: UserStatus.ACTIVE },
    });

    const orgA = await prisma.organization.create({
      data: { name: 'Org A', slug: 'org-a', createdById: ownerUser.id },
    });
    const orgB = await prisma.organization.create({
      data: { name: 'Org B', slug: 'org-b', createdById: outsiderUser.id },
    });

    const orgAMemberOwner = await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: ownerUser.id, roleId: ownerRole.id, status: OrgMemberStatus.ACTIVE },
    });
    const orgAMemberRegular = await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: memberUser.id, roleId: memberRole.id, status: OrgMemberStatus.ACTIVE },
    });
    const orgAMemberAdmin = await prisma.organizationMember.create({
      data: { organizationId: orgA.id, userId: adminUser.id, roleId: adminRole.id, status: OrgMemberStatus.ACTIVE },
    });
    const orgBMemberOutsider = await prisma.organizationMember.create({
      data: { organizationId: orgB.id, userId: outsiderUser.id, roleId: ownerRole.id, status: OrgMemberStatus.ACTIVE },
    });

    const ctxOwnerA = { organizationId: orgA.id, organizationMemberId: orgAMemberOwner.id, roleId: ownerRole.id, roleName: 'OWNER', isSystemRole: true };
    const ctxMemberA = { organizationId: orgA.id, organizationMemberId: orgAMemberRegular.id, roleId: memberRole.id, roleName: 'MEMBER', isSystemRole: true };
    const ctxAdminA = { organizationId: orgA.id, organizationMemberId: orgAMemberAdmin.id, roleId: adminRole.id, roleName: 'ADMIN', isSystemRole: true };
    const ctxOutsiderB = { organizationId: orgB.id, organizationMemberId: orgBMemberOutsider.id, roleId: ownerRole.id, roleName: 'OWNER', isSystemRole: true };

    const service = new ProjectsService(prisma);
    const policy = new ProjectAccessPolicy(prisma);
    let passed = 0;

    // 1. Create project + creator LEAD membership
    const proj1 = await service.create(memberUser.id, ctxMemberA, {
      name: 'Alpha Project',
      slug: 'alpha-project',
      description: 'First project',
    });
    const pm1 = await prisma.projectMember.findUnique({
      where: { uq_project_user: { projectId: proj1.id, userId: memberUser.id } },
    });
    assert.equal(pm1.projectRole, ProjectRole.LEAD);
    passed += 1;

    // 2. Duplicate slug in same org -> 409; same slug in different org -> allowed
    await assert.rejects(
      () => service.create(ownerUser.id, ctxOwnerA, { name: 'Dup', slug: 'alpha-project' }),
      ConflictException,
    );
    const projOrgB = await service.create(outsiderUser.id, ctxOutsiderB, { name: 'Alpha B', slug: 'alpha-project' });
    assert.equal(projOrgB.organizationId, orgB.id);
    passed += 1;

    // 3. List visibility: explicit member vs non-member vs ADMIN/OWNER (projects:read_all / projects:manage_all)
    const proj2 = await service.create(ownerUser.id, ctxOwnerA, { name: 'Beta Project', slug: 'beta-project' });
    const memberList = await service.findAll(memberUser.id, ctxMemberA);
    assert.deepEqual(memberList.map((p) => p.id), [proj1.id]);

    const adminList = await service.findAll(adminUser.id, ctxAdminA);
    assert.equal(adminList.length, 2);
    passed += 1;

    // 4. Cross-org isolation & non-member READ denial (404)
    await assert.rejects(
      () => policy.authorizeProjectAccess({ userId: memberUser.id, orgContext: ctxMemberA, projectId: proj2.id, mode: 'READ' }),
      NotFoundException,
    );
    await assert.rejects(
      () => policy.authorizeProjectAccess({ userId: outsiderUser.id, orgContext: ctxOutsiderB, projectId: proj1.id, mode: 'READ' }),
      NotFoundException,
    );
    passed += 1;

    // 5. GOVERN policy: LEAD allowed, CONTRIBUTOR denied (403), ARCHIVED readable but GOVERN blocked (403)
    await prisma.projectMember.create({
      data: { projectId: proj2.id, userId: memberUser.id, organizationId: orgA.id, projectRole: ProjectRole.CONTRIBUTOR },
    });
    await assert.rejects(
      () => policy.authorizeProjectAccess({ userId: memberUser.id, orgContext: ctxMemberA, projectId: proj2.id, mode: 'GOVERN' }),
      ForbiddenException,
    );
    const updatedProj1 = await service.update(ctxMemberA, proj1.id, { name: 'Alpha Updated' });
    assert.equal(updatedProj1.name, 'Alpha Updated');

    await prisma.project.update({ where: { id: proj1.id }, data: { status: ProjectStatus.ARCHIVED } });
    await policy.authorizeProjectAccess({ userId: memberUser.id, orgContext: ctxMemberA, projectId: proj1.id, mode: 'READ' });
    await assert.rejects(
      () => policy.authorizeProjectAccess({ userId: memberUser.id, orgContext: ctxMemberA, projectId: proj1.id, mode: 'GOVERN' }),
      ForbiddenException,
    );
    passed += 1;

    // 6. Soft-delete & invisibility
    await service.softDelete(ctxOwnerA, proj2.id);
    await assert.rejects(() => service.findOne(ctxOwnerA, proj2.id), NotFoundException);
    await assert.rejects(() => service.softDelete(ctxOwnerA, proj2.id), NotFoundException);
    const afterDeleteList = await service.findAll(adminUser.id, ctxAdminA);
    assert.deepEqual(afterDeleteList.map((p) => p.id), [proj1.id]);
    passed += 1;

    console.log(`projects.integration.test.js: ${passed}/6 tests passed`);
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
