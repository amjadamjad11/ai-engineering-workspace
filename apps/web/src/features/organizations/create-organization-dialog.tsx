'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError } from '@/lib/api-client';
import { useCreateOrganizationMutation } from './api';

const createOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(150, 'Name must be at most 150 characters.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Slug is required.')
    .max(100, 'Slug must be at most 100 characters.')
    .regex(
      /^[a-z0-9-]+$/,
      'Slug may only contain lowercase letters, numbers, and hyphens.',
    ),
  logoUrl: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^https?:\/\/.+/.test(val),
      'Logo URL must be a valid http or https URL.',
    ),
});

type CreateOrgValues = z.infer<typeof createOrgSchema>;

interface CreateOrganizationDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateOrganizationDialog({
  open,
  onClose,
}: CreateOrganizationDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const createMutation = useCreateOrganizationMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateOrgValues>({
    resolver: zodResolver(createOrgSchema as never),
    defaultValues: { name: '', slug: '', logoUrl: '' },
  });

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  async function onSubmit(values: CreateOrgValues) {
    setServerError(null);
    try {
      await createMutation.mutateAsync({
        name: values.name,
        slug: values.slug,
        ...(values.logoUrl ? { logoUrl: values.logoUrl } : {}),
      });
      reset();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setServerError('An organization with this slug already exists.');
          return;
        }
        setServerError(err.message);
        return;
      }
      setServerError('Unable to create organization. Please try again.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-org-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="create-org-title" className="text-lg font-semibold text-white">
            Create organization
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="mt-5 space-y-4"
          noValidate
        >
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
              htmlFor="org-name"
              className="block text-sm font-medium text-slate-200"
            >
              Organization name
            </label>
            <input
              id="org-name"
              type="text"
              {...register('name')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="Acme Engineering"
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="org-slug"
              className="block text-sm font-medium text-slate-200"
            >
              Slug
            </label>
            <input
              id="org-slug"
              type="text"
              {...register('slug')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="acme-engineering"
            />
            {errors.slug ? (
              <p className="mt-1 text-xs text-red-400">{errors.slug.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="org-logo"
              className="block text-sm font-medium text-slate-200"
            >
              Logo URL <span className="text-xs text-slate-500">(optional)</span>
            </label>
            <input
              id="org-logo"
              type="url"
              {...register('logoUrl')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="https://example.com/logo.png"
            />
            {errors.logoUrl ? (
              <p className="mt-1 text-xs text-red-400">
                {errors.logoUrl.message}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
