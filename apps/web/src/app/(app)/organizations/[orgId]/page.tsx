'use client';

import { ArrowLeft, FolderKanban } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useOrganizationQuery } from '@/features/organizations/api';
import { ApiClientError } from '@/lib/api-client';

export default function OrganizationDetailPage() {
  const params = useParams<{ orgId: string }>();
  const orgId = params?.orgId ?? '';
  const { data: organization, isLoading, error } = useOrganizationQuery(orgId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-32 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (error) {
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

  if (!organization) {
    return null;
  }

  return (
    <section className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to dashboard</span>
      </Link>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h1 className="text-2xl font-semibold text-white">
          {organization.name}
        </h1>
        <p className="mt-1 text-sm text-slate-400">{organization.slug}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6">
        <div className="flex items-center gap-2 text-white">
          <FolderKanban className="h-5 w-5 text-sky-400" />
          <h2 className="text-base font-medium">Projects</h2>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          Project management is coming in the next implementation step.
        </p>
      </div>
    </section>
  );
}
