import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgTenantGuard } from '../auth/guards/org-tenant.guard';
import { ProjectTenantGuard } from '../auth/guards/project-tenant.guard';
import { UserStatusGuard } from '../auth/guards/user-status.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ProjectContext } from '../auth/interfaces/project-context.interface';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { ListTaskCommentsQueryDto } from './dto/list-task-comments-query.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';
import { TaskCommentsService } from './task-comments.service';

@ApiTags('Task Comments')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects/:projectId/tasks/:taskId/comments')
@UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectTenantGuard)
export class TaskCommentsController {
  constructor(private readonly taskCommentsService: TaskCommentsService) {}

  @Get()
  @ApiOperation({ summary: 'List comments on a task' })
  list(
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
    @Query() query: ListTaskCommentsQueryDto,
  ) {
    return this.taskCommentsService.list(req.projectContext, taskId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a comment on a task (LEAD or CONTRIBUTOR)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
    @Body() dto: CreateTaskCommentDto,
  ) {
    return this.taskCommentsService.create(
      user.id,
      req.projectContext,
      taskId,
      dto,
    );
  }

  @Patch(':commentId')
  @ApiOperation({ summary: 'Edit own comment (author LEAD or CONTRIBUTOR)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
    @Param('commentId') commentId: string,
    @Body() dto: UpdateTaskCommentDto,
  ) {
    return this.taskCommentsService.update(
      user.id,
      req.projectContext,
      taskId,
      commentId,
      dto,
    );
  }

  @Delete(':commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a comment (author or project LEAD)' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.taskCommentsService.remove(
      user.id,
      req.projectContext,
      taskId,
      commentId,
    );
  }
}
