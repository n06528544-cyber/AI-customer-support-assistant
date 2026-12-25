import { SupabaseClient } from "@supabase/supabase-js";

export interface RetrievedChunk {
  id: string;
  document_id: string;
  content: string;
  page: number | null;
  similarity: number;
  rank: number;
  document_name: string | null;
}

/**
 * Retrieve the most relevant chunks for a business using semantic (pgvector)
 * and keyword (full-text) search, then merge the two result sets and keep the
 * best `limit`. Every query is scoped to a single business_id so one business
 * can never read another's data.
 */
export async function retrieveChunks(
  supabase: SupabaseClient,
  businessId: string,
  embedding: number[],
  queryText: string,
  limit = 5,
): Promise<RetrievedChunk[]> {
  const { data, error } = await supabase.rpc("search_chunks", {
    p_business_id: businessId,
    p_query_embedding: embedding,
    p_query_text: queryText,
    p_match_count: limit,
  });
  if (error) throw error;
  return (data ?? []) as RetrievedChunk[];
}
