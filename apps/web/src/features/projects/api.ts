'use client';

import type {
  CreateProjectDto,
  Project,
  UpdateProjectDto,
} from '@ai-workspace/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const projectKeys = {
  all: (orgId: string) => ['organizations', orgId, 'projects'] as const,
  detail: (orgId: string, projectId: string) =>
    ['organizations', orgId, 'projects', projectId] as const,
};

export function useProjectsQuery(orgId: string) {
  return useQuery({
    queryKey: projectKeys.all(orgId),
    queryFn: () => apiRequest<Project[]>(`/organizations/${orgId}/projects`),
    enabled: Boolean(orgId),
  });
}

export function useProjectQuery(orgId: string, projectId: string) {
  return useQuery({
    queryKey: projectKeys.detail(orgId, projectId),
    queryFn: () =>
      apiRequest<Project>(`/organizations/${orgId}/projects/${projectId}`),
    enabled: Boolean(orgId) && Boolean(projectId),
  });
}

export function useCreateProjectMutation(orgId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateProjectDto) =>
      apiRequest<Project>(`/organizations/${orgId}/projects`, {
        method: 'POST',
        body: dto,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.all(orgId) });
    },
  });
}

export function useUpdateProjectMutation(orgId: string, projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: UpdateProjectDto) =>
      apiRequest<Project>(`/organizations/${orgId}/projects/${projectId}`, {
        method: 'PATCH',
        body: dto,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(projectKeys.detail(orgId, projectId), updated);
      queryClient.invalidateQueries({ queryKey: projectKeys.all(orgId) });
    },
  });
}

export function useDeleteProjectMutation(orgId: string, projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiRequest<void>(`/organizations/${orgId}/projects/${projectId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.removeQueries({
        queryKey: projectKeys.detail(orgId, projectId),
      });
      queryClient.invalidateQueries({ queryKey: projectKeys.all(orgId) });
    },
  });
}
