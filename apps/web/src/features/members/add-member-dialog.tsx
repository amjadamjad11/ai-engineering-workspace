'use client';

import { ProjectMemberRole, type ProjectMember } from '@ai-workspace/shared';
import { ChevronLeft, ChevronRight, Search, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ApiClientError } from '@/lib/api-client';
import {
  useAddProjectMemberMutation,
  useOrgMembersSearchQuery,
} from './api';

interface AddMemberDialogProps {
  orgId: string;
  projectId: string;
  existingMembers: ProjectMember[];
  open: boolean;
  onClose: () => void;
}

const PAGE_LIMIT = 20;

export function AddMemberDialog({
  orgId,
  projectId,
  existingMembers,
  open,
  onClose,
}: AddMemberDialogProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<ProjectMemberRole>(
    ProjectMemberRole.CONTRIBUTOR,
  );
  const [serverError, setServerError] = useState<string | null>(null);

  const addMutation = useAddProjectMemberMutation(orgId, projectId);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !addMutation.isPending) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, addMutation.isPending, onClose]);

  const { data, isLoading, error } = useOrgMembersSearchQuery(
    orgId,
    debouncedSearch,
    offset,
    PAGE_LIMIT,
    open,
  );

  const existingUserIds = useMemo(
    () => new Set(existingMembers.map((m) => m.userId)),
    [existingMembers],
  );

  const availableMembers = useMemo(
    () => (data?.items ?? []).filter((m) => !existingUserIds.has(m.userId)),
    [data?.items, existingUserIds],
  );

  if (!open) return null;

  async function handleAdd() {
    if (!selectedUserId) return;
    setServerError(null);
    try {
      await addMutation.mutateAsync({
        userId: selectedUserId,
        projectRole: selectedRole,
      });
      setSearchInput('');
      setDebouncedSearch('');
      setOffset(0);
      setSelectedUserId(null);
      setSelectedRole(ProjectMemberRole.CONTRIBUTOR);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setServerError('This user is already a member of the project.');
          return;
        }
        if (err.status === 403) {
          setServerError(
            'You do not have permission to add members to this project.',
          );
          return;
        }
        if (err.status === 400) {
          setServerError(err.message);
          return;
        }
        setServerError(err.message);
        return;
      }
      setServerError('Unable to add member. Please try again.');
    }
  }

  const total = data?.total ?? 0;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_LIMIT < total;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-member-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2
            id="add-member-title"
            className="text-lg font-semibold text-white"
          >
            Add project member
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={addMutation.isPending}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-sm text-red-200"
            >
              {serverError}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="org-member-search"
              className="block text-sm font-medium text-slate-200"
            >
              Search organization members
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="org-member-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name or email..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60">
            {isLoading ? (
              <p className="p-4 text-center text-sm text-slate-400">
                Loading organization members...
              </p>
            ) : error ? (
              <p className="p-4 text-center text-sm text-red-300">
                {error instanceof ApiClientError
                  ? error.message
                  : 'Unable to load organization members.'}
              </p>
            ) : availableMembers.length === 0 ? (
              <p className="p-4 text-center text-sm text-slate-400">
                No eligible organization members found.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {availableMembers.map((member) => {
                  const displayName =
                    member.user.displayName || member.user.fullName;
                  const initials = displayName.slice(0, 2).toUpperCase();
                  const isSelected = selectedUserId === member.userId;

                  return (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(member.userId)}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${
                          isSelected
                            ? 'bg-sky-600/20 text-white'
                            : 'hover:bg-slate-900 text-slate-200'
                        }`}
                      >
                        {member.user.avatarUrl ? (
                          <img
                            src={member.user.avatarUrl}
                            alt={displayName}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-medium text-slate-300">
                            {initials}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {displayName}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {member.user.email}
                          </p>
                        </div>
                        <span className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
                          {member.roleName}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {total > 0
                ? `Showing ${offset + 1}–${Math.min(offset + PAGE_LIMIT, total)} of ${total}`
                : '0 results'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasPrev || isLoading}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!hasNext || isLoading}
                onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 hover:bg-slate-800 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="project-member-role"
              className="block text-sm font-medium text-slate-200"
            >
              Project role
            </label>
            <select
              id="project-member-role"
              value={selectedRole}
              onChange={(e) =>
                setSelectedRole(e.target.value as ProjectMemberRole)
              }
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              <option value={ProjectMemberRole.LEAD}>LEAD</option>
              <option value={ProjectMemberRole.CONTRIBUTOR}>CONTRIBUTOR</option>
              <option value={ProjectMemberRole.VIEWER}>VIEWER</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={addMutation.isPending}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAdd}
              disabled={!selectedUserId || addMutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              <span>{addMutation.isPending ? 'Adding...' : 'Add member'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
