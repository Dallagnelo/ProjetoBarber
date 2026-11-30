// Descobre se o login com Google esta ligado no Supabase (Authentication > Providers)
export async function googleLoginEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      next: { revalidate: 300 },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { external?: Record<string, boolean> };
    return !!data.external?.google;
  } catch {
    return false;
  }
}
