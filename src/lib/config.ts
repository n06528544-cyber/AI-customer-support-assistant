/**
 * Centralised configuration. Every value is read from the environment so the
 * same build runs locally, on Vercel preview and in production. Secrets never
 * reach the browser (only the NEXT_PUBLIC_* values do).
 */

function intOr(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",

  aiProvider: (process.env.AI_PROVIDER ?? "mock").toLowerCase(),

  openai: {
    apiKey: process.env.OPENAI_API_KEY ?? "",
    baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    chatModel: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o-mini",
    embedModel: process.env.OPENAI_EMBED_MODEL ?? "text-embedding-3-small",
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY ?? "",
    model: process.env.ANTHROPIC_MODEL ?? "claude-3-5-haiku-latest",
  },

  embeddingDimensions: intOr("EMBEDDING_DIMENSIONS", 1536),

  upstash: {
    url: process.env.UPSTASH_REDIS_REST_URL ?? "",
    token: process.env.UPSTASH_REDIS_REST_TOKEN ?? "",
  },

  resend: {
    apiKey: process.env.RESEND_API_KEY ?? "",
    fromEmail: process.env.SUPPORT_FROM_EMAIL ?? "support@yourdomain.com",
  },

  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",

  inngest: {
    eventKey: process.env.INNGEST_EVENT_KEY ?? "",
    signingKey: process.env.INNGEST_SIGNING_KEY ?? "",
  },

  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};

export function hasSupabase(): boolean {
  return Boolean(config.supabaseUrl && config.supabaseAnonKey);
}

export function aiConfigured(): boolean {
  if (config.aiProvider === "mock") return true;
  if (config.aiProvider === "openai") return Boolean(config.openai.apiKey);
  if (config.aiProvider === "anthropic") return Boolean(config.anthropic.apiKey);
  return false;
}
