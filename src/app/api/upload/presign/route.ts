import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getMembership } from "@/lib/business";
import { runIngestion } from "@/lib/ingest";
import { inngest, DOCUMENT_CREATED } from "@/inngest/client";
import { captureException } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = [".pdf", ".txt", ".md", ".docx", ".doc", ".csv"];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Authenticated endpoint used by the dashboard. Returns a presigned URL so the
 * browser uploads straight to Supabase Storage (Vercel caps request bodies at
 * 4.5 MB). It then queues ingestion via Inngest, falling back to inline
 * processing if Inngest isn't configured.
 */
export async function POST(req: NextRequest) {
  const server = createSupabaseServerClient();
  const {
    data: { user },
  } = await server.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const member = await getMembership(server, user.id);
  if (!member) return NextResponse.json({ error: "No business" }, { status: 403 });

  const { name, type, size } = await req.json();
  const lower = (name || "").toLowerCase();
  if (!ALLOWED.some((ext) => lower.endsWith(ext)))
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  if (size > MAX_BYTES)
    return NextResponse.json({ error: "File too large (10 MB max)" }, { status: 400 });

  const admin = createSupabaseAdmin();
  const path = `${member.business.id}/${crypto.randomUUID()}-${name.replace(/[^\w.-]/g, "_")}`;

  const { data: signed, error: signErr } = await admin.storage
    .from("documents")
    .createSignedUploadUrl(path);
  if (signErr || !signed)
    return NextResponse.json({ error: signErr?.message ?? "Sign failed" }, { status: 500 });

  const { data: doc, error: docErr } = await admin
    .from("documents")
    .insert({
      business_id: member.business.id,
      name,
      storage_path: path,
      status: "queued",
      version: 1,
    })
    .select("id")
    .single();
  if (docErr || !doc)
    return NextResponse.json({ error: docErr?.message ?? "Insert failed" }, { status: 500 });

  const payload = {
    businessId: member.business.id,
    documentId: doc.id,
    storagePath: path,
    name,
  };

  let queued = "inngest";
  try {
    await inngest.send({ name: DOCUMENT_CREATED, data: payload });
  } catch (err) {
    // Inngest not configured — process inline so the demo still works.
    captureException(err, { fallback: "inline-ingest" });
    queued = "inline";
    runIngestion(payload).catch((e) => captureException(e));
  }

  return NextResponse.json({
    signedUrl: signed.signedUrl,
    path: signed.path,
    token: signed.token,
    documentId: doc.id,
    queued,
  });
}
