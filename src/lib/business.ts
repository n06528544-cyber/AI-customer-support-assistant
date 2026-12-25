import { SupabaseClient } from "@supabase/supabase-js";

export interface BusinessSettings {
  id: string;
  name: string;
  bot_name: string;
  tone: string;
  widget_key: string;
  allowed_domains: string[] | null;
  sensitive_topics: string[] | null;
  monthly_message_limit: number;
  max_answer_tokens: number;
  plan: string;
}

/** Look up a business by its public widget key (used by the unauthenticated chat API). */
export async function getBusinessByWidgetKey(
  supabase: SupabaseClient,
  widgetKey: string,
): Promise<BusinessSettings | null> {
  const { data, error } = await supabase
    .from("businesses")
    .select(
      "id,name,bot_name,tone,widget_key,allowed_domains,sensitive_topics,monthly_message_limit,max_answer_tokens,plan",
    )
    .eq("widget_key", widgetKey)
    .maybeSingle();
  if (error || !data) return null;
  return data as BusinessSettings;
}

/** Return the first business the given user belongs to (admin or agent). */
export async function getMembership(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ business: BusinessSettings; role: string } | null> {
  const { data, error } = await supabase
    .from("members")
    .select("role, businesses(*)")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const business = (data as any).businesses as BusinessSettings;
  if (!business) return null;
  return { business, role: (data as any).role };
}

export function domainAllowed(allowed: string[] | null, domain: string): boolean {
  if (!allowed || allowed.length === 0) return true;
  const d = domain.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase();
  return allowed.some((a) => {
    const ad = a.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase();
    return ad === d || d.endsWith(`.${ad}`);
  });
}
