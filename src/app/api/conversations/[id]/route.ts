import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMembership } from "@/lib/business";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fetch a single conversation and its messages (agent view). */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
) {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { data: conv, error: convErr } = await server
    .from("conversations")
    .select("id,status,visitor_id,visitor_email,created_at,updated_at")
    .eq("id", params.id)
    .eq("business_id", member.business.id)
    .maybeSingle();
  if (convErr) return NextResponse.json({ error: convErr.message }, { status: 500 });
  if (!conv) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: messages, error: msgErr } = await server
    .from("messages")
    .select("id,sender,content,cited_chunks,rating,created_at")
    .eq("conversation_id", params.id)
    .order("created_at", { ascending: true });
  if (msgErr) return NextResponse.json({ error: msgErr.message }, { status: 500 });

  return NextResponse.json({ conversation: conv, messages });
}

/** Agent reply: appends an agent message and marks the conversation human. */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { content } = await req.json();
  if (!content || !String(content).trim())
    return NextResponse.json({ error: "content required" }, { status: 400 });

  const { data: conv, error: convErr } = await server
    .from("conversations")
    .select("id")
    .eq("id", params.id)
    .eq("business_id", member.business.id)
    .maybeSingle();
  if (convErr) return NextResponse.json({ error: convErr.message }, { status: 500 });
  if (!conv) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: msg, error: msgErr } = await server
    .from("messages")
    .insert({
      conversation_id: params.id,
      business_id: member.business.id,
      sender: "agent",
      content: String(content).trim(),
    })
    .select("id,sender,content,created_at")
    .single();
  if (msgErr) return NextResponse.json({ error: msgErr.message }, { status: 500 });

  await server
    .from("conversations")
    .update({ status: "human", updated_at: new Date().toISOString() })
    .eq("id", params.id);

  return NextResponse.json({ message: msg });
}
