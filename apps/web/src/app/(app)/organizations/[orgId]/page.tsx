'use client';

import { ArrowLeft, FolderKanban, Plus, Settings } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useOrganizationQuery } from '@/features/organizations/api';
import { useProjectsQuery } from '@/features/projects/api';
import { CreateProjectDialog } from '@/features/projects/create-project-dialog';
import { ApiClientError } from '@/lib/api-client';

export default function OrganizationDetailPage() {
  const params = useParams<{ orgId: string }>();
  const orgId = params?.orgId ?? '';
  const [dialogOpen, setDialogOpen] = useState(false);

  const {
    data: organization,
    isLoading: orgLoading,
    error: orgError,
  } = useOrganizationQuery(orgId);

  const {
    data: projects,
    isLoading: projectsLoading,
    error: projectsError,
  } = useProjectsQuery(orgId);

  if (orgLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-32 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (orgError) {
    const isNotFound =
      orgError instanceof ApiClientError && orgError.status === 404;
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
            : orgError instanceof ApiClientError
              ? orgError.message
              : 'Unable to load organization.'}
        </div>
      </div>
    );
  }

  if (!organization) {
    return null;
  }

  const projectsErrorMessage =
    projectsError instanceof ApiClientError
      ? projectsError.message
      : projectsError
        ? 'Unable to load projects.'
        : null;

  return (
    <section className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-sky-400 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to dashboard</span>
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">
            {organization.name}
          </h1>
          <p className="mt-1 text-sm text-slate-400">{organization.slug}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/organizations/${orgId}/settings`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </Link>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            <span>Create project</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 text-white">
          <FolderKanban className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg font-medium">Projects</h2>
        </div>

        {projectsLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50"
              />
            ))}
          </div>
        ) : projectsErrorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
          >
            {projectsErrorMessage}
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center">
            <p className="text-sm text-slate-400">
              No projects in this organization yet. Create one to get started.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <li key={project.id}>
                <Link
                  href={`/organizations/${orgId}/projects/${project.id}`}
                  className="block rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-sky-500/50 hover:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium text-white">{project.name}</h3>
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                      {project.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{project.slug}</p>
                  {project.description ? (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-300">
                      {project.description}
                    </p>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CreateProjectDialog
        orgId={orgId}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </section>
  );
}
