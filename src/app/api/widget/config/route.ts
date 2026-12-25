import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getBusinessByWidgetKey, domainAllowed } from "@/lib/business";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public endpoint the chat widget calls first: validates the widget key + the
 * hosting domain, enforces a rate limit, and returns the bot's public settings.
 * The widget key is treated as public but only listed domains may use it.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const widgetKey = url.searchParams.get("widgetKey") ?? "";
  const domain = url.searchParams.get("domain") ?? req.headers.get("origin") ?? "";

  if (!widgetKey) {
    return NextResponse.json({ error: "widgetKey required" }, { status: 400 });
  }

  const rl = await rateLimit(`cfg:${widgetKey}:${domain}`, 60, 60);
  if (!rl.success) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }

  const admin = createSupabaseAdmin();
  const business = await getBusinessByWidgetKey(admin, widgetKey);
  if (!business) {
    return NextResponse.json({ error: "Unknown widget key" }, { status: 404 });
  }
  if (!domainAllowed(business.allowed_domains, domain)) {
    return NextResponse.json({ error: "Domain not allowed" }, { status: 403 });
  }

  return NextResponse.json({
    businessId: business.id,
    botName: business.bot_name,
    tone: business.tone,
    sensitiveTopics: business.sensitive_topics ?? [],
    maxAnswerTokens: business.max_answer_tokens,
  });
}
