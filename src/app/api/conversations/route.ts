import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMembership } from "@/lib/business";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Agent inbox: list the agent's business conversations (newest first). */
export async function GET() {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { data, error } = await server
    .from("conversations")
    .select("id,status,visitor_id,visitor_email,created_at,updated_at")
    .eq("business_id", member.business.id)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ conversations: data });
}
