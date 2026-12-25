import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { extractText } from "@/lib/extract";
import { chunkText } from "@/lib/chunks";
import { getAdapter } from "@/lib/ai/adapter";
import { captureException } from "@/lib/errors";

const BATCH = 100;

/**
 * Full document ingestion: download → extract → chunk → embed → store chunks →
 * flip status. Shared by the Inngest function and an inline fallback so uploads
 * still complete when Inngest isn't wired up.
 */
export async function runIngestion(input: {
  businessId: string;
  documentId: string;
  storagePath: string;
  name: string;
}): Promise<{ ok: boolean; chunks: number }> {
  const { businessId, documentId, storagePath, name } = input;
  const admin = createSupabaseAdmin();

  const markFailed = async (message: string) => {
    await admin
      .from("documents")
      .update({ status: "failed", error: message })
      .eq("id", documentId);
  };

  try {
    const { data: file, error: dlErr } = await admin.storage
      .from("documents")
      .download(storagePath);
    if (dlErr || !file) throw new Error(dlErr?.message ?? "File missing in storage");

    const buffer = new Uint8Array(await file.arrayBuffer());
    const { text, pages } = await extractText(name, buffer);
    if (!text.trim()) throw new Error("No extractable text (scanned PDF?)");

    const pieces = chunkText(text);
    const adapter = getAdapter();
    const embeddings: number[][] = [];
    for (let i = 0; i < pieces.length; i += BATCH) {
      const slice = pieces.slice(i, i + BATCH).map((c) => c.content);
      embeddings.push(...(await adapter.embed(slice)));
    }

    const rows = pieces.map((c, i) => ({
      business_id: businessId,
      document_id: documentId,
      content: c.content,
      page: c.page ?? null,
      embedding: embeddings[i],
    }));

    if (rows.length) {
      const { error: insErr } = await admin.from("chunks").insert(rows);
      if (insErr) throw insErr;
    }

    const { error: updErr } = await admin
      .from("documents")
      .update({ status: "ready", pages: pages ?? null, error: null })
      .eq("id", documentId);
    if (updErr) throw updErr;

    return { ok: true, chunks: rows.length };
  } catch (err) {
    captureException(err, { documentId, name });
    const message = err instanceof Error ? err.message : "Processing failed";
    await markFailed(message);
    throw err;
  }
}
