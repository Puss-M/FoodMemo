/**
 * Local Supabase connection details for the database test suites.
 *
 * The URL is safe to default (it is just where the local stack listens). The
 * keys are *not* defaulted: a hard-coded key in a test file is still a key in
 * the repository, and GitHub's push protection rejects the push outright. They
 * must come from the environment:
 *
 *   supabase start
 *   eval "$(supabase status -o env | sed 's/^/export /')"
 *   npm run test:db
 *
 * or, in CI, from `echo "SUPABASE_SERVICE_ROLE_KEY=..." >> $GITHUB_ENV`.
 */
export const LOCAL_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Run \`supabase start\` and export the values from ` +
        "`supabase status -o env`, then run this suite again.",
    );
  }
  return value;
}

export function localKeys(): { anonKey: string; serviceKey: string } {
  return {
    anonKey: required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceKey: required("SUPABASE_SERVICE_ROLE_KEY"),
  };
}
