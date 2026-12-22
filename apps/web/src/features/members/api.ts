'use client';

import type {
  OrgMemberSummary,
  PaginatedResult,
  ProjectMember,
  ProjectMemberRole,
} from '@ai-workspace/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const memberKeys = {
  all: (orgId: string, projectId: string) =>
    ['organizations', orgId, 'projects', projectId, 'members'] as const,
  orgMembers: (orgId: string, search: string, offset: number, limit: number) =>
    ['organizations', orgId, 'members', { search, offset, limit }] as const,
};

export function useProjectMembersQuery(orgId: string, projectId: string) {
  return useQuery({
    queryKey: memberKeys.all(orgId, projectId),
    queryFn: () =>
      apiRequest<ProjectMember[]>(
        `/organizations/${orgId}/projects/${projectId}/members`,
      ),
    enabled: Boolean(orgId) && Boolean(projectId),
  });
}

export function useOrgMembersSearchQuery(
  orgId: string,
  search: string,
  offset: number,
  limit = 20,
  enabled = true,
) {
  return useQuery({
    queryKey: memberKeys.orgMembers(orgId, search, offset, limit),
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) {
        params.set('search', search.trim());
      }
      params.set('limit', String(limit));
      params.set('offset', String(offset));
      return apiRequest<PaginatedResult<OrgMemberSummary>>(
        `/organizations/${orgId}/members?${params.toString()}`,
      );
    },
    enabled: Boolean(orgId) && enabled,
  });
}

export function useAddProjectMemberMutation(orgId: string, projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { userId: string; projectRole: ProjectMemberRole }) =>
      apiRequest<ProjectMember>(
        `/organizations/${orgId}/projects/${projectId}/members`,
        {
          method: 'POST',
          body: payload,
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: memberKeys.all(orgId, projectId),
      });
    },
  });
}

export function useUpdateProjectMemberRoleMutation(
  orgId: string,
  projectId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { userId: string; projectRole: ProjectMemberRole }) =>
      apiRequest<ProjectMember>(
        `/organizations/${orgId}/projects/${projectId}/members/${payload.userId}`,
        {
          method: 'PATCH',
          body: { projectRole: payload.projectRole },
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: memberKeys.all(orgId, projectId),
      });
    },
  });
}

export function useRemoveProjectMemberMutation(
  orgId: string,
  projectId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) =>
      apiRequest<void>(
        `/organizations/${orgId}/projects/${projectId}/members/${userId}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: memberKeys.all(orgId, projectId),
      });
    },
  });
}
