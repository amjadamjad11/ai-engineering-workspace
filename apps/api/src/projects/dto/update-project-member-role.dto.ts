import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ProjectRole } from '@prisma/client';

export class UpdateProjectMemberRoleDto {
  @ApiProperty({
    enum: ProjectRole,
    example: ProjectRole.LEAD,
  })
  @IsEnum(ProjectRole)
  projectRole!: ProjectRole;
}
