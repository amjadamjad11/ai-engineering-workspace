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
import { RequireProjectAccess } from '../auth/decorators/require-project-access.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgTenantGuard } from '../auth/guards/org-tenant.guard';
import { ProjectAccessGuard } from '../auth/guards/project-access.guard';
import { UserStatusGuard } from '../auth/guards/user-status.guard';
import { OrgContext } from '../auth/interfaces/org-context.interface';
import { AddProjectMemberDto } from './dto/add-project-member.dto';
import { UpdateProjectMemberRoleDto } from './dto/update-project-member-role.dto';
import { ProjectMembersService } from './project-members.service';

@ApiTags('Project Members')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects/:projectId/members')
export class ProjectMembersController {
  constructor(private readonly projectMembersService: ProjectMembersService) {}

  @Get()
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('READ')
  @ApiOperation({ summary: 'List project members' })
  listMembers(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
  ) {
    return this.projectMembersService.listMembers(req.orgContext, projectId);
  }

  @Post()
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('MANAGE_MEMBERS')
  @ApiOperation({ summary: 'Add an active organization member to the project' })
  addMember(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.projectMembersService.addMember(req.orgContext, projectId, dto);
  }

  @Patch(':userId')
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('MANAGE_MEMBERS')
  @ApiOperation({ summary: 'Change a project member role' })
  updateMemberRole(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
    @Param('userId') userId: string,
    @Body() dto: UpdateProjectMemberRoleDto,
  ) {
    return this.projectMembersService.updateMemberRole(
      req.orgContext,
      projectId,
      userId,
      dto,
    );
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)
  @RequireProjectAccess('MANAGE_MEMBERS')
  @ApiOperation({ summary: 'Remove a member from the project' })
  removeMember(
    @Req() req: { orgContext: OrgContext },
    @Param('projectId') projectId: string,
    @Param('userId') userId: string,
  ) {
    return this.projectMembersService.removeMember(
      req.orgContext,
      projectId,
      userId,
    );
  }
}
