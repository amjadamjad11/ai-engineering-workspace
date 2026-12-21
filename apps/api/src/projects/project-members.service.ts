import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrgMemberStatus, Prisma, ProjectRole, ProjectStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { OrgContext } from '../auth/interfaces/org-context.interface';
import { AddProjectMemberDto } from './dto/add-project-member.dto';
import { UpdateProjectMemberRoleDto } from './dto/update-project-member-role.dto';

const MEMBER_SELECT = {
  id: true,
  projectId: true,
  userId: true,
  projectRole: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      email: true,
      fullName: true,
      displayName: true,
      avatarUrl: true,
    },
  },
} as const;

@Injectable()
export class ProjectMembersService {
  constructor(private readonly prisma: PrismaService) {}

  async listMembers(orgContext: OrgContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: orgContext.organizationId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!project) {
      throw new NotFoundException('Project not found.');
    }

    return this.prisma.projectMember.findMany({
      where: {
        projectId,
        organizationId: orgContext.organizationId,
      },
      select: MEMBER_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  async addMember(
    orgContext: OrgContext,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const project = await tx.project.findFirst({
          where: {
            id: projectId,
            organizationId: orgContext.organizationId,
            deletedAt: null,
          },
          select: { id: true },
        });

        if (!project) {
          throw new NotFoundException('Project not found.');
        }

        const orgMember = await tx.organizationMember.findUnique({
          where: {
            uq_org_member: {
              organizationId: orgContext.organizationId,
              userId: dto.userId,
            },
          },
          select: {
            id: true,
            status: true,
          },
        });

        if (!orgMember || orgMember.status !== OrgMemberStatus.ACTIVE) {
          throw new BadRequestException(
            'User must be an active member of the organization.',
          );
        }

        return await tx.projectMember.create({
          data: {
            projectId,
            userId: dto.userId,
            organizationId: orgContext.organizationId,
            projectRole: dto.projectRole ?? ProjectRole.CONTRIBUTOR,
          },
          select: MEMBER_SELECT,
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'User is already a member of this project.',
        );
      }
      throw error;
    }
  }

  async updateMemberRole(
    orgContext: OrgContext,
    projectId: string,
    userId: string,
    dto: UpdateProjectMemberRoleDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(tx, orgContext.organizationId, projectId);

      const target = await tx.projectMember.findUnique({
        where: {
          uq_project_user: {
            projectId,
            userId,
          },
        },
        select: {
          id: true,
          organizationId: true,
          projectRole: true,
        },
      });

      if (!target || target.organizationId !== orgContext.organizationId) {
        throw new NotFoundException('Project member not found.');
      }

      if (
        target.projectRole === ProjectRole.LEAD &&
        dto.projectRole !== ProjectRole.LEAD
      ) {
        const leadCount = await tx.projectMember.count({
          where: {
            projectId,
            organizationId: orgContext.organizationId,
            projectRole: ProjectRole.LEAD,
          },
        });

        if (leadCount <= 1) {
          throw new ConflictException(
            'Cannot demote the final project LEAD.',
          );
        }
      }

      return tx.projectMember.update({
        where: { id: target.id },
        data: { projectRole: dto.projectRole },
        select: MEMBER_SELECT,
      });
    });
  }

  async removeMember(
    orgContext: OrgContext,
    projectId: string,
    userId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(tx, orgContext.organizationId, projectId);

      const target = await tx.projectMember.findUnique({
        where: {
          uq_project_user: {
            projectId,
            userId,
          },
        },
        select: {
          id: true,
          organizationId: true,
          projectRole: true,
        },
      });

      if (!target || target.organizationId !== orgContext.organizationId) {
        throw new NotFoundException('Project member not found.');
      }

      if (target.projectRole === ProjectRole.LEAD) {
        const leadCount = await tx.projectMember.count({
          where: {
            projectId,
            organizationId: orgContext.organizationId,
            projectRole: ProjectRole.LEAD,
          },
        });

        if (leadCount <= 1) {
          throw new ConflictException(
            'Cannot remove the final project LEAD.',
          );
        }
      }

      await tx.projectMember.delete({
        where: { id: target.id },
      });
    });
  }

  private async lockActiveProject(
    tx: Prisma.TransactionClient,
    organizationId: string,
    projectId: string,
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string; status: ProjectStatus }>>`
      SELECT id, status
      FROM projects
      WHERE id = ${projectId}::uuid
        AND organization_id = ${organizationId}::uuid
        AND deleted_at IS NULL
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw new NotFoundException('Project not found.');
    }

    if (rows[0].status === ProjectStatus.ARCHIVED) {
      throw new ForbiddenException('Archived projects cannot be modified.');
    }
  }
}
