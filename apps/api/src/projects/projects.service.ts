import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrgMemberStatus, Prisma, ProjectRole } from '@prisma/client';
import { PermissionCode } from '@ai-workspace/shared';
import { PrismaService } from '../database/prisma.service';
import { OrgContext } from '../auth/interfaces/org-context.interface';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

const PROJECT_SELECT = {
  id: true,
  organizationId: true,
  name: true,
  slug: true,
  description: true,
  status: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    orgContext: OrgContext,
    dto: CreateProjectDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const project = await tx.project.create({
          data: {
            organizationId: orgContext.organizationId,
            name: dto.name,
            slug: dto.slug,
            description: dto.description ?? null,
            createdById: userId,
          },
          select: PROJECT_SELECT,
        });

        await tx.projectMember.create({
          data: {
            projectId: project.id,
            userId,
            organizationId: orgContext.organizationId,
            projectRole: ProjectRole.LEAD,
          },
        });

        return project;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A project with this slug already exists in this organization.',
        );
      }
      throw error;
    }
  }

  async findAll(userId: string, orgContext: OrgContext) {
    const canReadAll = await this.hasOrgWideProjectReadAccess(
      userId,
      orgContext,
    );

    return this.prisma.project.findMany({
      where: {
        organizationId: orgContext.organizationId,
        deletedAt: null,
        ...(canReadAll ? {} : { members: { some: { userId } } }),
      },
      select: PROJECT_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(orgContext: OrgContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: orgContext.organizationId,
        deletedAt: null,
      },
      select: PROJECT_SELECT,
    });

    if (!project) {
      throw new NotFoundException('Project not found.');
    }

    return project;
  }

  async update(
    orgContext: OrgContext,
    projectId: string,
    dto: UpdateProjectDto,
  ) {
    const data: Prisma.ProjectUpdateManyMutationInput = {};

    if (dto.name !== undefined) {
      data.name = dto.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one field (name or description) must be provided.',
      );
    }

    const result = await this.prisma.project.updateMany({
      where: {
        id: projectId,
        organizationId: orgContext.organizationId,
        deletedAt: null,
      },
      data,
    });

    if (result.count === 0) {
      throw new NotFoundException('Project not found.');
    }

    return this.findOne(orgContext, projectId);
  }

  async softDelete(orgContext: OrgContext, projectId: string): Promise<void> {
    const result = await this.prisma.project.updateMany({
      where: {
        id: projectId,
        organizationId: orgContext.organizationId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Project not found.');
    }
  }

  private async hasOrgWideProjectReadAccess(
    userId: string,
    orgContext: OrgContext,
  ): Promise<boolean> {
    const orgMember = await this.prisma.organizationMember.findUnique({
      where: {
        uq_org_member: {
          organizationId: orgContext.organizationId,
          userId,
        },
      },
      select: {
        id: true,
        status: true,
        role: {
          select: {
            isSystemRole: true,
            organizationId: true,
            permissions: {
              select: {
                permission: {
                  select: {
                    code: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (
      !orgMember ||
      orgMember.id !== orgContext.organizationMemberId ||
      orgMember.status !== OrgMemberStatus.ACTIVE ||
      !orgMember.role
    ) {
      throw new ForbiddenException('Insufficient permissions.');
    }

    const { isSystemRole, organizationId: roleOrgId } = orgMember.role;
    if (
      (isSystemRole && roleOrgId !== null) ||
      (!isSystemRole && roleOrgId !== orgContext.organizationId)
    ) {
      throw new ForbiddenException('Insufficient permissions.');
    }

    return orgMember.role.permissions.some(
      (rp) =>
        rp.permission?.code === PermissionCode.PROJECTS_READ_ALL ||
        rp.permission?.code === PermissionCode.PROJECTS_MANAGE_ALL,
    );
  }
}
