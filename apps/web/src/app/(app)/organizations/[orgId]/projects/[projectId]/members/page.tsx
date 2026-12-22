'use client';

import { ProjectMemberRole } from '@ai-workspace/shared';
import { ArrowLeft, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AddMemberDialog } from '@/features/members/add-member-dialog';
import {
  useProjectMembersQuery,
  useRemoveProjectMemberMutation,
  useUpdateProjectMemberRoleMutation,
} from '@/features/members/api';
import { useProjectQuery } from '@/features/projects/api';
import { ApiClientError } from '@/lib/api-client';

export default function ProjectMembersPage() {
  const params = useParams<{ orgId: string; projectId: string }>();
  const orgId = params?.orgId ?? '';
  const projectId = params?.projectId ?? '';

  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { data: project, isLoading: projectLoading } = useProjectQuery(
    orgId,
    projectId,
  );
  const {
    data: members,
    isLoading: membersLoading,
    error: membersError,
  } = useProjectMembersQuery(orgId, projectId);

  const updateRoleMutation = useUpdateProjectMemberRoleMutation(
    orgId,
    projectId,
  );
  const removeMutation = useRemoveProjectMemberMutation(orgId, projectId);

  const isArchived = project?.status === 'ARCHIVED';
  const isMutating = updateRoleMutation.isPending || removeMutation.isPending;

  async function handleRoleChange(userId: string, newRole: ProjectMemberRole) {
    setFeedback(null);
    try {
      await updateRoleMutation.mutateAsync({ userId, projectRole: newRole });
      setFeedback({ type: 'success', message: 'Member role updated.' });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setFeedback({
            type: 'error',
            message: 'Cannot demote the final project LEAD.',
          });
          return;
        }
        if (err.status === 403) {
          setFeedback({
            type: 'error',
            message: isArchived
              ? 'Archived projects cannot be modified.'
              : 'Only project LEADs or authorized managers can change roles.',
          });
          return;
        }
        setFeedback({ type: 'error', message: err.message });
        return;
      }
      setFeedback({ type: 'error', message: 'Unable to update member role.' });
    }
  }

  async function handleRemove(userId: string) {
    setFeedback(null);
    try {
      await removeMutation.mutateAsync(userId);
      setConfirmRemoveUserId(null);
      setFeedback({ type: 'success', message: 'Member removed from project.' });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setFeedback({
            type: 'error',
            message: 'Cannot remove the final project LEAD.',
          });
          return;
        }
        if (err.status === 403) {
          setFeedback({
            type: 'error',
            message: isArchived
              ? 'Archived projects cannot be modified.'
              : 'Only project LEADs or authorized managers can remove members.',
          });
          return;
        }
        setFeedback({ type: 'error', message: err.message });
        return;
      }
      setFeedback({ type: 'error', message: 'Unable to remove member.' });
    }
  }

  if (projectLoading || membersLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (membersError) {
    const isNotFound =
      membersError instanceof ApiClientError && membersError.status === 404;
    return (
      <div className="space-y-4">
        <Link
          href={`/organizations/${orgId}/projects/${projectId}`}
          className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to project</span>
        </Link>
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {isNotFound
            ? 'Project not found or you do not have access.'
            : membersError instanceof ApiClientError
              ? membersError.message
              : 'Unable to load project members.'}
        </div>
      </div>
    );
  }

  const memberList = members ?? [];

  return (
    <section className="max-w-4xl space-y-6">
      <Link
        href={`/organizations/${orgId}/projects/${projectId}`}
        className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to {project?.name ?? 'project'}</span>
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Users className="h-6 w-6 text-sky-400" />
          <div>
            <h1 className="text-2xl font-semibold text-white">
              Project Members
            </h1>
            <p className="text-sm text-slate-400">
              {memberList.length}{' '}
              {memberList.length === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isArchived}
          onClick={() => setDialogOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add member</span>
        </button>
      </div>

      {isArchived ? (
        <div className="rounded-lg border border-amber-800 bg-amber-950/50 px-4 py-3 text-sm text-amber-200">
          This project is archived. Membership cannot be modified.
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-800 bg-red-950/60 text-red-200'
              : 'border-emerald-800 bg-emerald-950/60 text-emerald-200'
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {memberList.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          No members found in this project.
        </div>
      ) : (
        <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/60">
          {memberList.map((member) => {
            const displayName = member.user.displayName || member.user.fullName;
            const initials = displayName.slice(0, 2).toUpperCase();
            const isConfirming = confirmRemoveUserId === member.userId;

            return (
              <li
                key={member.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {member.user.avatarUrl ? (
                    <img
                      src={member.user.avatarUrl}
                      alt={displayName}
                      className="h-9 w-9 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-medium text-slate-300">
                      {initials}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">
                      {displayName}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {member.user.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label={`Project role for ${displayName}`}
                    value={member.projectRole}
                    disabled={isArchived || isMutating}
                    onChange={(e) =>
                      handleRoleChange(
                        member.userId,
                        e.target.value as ProjectMemberRole,
                      )
                    }
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-white focus:border-sky-500 focus:outline-none disabled:opacity-60"
                  >
                    <option value={ProjectMemberRole.LEAD}>LEAD</option>
                    <option value={ProjectMemberRole.CONTRIBUTOR}>
                      CONTRIBUTOR
                    </option>
                    <option value={ProjectMemberRole.VIEWER}>VIEWER</option>
                  </select>

                  {isConfirming ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isArchived || isMutating}
                        onClick={() => handleRemove(member.userId)}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-60"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setConfirmRemoveUserId(null)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isArchived || isMutating}
                      onClick={() => setConfirmRemoveUserId(member.userId)}
                      aria-label={`Remove ${displayName}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-900/50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AddMemberDialog
        orgId={orgId}
        projectId={projectId}
        existingMembers={memberList}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </section>
  );
}
