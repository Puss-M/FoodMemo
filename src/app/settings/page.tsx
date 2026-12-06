import { notFound } from "next/navigation";
import { getAuthenticatedUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfile } from "@/services/feed";
import SettingsForm from "@/components/SettingsForm";

/**
 * Settings.
 *
 * Now a server component: the page redirects unauthenticated visitors before
 * any HTML is sent (it used to render then redirect from a client effect) and
 * the profile arrives pre-loaded instead of after a client round trip.
 */
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getAuthenticatedUser();
  if (!user) notFound();

  const supabase = await createSupabaseServerClient();
  const profile = await getProfile(supabase, user.id);
  if (!profile) notFound();

  return (
    <SettingsForm
      initialUsername={profile.username}
      initialBio={profile.bio ?? ""}
      email={user.email ?? ""}
    />
  );
}
