import { ApiErrorCode } from '@ai-workspace/shared';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-4 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300">
        Phase 5 Foundation
      </span>
      <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
        AI Engineering Workspace
      </h1>
      <p className="mt-4 max-w-xl text-sm text-slate-400 sm:text-base">
        Multi-tenant project management, team collaboration, and engineering
        workflows.
      </p>
      <p className="mt-6 text-xs text-slate-500">
        Shared contract check: {ApiErrorCode.UNAUTHORIZED}
      </p>
    </main>
  );
}
