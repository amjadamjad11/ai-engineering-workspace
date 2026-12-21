/**
 * Task Management Domain Contracts
 */

export interface Task {
  id: string;
  projectId: string;
  organizationId: string;
  taskNumber: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeMemberId: string | null;
  estimatedHours: number | null;
  dueDate: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export enum TaskStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  BLOCKED = 'BLOCKED',
  DONE = 'DONE',
  CANCELLED = 'CANCELLED',
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export interface CreateTaskDto {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  assigneeMemberId?: string | null;
  estimatedHours?: number | null;
  dueDate?: string | null;
}

export interface UpdateTaskDto {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeMemberId?: string | null;
  estimatedHours?: number | null;
  dueDate?: string | null;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string | null;
  content: string;
  isAiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
  author: {
    id: string;
    fullName: string;
    displayName: string | null;
    avatarUrl: string | null;
  } | null;
}

