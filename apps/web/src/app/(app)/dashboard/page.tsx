'use client';

import { Building2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useOrganizationsQuery } from '@/features/organizations/api';
import { CreateOrganizationDialog } from '@/features/organizations/create-organization-dialog';
import { ApiClientError } from '@/lib/api-client';

export default function DashboardPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data: organizations, isLoading, error } = useOrganizationsQuery();

  const errorMessage =
    error instanceof ApiClientError
      ? error.message
      : error
        ? 'Unable to load organizations.'
        : null;

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Organizations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Select an organization or create a new workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500"
        >
          <Plus className="h-4 w-4" />
          <span>Create organization</span>
        </button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {errorMessage}
        </div>
      ) : !organizations || organizations.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-500" />
          <h2 className="mt-3 text-base font-medium text-white">
            No organizations yet
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Create your first organization to start managing projects and tasks.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((org) => (
            <li key={org.id}>
              <Link
                href={`/organizations/${org.id}`}
                className="block rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-sky-500/50 hover:bg-slate-900"
              >
                <h2 className="font-medium text-white">{org.name}</h2>
                <p className="mt-1 text-xs text-slate-400">{org.slug}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateOrganizationDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </section>
  );
}
