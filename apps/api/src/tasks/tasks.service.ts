import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrgMemberStatus,
  Prisma,
  ProjectRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ProjectContext } from '../auth/interfaces/project-context.interface';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

const TASK_SELECT = {
  id: true,
  projectId: true,
  organizationId: true,
  taskNumber: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  assigneeMemberId: true,
  createdById: true,
  estimatedHours: true,
  dueDate: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    projectContext: ProjectContext,
    dto: CreateTaskDto,
  ) {
    this.assertCanMutateTask(projectContext.projectRole);

    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      if (dto.assigneeMemberId) {
        await this.validateAssignee(
          tx,
          projectContext.organizationId,
          projectContext.projectId,
          dto.assigneeMemberId,
        );
      }

      const maxRow = await tx.$queryRaw<Array<{ next_num: number }>>`
        SELECT COALESCE(MAX(task_number), 0) + 1 AS next_num
        FROM tasks
        WHERE project_id = ${projectContext.projectId}::uuid
      `;
      const taskNumber = Number(maxRow[0]?.next_num ?? 1);

      return tx.task.create({
        data: {
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
          taskNumber,
          title: dto.title,
          description: dto.description ?? null,
          status: dto.status ?? TaskStatus.TODO,
          priority: dto.priority ?? TaskPriority.MEDIUM,
          assigneeMemberId: dto.assigneeMemberId ?? null,
          createdById: userId,
          estimatedHours: dto.estimatedHours ?? null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        },
        select: TASK_SELECT,
      });
    });
  }

  async findAll(projectContext: ProjectContext, query: ListTasksQueryDto) {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;

    const where: Prisma.TaskWhereInput = {
      projectId: projectContext.projectId,
      organizationId: projectContext.organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.assigneeMemberId
        ? { assigneeMemberId: query.assigneeMemberId }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        select: TASK_SELECT,
        orderBy: { taskNumber: 'asc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.task.count({ where }),
    ]);

    return { items, total, limit, offset };
  }

  async findOne(projectContext: ProjectContext, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        projectId: projectContext.projectId,
        organizationId: projectContext.organizationId,
      },
      select: TASK_SELECT,
    });

    if (!task) {
      throw new NotFoundException('Task not found.');
    }

    return task;
  }

  async update(
    projectContext: ProjectContext,
    taskId: string,
    dto: UpdateTaskDto,
  ) {
    this.assertCanMutateTask(projectContext.projectRole);

    const data: Prisma.TaskUncheckedUpdateManyInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.assigneeMemberId !== undefined) {
      data.assigneeMemberId = dto.assigneeMemberId;
    }
    if (dto.estimatedHours !== undefined) {
      data.estimatedHours = dto.estimatedHours;
    }
    if (dto.dueDate !== undefined) {
      data.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one updatable field must be provided.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      if (dto.assigneeMemberId) {
        await this.validateAssignee(
          tx,
          projectContext.organizationId,
          projectContext.projectId,
          dto.assigneeMemberId,
        );
      }

      const result = await tx.task.updateMany({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
        data,
      });

      if (result.count === 0) {
        throw new NotFoundException('Task not found.');
      }

      const updated = await tx.task.findFirst({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
        select: TASK_SELECT,
      });

      if (!updated) {
        throw new NotFoundException('Task not found.');
      }

      return updated;
    });
  }

  async delete(projectContext: ProjectContext, taskId: string): Promise<void> {
    if (projectContext.projectRole !== ProjectRole.LEAD) {
      throw new ForbiddenException('Only project LEADs can delete tasks.');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      const result = await tx.task.deleteMany({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
      });

      if (result.count === 0) {
        throw new NotFoundException('Task not found.');
      }
    });
  }

  private assertCanMutateTask(role: ProjectRole): void {
    if (role !== ProjectRole.LEAD && role !== ProjectRole.CONTRIBUTOR) {
      throw new ForbiddenException(
        'Insufficient project role to modify tasks.',
      );
    }
  }

  private async lockActiveProject(
    tx: Prisma.TransactionClient,
    organizationId: string,
    projectId: string,
  ): Promise<void> {
    const rows = await tx.$queryRaw<
      Array<{ id: string; status: ProjectStatus }>
    >`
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

  private async validateAssignee(
    tx: Prisma.TransactionClient,
    organizationId: string,
    projectId: string,
    assigneeMemberId: string,
  ): Promise<void> {
    const member = await tx.projectMember.findFirst({
      where: {
        id: assigneeMemberId,
        projectId,
        organizationId,
      },
      select: {
        id: true,
        organizationMember: {
          select: {
            status: true,
          },
        },
      },
    });

    if (
      !member ||
      !member.organizationMember ||
      member.organizationMember.status !== OrgMemberStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Assignee must be an active member of this project and organization.',
      );
    }
  }
}
