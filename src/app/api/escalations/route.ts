import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMembership } from "@/lib/business";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** List escalations for the agent's business. */
export async function GET() {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { data, error } = await server
    .from("escalations")
    .select("id,conversation_id,reason,summary,resolved,created_at")
    .eq("business_id", member.business.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ escalations: data });
}

/** Resolve an escalation (agent action). */
export async function PATCH(req: NextRequest) {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { id, resolved } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await server
    .from("escalations")
    .update({ resolved: resolved ?? true })
    .eq("id", id)
    .eq("business_id", member.business.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
