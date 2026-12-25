import { inngest, DOCUMENT_CREATED } from "./client";
import { runIngestion } from "@/lib/ingest";

/** Background job wrapper around the shared ingestion logic. */
export const processDocument = inngest.createFunction(
  { id: "process-document", retries: 2, timeouts: { finish: "5m" } },
  { event: DOCUMENT_CREATED },
  async ({ event }) => {
    return runIngestion(event.data);
  },
);

export const functions = [processDocument];
