'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  useDeleteOrganizationMutation,
  useOrganizationQuery,
  useUpdateOrganizationMutation,
} from '@/features/organizations/api';
import { ApiClientError } from '@/lib/api-client';

const updateOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(150, 'Name must be at most 150 characters.'),
  logoUrl: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^https?:\/\/.+/.test(val),
      'Logo URL must be a valid http or https URL.',
    ),
});

type UpdateOrgValues = z.infer<typeof updateOrgSchema>;

export default function OrganizationSettingsPage() {
  const params = useParams<{ orgId: string }>();
  const orgId = params?.orgId ?? '';
  const router = useRouter();

  const { data: organization, isLoading, error } = useOrganizationQuery(orgId);
  const updateMutation = useUpdateOrganizationMutation(orgId);
  const deleteMutation = useDeleteOrganizationMutation(orgId);

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateOrgValues>({
    resolver: zodResolver(updateOrgSchema as never),
  });

  useEffect(() => {
    if (organization) {
      reset({
        name: organization.name,
        logoUrl: organization.logoUrl ?? '',
      });
    }
  }, [organization, reset]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (error || !organization) {
    const isNotFound = error instanceof ApiClientError && error.status === 404;
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to dashboard</span>
        </Link>
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {isNotFound
            ? 'Organization not found or you do not have access.'
            : error instanceof ApiClientError
              ? error.message
              : 'Unable to load organization.'}
        </div>
      </div>
    );
  }

  async function onSubmit(values: UpdateOrgValues) {
    setSaveMessage(null);
    setSaveError(null);
    try {
      await updateMutation.mutateAsync({
        name: values.name,
        ...(values.logoUrl ? { logoUrl: values.logoUrl } : {}),
      });
      setSaveMessage('Organization settings updated.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 403) {
          setSaveError(
            'Only organization OWNER or ADMIN members can update settings.',
          );
          return;
        }
        setSaveError(err.message);
        return;
      }
      setSaveError('Unable to update organization.');
    }
  }

  async function handleDelete() {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync();
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 403) {
          setDeleteError('Only the organization OWNER can delete this organization.');
          return;
        }
        setDeleteError(err.message);
        return;
      }
      setDeleteError('Unable to delete organization.');
    }
  }

  return (
    <section className="max-w-2xl space-y-8">
      <Link
        href={`/organizations/${orgId}`}
        className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to {organization.name}</span>
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-white">
          Organization settings
        </h1>
        <p className="mt-1 text-sm text-slate-400">{organization.slug}</p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6"
        noValidate
      >
        <h2 className="text-base font-medium text-white">General</h2>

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
            htmlFor="settings-org-name"
            className="block text-sm font-medium text-slate-200"
          >
            Organization name
          </label>
          <input
            id="settings-org-name"
            type="text"
            {...register('name')}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
          {errors.name ? (
            <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="settings-org-logo"
            className="block text-sm font-medium text-slate-200"
          >
            Logo URL <span className="text-xs text-slate-500">(optional)</span>
          </label>
          <input
            id="settings-org-logo"
            type="url"
            {...register('logoUrl')}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
          {errors.logoUrl ? (
            <p className="mt-1 text-xs text-red-400">
              {errors.logoUrl.message}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-60"
        >
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <div className="space-y-4 rounded-xl border border-red-900/60 bg-red-950/20 p-6">
        <h2 className="text-base font-medium text-red-200">Danger zone</h2>
        <p className="text-sm text-slate-300">
          Soft-deleting this organization removes it from all active listings.
          Only the organization OWNER can perform this action.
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
              disabled={deleteMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-60"
            >
              {deleteMutation.isPending
                ? 'Deleting...'
                : 'Confirm delete organization'}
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
            onClick={() => setConfirmDelete(true)}
            className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-2 text-sm font-medium text-red-200 hover:bg-red-900/60"
          >
            Delete organization
          </button>
        )}
      </div>
    </section>
  );
}
