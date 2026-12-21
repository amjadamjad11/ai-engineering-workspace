import type { ApiResponse, Organization } from '@ai-workspace/shared';
import { redirect } from 'next/navigation';
import { getPublicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface OrganizationsLoadResult {
  organizations: Organization[];
  errorMessage: string | null;
}

async function loadOrganizations(
  accessToken: string,
): Promise<OrganizationsLoadResult> {
  const { apiUrl } = getPublicEnv();

  try {
    const response = await fetch(`${apiUrl}/organizations`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

    if (response.status === 401) {
      return {
        organizations: [],
        errorMessage: 'Your session is invalid or expired. Please sign in again.',
      };
    }

    if (response.status === 403) {
      return {
        organizations: [],
        errorMessage:
          'Your account is not active or lacks permission to access organizations.',
      };
    }

    if (!response.ok) {
      return {
        organizations: [],
        errorMessage: `Unable to load organizations (HTTP ${response.status}).`,
      };
    }

    const payload = (await response.json()) as ApiResponse<Organization[]>;
    return {
      organizations: Array.isArray(payload.data) ? payload.data : [],
      errorMessage: null,
    };
  } catch {
    return {
      organizations: [],
      errorMessage: 'Unable to reach the API server.',
    };
  }
}

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    redirect('/login');
  }

  const { organizations, errorMessage } = await loadOrganizations(
    session.access_token,
  );

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">
          Your active organizations in AI Engineering Workspace.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {errorMessage}
        </div>
      ) : organizations.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          You do not belong to any organizations yet.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((org) => (
            <li
              key={org.id}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
            >
              <h2 className="font-medium text-white">{org.name}</h2>
              <p className="mt-1 text-xs text-slate-400">{org.slug}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
