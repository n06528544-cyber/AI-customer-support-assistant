# AI Customer Support Assistant

A multi-tenant AI customer support assistant. Businesses upload documents
(PDF / Word / text); the assistant answers visitor questions using only those
documents — with cited sources — and hands off to a human agent when it
should. Everything is isolated per business.

## Architecture

```
Visitor site ── embed.js widget ──▶ Next.js API (Vercel)
                                       │
        ┌──────────────────────────────┼──────────────────────────────┐
        ▼                              ▼                              ▼
  Supabase Postgres            AI adapter (mock / OpenAI /     Upstash Redis
  + pgvector (RAG search)      Anthropic) — one interface      (rate limits)
        │                              │
  Supabase Auth + Storage        Inngest (document ingestion
  + Realtime (agent inbox)       background jobs)
```

- **App**: Next.js 14 (App Router) + TypeScript, deployed on Vercel.
- **Data**: Supabase Postgres with `pgvector`. Hybrid semantic + keyword
  search via the `search_chunks` RPC, always filtered by `business_id`.
- **Auth / storage**: Supabase Auth + a private `documents` bucket.
- **AI**: one adapter interface (`src/lib/ai/adapter.ts`). `AI_PROVIDER=mock`
  (default) returns deterministic demo answers so the app runs with **no API
  key**; set `AI_PROVIDER=openai` + `OPENAI_API_KEY` for real answers.
- **Jobs**: Inngest runs document ingestion (extract → chunk → embed →
  store). If Inngest isn't configured, ingestion falls back to inline.
- **Rate limits**: Upstash Redis, with an in-memory fallback.
- **Email**: Resend (optional; no-op without a key).

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in Supabase keys
npm run dev                  # http://localhost:3000
```

### Database

Apply the schema in `supabase/migrations/`:

```bash
# Option A — Supabase CLI
supabase link --project-ref <ref>
supabase db push

# Option B — paste the SQL into the Supabase SQL editor
```

Then create a private Storage bucket named `documents` (the migration does
this for you).

### Environment variables

See [`.env.example`](.env.example). The only required ones for a working
demo are the three Supabase values. Everything else degrades gracefully.

## How a question is answered

1. The widget calls `POST /api/chat` with its public widget key + domain.
2. The server validates the key, domain allow-list and rate limit.
3. The question is embedded and `search_chunks` returns the top 5 chunks for
   that business (semantic + keyword, merged).
4. If nothing relevant is found, the visitor is escalated to a human.
5. Otherwise the AI answers **only** from those chunks, with sources, and the
   message + token cost are saved.

Human handoff triggers: the visitor asks for a human, the topic is sensitive
(refunds / legal / …), two unhelpful ratings, or no relevant document.

## Deploy

- **Vercel**: import the repo; set the env vars from `.env.example`. The
  `main` branch is production; PRs get preview deployments.
- **Supabase**: create a project, apply migrations, copy the URL + keys into
  Vercel. Use a separate project for test vs prod.

## Project layout

```
src/
  app/            pages + API routes (chat, widget config, upload, inbox…)
  lib/            supabase clients, AI adapter, chunking, search, rate limit
  inngest/        background document-ingestion function
public/embed.js   the embeddable chat widget
supabase/migrations/  versioned SQL schema + RLS
```
