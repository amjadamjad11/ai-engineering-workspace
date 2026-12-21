'use client';

import type {
  CreateOrganizationDto,
  Organization,
  UpdateOrganizationDto,
} from '@ai-workspace/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const organizationKeys = {
  all: ['organizations'] as const,
  detail: (orgId: string) => ['organizations', orgId] as const,
};

export function useOrganizationsQuery() {
  return useQuery({
    queryKey: organizationKeys.all,
    queryFn: () => apiRequest<Organization[]>('/organizations'),
  });
}

export function useOrganizationQuery(orgId: string) {
  return useQuery({
    queryKey: organizationKeys.detail(orgId),
    queryFn: () => apiRequest<Organization>(`/organizations/${orgId}`),
    enabled: Boolean(orgId),
  });
}

export function useCreateOrganizationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateOrganizationDto) =>
      apiRequest<Organization>('/organizations', {
        method: 'POST',
        body: dto,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
  });
}

export function useUpdateOrganizationMutation(orgId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: UpdateOrganizationDto) =>
      apiRequest<Organization>(`/organizations/${orgId}`, {
        method: 'PATCH',
        body: dto,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(organizationKeys.detail(orgId), updated);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
  });
}

export function useDeleteOrganizationMutation(orgId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiRequest<void>(`/organizations/${orgId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: organizationKeys.detail(orgId) });
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
  });
}
