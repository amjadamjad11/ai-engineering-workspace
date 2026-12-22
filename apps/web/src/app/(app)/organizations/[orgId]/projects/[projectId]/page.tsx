'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckSquare, Users } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  useDeleteProjectMutation,
  useProjectQuery,
  useUpdateProjectMutation,
} from '@/features/projects/api';
import { ApiClientError } from '@/lib/api-client';

const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(150, 'Name must be at most 150 characters.'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be at most 5000 characters.')
    .optional(),
});

type UpdateProjectValues = z.infer<typeof updateProjectSchema>;

export default function ProjectDetailPage() {
  const params = useParams<{ orgId: string; projectId: string }>();
  const orgId = params?.orgId ?? '';
  const projectId = params?.projectId ?? '';
  const router = useRouter();

  const { data: project, isLoading, error } = useProjectQuery(orgId, projectId);
  const updateMutation = useUpdateProjectMutation(orgId, projectId);
  const deleteMutation = useDeleteProjectMutation(orgId, projectId);

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateProjectValues>({
    resolver: zodResolver(updateProjectSchema as never),
  });

  useEffect(() => {
    if (project) {
      reset({
        name: project.name,
        description: project.description ?? '',
      });
    }
  }, [project, reset]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (error || !project) {
    const isNotFound = error instanceof ApiClientError && error.status === 404;
    return (
      <div className="space-y-4">
        <Link
          href={`/organizations/${orgId}`}
          className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to organization</span>
        </Link>
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {isNotFound
            ? 'Project not found or you do not have access.'
            : error instanceof ApiClientError
              ? error.message
              : 'Unable to load project.'}
        </div>
      </div>
    );
  }

  const isArchived = project.status === 'ARCHIVED';

  async function onSubmit(values: UpdateProjectValues) {
    setSaveMessage(null);
    setSaveError(null);
    try {
      await updateMutation.mutateAsync({
        name: values.name,
        ...(values.description !== undefined
          ? { description: values.description }
          : {}),
      });
      setSaveMessage('Project updated.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 403) {
          setSaveError(
            isArchived
              ? 'Archived projects cannot be modified.'
              : 'Only project LEADs or authorized managers can update this project.',
          );
          return;
        }
        setSaveError(err.message);
        return;
      }
      setSaveError('Unable to update project.');
    }
  }

  async function handleDelete() {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync();
      router.push(`/organizations/${orgId}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 403) {
          setDeleteError(
            isArchived
              ? 'Archived projects cannot be deleted.'
              : 'Only project LEADs or authorized managers can delete this project.',
          );
          return;
        }
        setDeleteError(err.message);
        return;
      }
      setDeleteError('Unable to delete project.');
    }
  }

  return (
    <section className="max-w-3xl space-y-6">
      <Link
        href={`/organizations/${orgId}`}
        className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to organization</span>
      </Link>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold text-white">{project.name}</h1>
          <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200">
            {project.status}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">{project.slug}</p>
        {project.description ? (
          <p className="mt-3 text-sm text-slate-300">{project.description}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href={`/organizations/${orgId}/projects/${projectId}/members`}
          className="block rounded-xl border border-slate-800 bg-slate-900/40 p-5 transition hover:border-sky-500/50 hover:bg-slate-900/70"
        >
          <div className="flex items-center gap-2 text-white">
            <Users className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-medium">Members</h2>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            View and manage project members and roles.
          </p>
        </Link>
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
          <div className="flex items-center gap-2 text-white">
            <CheckSquare className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-medium">Tasks</h2>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Task management and comments are coming in Step 5.6.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6"
        noValidate
      >
        <h2 className="text-base font-medium text-white">Project settings</h2>

        {isArchived ? (
          <div className="rounded-lg border border-amber-800 bg-amber-950/50 px-3 py-2 text-sm text-amber-200">
            This project is archived and cannot be modified.
          </div>
        ) : null}

        {saveMessage ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-800 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-200"
          >
            {saveMessage}
          </div>
        ) : null}

        {saveError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-sm text-red-200"
          >
            {saveError}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="edit-project-name"
            className="block text-sm font-medium text-slate-200"
          >
            Project name
          </label>
          <input
            id="edit-project-name"
            type="text"
            disabled={isArchived}
            {...register('name')}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none disabled:opacity-60"
          />
          {errors.name ? (
            <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="edit-project-description"
            className="block text-sm font-medium text-slate-200"
          >
            Description
          </label>
          <textarea
            id="edit-project-description"
            rows={3}
            disabled={isArchived}
            {...register('description')}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none disabled:opacity-60"
          />
          {errors.description ? (
            <p className="mt-1 text-xs text-red-400">
              {errors.description.message}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting || isArchived}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-60"
        >
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <div className="space-y-4 rounded-xl border border-red-900/60 bg-red-950/20 p-6">
        <h2 className="text-base font-medium text-red-200">Delete project</h2>
        <p className="text-sm text-slate-300">
          Soft-deleting this project removes it from active project listings.
        </p>

        {deleteError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-sm text-red-200"
          >
            {deleteError}
          </div>
        ) : null}

        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleteMutation.isPending || isArchived}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-60"
            >
              {deleteMutation.isPending
                ? 'Deleting...'
                : 'Confirm delete project'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              disabled={deleteMutation.isPending}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isArchived}
            onClick={() => setConfirmDelete(true)}
            className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-2 text-sm font-medium text-red-200 hover:bg-red-900/60 disabled:opacity-60"
          >
            Delete project
          </button>
        )}
      </div>
    </section>
  );
}
