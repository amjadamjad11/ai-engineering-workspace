'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError } from '@/lib/api-client';
import { useCreateProjectMutation } from './api';

const createProjectSchema = z.object({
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
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be at most 5000 characters.')
    .optional(),
});

type CreateProjectValues = z.infer<typeof createProjectSchema>;

interface CreateProjectDialogProps {
  orgId: string;
  open: boolean;
  onClose: () => void;
}

export function CreateProjectDialog({
  orgId,
  open,
  onClose,
}: CreateProjectDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const createMutation = useCreateProjectMutation(orgId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateProjectValues>({
    resolver: zodResolver(createProjectSchema as never),
    defaultValues: { name: '', slug: '', description: '' },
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

  async function onSubmit(values: CreateProjectValues) {
    setServerError(null);
    try {
      await createMutation.mutateAsync({
        name: values.name,
        slug: values.slug,
        ...(values.description ? { description: values.description } : {}),
      });
      reset();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setServerError(
            'A project with this slug already exists in this organization.',
          );
          return;
        }
        setServerError(err.message);
        return;
      }
      setServerError('Unable to create project. Please try again.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2
            id="create-project-title"
            className="text-lg font-semibold text-white"
          >
            Create project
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
              htmlFor="project-name"
              className="block text-sm font-medium text-slate-200"
            >
              Project name
            </label>
            <input
              id="project-name"
              type="text"
              {...register('name')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="Core Backend API"
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="project-slug"
              className="block text-sm font-medium text-slate-200"
            >
              Slug
            </label>
            <input
              id="project-slug"
              type="text"
              {...register('slug')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="core-backend-api"
            />
            {errors.slug ? (
              <p className="mt-1 text-xs text-red-400">{errors.slug.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="project-description"
              className="block text-sm font-medium text-slate-200"
            >
              Description{' '}
              <span className="text-xs text-slate-500">(optional)</span>
            </label>
            <textarea
              id="project-description"
              rows={3}
              {...register('description')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              placeholder="Brief summary of this project."
            />
            {errors.description ? (
              <p className="mt-1 text-xs text-red-400">
                {errors.description.message}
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
