export const SITE_CONFIG = Object.freeze({
  supabaseUrl: "https://kqvygoqctzaxvbmiofqz.supabase.co",
  supabaseAnonKey: "sb_publishable_yNR4dE4QC305t6T-94-cqw_bWcli8tD",
  adminEmail: "shahakhilesh856@gmail.com",
});

export function isSupabaseConfigured() {
  return Boolean(
    SITE_CONFIG.supabaseUrl.trim() &&
    SITE_CONFIG.supabaseAnonKey.trim() &&
    !SITE_CONFIG.supabaseUrl.includes("YOUR_PROJECT")
  );
}
