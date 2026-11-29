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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireProjectAccess } from '../auth/decorators/require-project-access.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgTenantGuard } from '../auth/guards/org-tenant.guard';
import { ProjectAccessGuard } from '../auth/guards/project-access.guard';
import { UserStatusGuard } from '../auth/guards/user-status.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { OrgContext } from '../auth/interfaces/org-context.interface';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard)
  @ApiOperation({ summary: 'Create a project within an organization' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { orgContext: OrgContext },
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(user.id, req.orgContext, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard)
  @ApiOperation({ summary: 'List visible projects within an organization' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: { orgContext: OrgContext },
  ) {
    return this.projectsService.findAll(user.id, req.orgContext);
  }

  @Get(':projectId')
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('READ')
  @ApiOperation({ summary: 'Get project details' })
  findOne(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
  ) {
    return this.projectsService.findOne(req.orgContext, projectId);
  }

  @Patch(':projectId')
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('GOVERN')
  @ApiOperation({ summary: 'Update project metadata (LEAD or projects:manage_all)' })
  update(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(req.orgContext, projectId, dto);
  }

  @Delete(':projectId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('GOVERN')
  @ApiOperation({ summary: 'Soft-delete a project (LEAD or projects:manage_all)' })
  remove(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
  ) {
    return this.projectsService.softDelete(req.orgContext, projectId);
  }
}
