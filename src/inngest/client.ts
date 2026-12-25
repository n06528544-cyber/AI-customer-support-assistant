import { Inngest } from "inngest";

/**
 * Inngest client. Background jobs (document ingestion, retries, alerts) run here.
 * Set INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY in production; locally it works
 * with the dev server (`npx inngest-cli dev`).
 */
export const inngest = new Inngest({ id: "ai-support-assistant" });

export const DOCUMENT_CREATED = "document/created";
