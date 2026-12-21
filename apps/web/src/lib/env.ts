export interface PublicEnv {
  apiUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function readRequiredUrl(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid URL in environment variable: ${name}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid URL protocol in environment variable ${name}: must be http or https`,
    );
  }
  return trimmed.replace(/\/+$/, '');
}

function readRequiredString(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed;
}

export function getPublicEnv(): PublicEnv {
  return {
    apiUrl: readRequiredUrl(
      process.env.NEXT_PUBLIC_API_URL,
      'NEXT_PUBLIC_API_URL',
    ),
    supabaseUrl: readRequiredUrl(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      'NEXT_PUBLIC_SUPABASE_URL',
    ),
    supabaseAnonKey: readRequiredString(
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    ),
  };
}
