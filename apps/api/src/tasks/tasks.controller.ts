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
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TasksService } from './tasks.service';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects/:projectId/tasks')
@UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectTenantGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @ApiOperation({ summary: 'Create a task in the project (LEAD or CONTRIBUTOR)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { projectContext: ProjectContext },
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(user.id, req.projectContext, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List tasks in the project' })
  findAll(
    @Req() req: { projectContext: ProjectContext },
    @Query() query: ListTasksQueryDto,
  ) {
    return this.tasksService.findAll(req.projectContext, query);
  }

  @Get(':taskId')
  @ApiOperation({ summary: 'Get task details' })
  findOne(
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
  ) {
    return this.tasksService.findOne(req.projectContext, taskId);
  }

  @Patch(':taskId')
  @ApiOperation({ summary: 'Update or assign a task (LEAD or CONTRIBUTOR)' })
  update(
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(req.projectContext, taskId, dto);
  }

  @Delete(':taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a task (LEAD only)' })
  remove(
    @Req() req: { projectContext: ProjectContext },
    @Param('taskId') taskId: string,
  ) {
    return this.tasksService.delete(req.projectContext, taskId);
  }
}
