import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectRole } from '@prisma/client';

export class AddProjectMemberDto {
  @ApiProperty({
    example: '22222222-2222-4222-8222-222222222222',
    description: 'UUID of the active organization member to add to the project',
  })
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional({
    enum: ProjectRole,
    default: ProjectRole.CONTRIBUTOR,
    example: ProjectRole.CONTRIBUTOR,
  })
  @IsOptional()
  @IsEnum(ProjectRole)
  projectRole?: ProjectRole;
}
