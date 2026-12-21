import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProjectRole, ProjectStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ProjectContext } from '../auth/interfaces/project-context.interface';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { ListTaskCommentsQueryDto } from './dto/list-task-comments-query.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';

const COMMENT_SELECT = {
  id: true,
  taskId: true,
  authorId: true,
  content: true,
  isAiGenerated: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      fullName: true,
      displayName: true,
      avatarUrl: true,
    },
  },
} as const;

@Injectable()
export class TaskCommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    projectContext: ProjectContext,
    taskId: string,
    query: ListTaskCommentsQueryDto,
  ) {
    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        projectId: projectContext.projectId,
        organizationId: projectContext.organizationId,
      },
      select: { id: true },
    });

    if (!task) {
      throw new NotFoundException('Task not found.');
    }

    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;

    const [items, total] = await Promise.all([
      this.prisma.taskComment.findMany({
        where: { taskId },
        select: COMMENT_SELECT,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: limit,
        skip: offset,
      }),
      this.prisma.taskComment.count({ where: { taskId } }),
    ]);

    return { items, total, limit, offset };
  }

  async create(
    userId: string,
    projectContext: ProjectContext,
    taskId: string,
    dto: CreateTaskCommentDto,
  ) {
    this.assertCanMutate(projectContext.projectRole);

    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
        select: { id: true },
      });

      if (!task) {
        throw new NotFoundException('Task not found.');
      }

      return tx.taskComment.create({
        data: {
          taskId,
          authorId: userId,
          content: dto.content,
          isAiGenerated: false,
        },
        select: COMMENT_SELECT,
      });
    });
  }

  async update(
    userId: string,
    projectContext: ProjectContext,
    taskId: string,
    commentId: string,
    dto: UpdateTaskCommentDto,
  ) {
    this.assertCanMutate(projectContext.projectRole);

    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
        select: { id: true },
      });

      if (!task) {
        throw new NotFoundException('Task not found.');
      }

      const comment = await tx.taskComment.findFirst({
        where: { id: commentId, taskId },
        select: { id: true, authorId: true },
      });

      if (!comment) {
        throw new NotFoundException('Comment not found.');
      }

      if (comment.authorId !== userId) {
        throw new ForbiddenException('Only the comment author can edit it.');
      }

      return tx.taskComment.update({
        where: { id: comment.id },
        data: { content: dto.content },
        select: COMMENT_SELECT,
      });
    });
  }

  async remove(
    userId: string,
    projectContext: ProjectContext,
    taskId: string,
    commentId: string,
  ): Promise<void> {
    this.assertCanMutate(projectContext.projectRole);

    await this.prisma.$transaction(async (tx) => {
      await this.lockActiveProject(
        tx,
        projectContext.organizationId,
        projectContext.projectId,
      );

      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          projectId: projectContext.projectId,
          organizationId: projectContext.organizationId,
        },
        select: { id: true },
      });

      if (!task) {
        throw new NotFoundException('Task not found.');
      }

      const comment = await tx.taskComment.findFirst({
        where: { id: commentId, taskId },
        select: { id: true, authorId: true },
      });

      if (!comment) {
        throw new NotFoundException('Comment not found.');
      }

      const isAuthor = comment.authorId === userId;
      const isLead = projectContext.projectRole === ProjectRole.LEAD;
      if (!isAuthor && !isLead) {
        throw new ForbiddenException(
          'Only the comment author or a project LEAD can delete it.',
        );
      }

      await tx.taskComment.delete({
        where: { id: comment.id },
      });
    });
  }

  private assertCanMutate(role: ProjectRole): void {
    if (role !== ProjectRole.LEAD && role !== ProjectRole.CONTRIBUTOR) {
      throw new ForbiddenException(
        'Insufficient project role to modify comments.',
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
}
