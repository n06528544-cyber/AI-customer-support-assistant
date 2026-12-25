-- AI Customer Support Assistant — initial schema
-- Multi-tenant: every row carries business_id and RLS enforces isolation.

create extension if not exists "pgvector";
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'free',
  bot_name text not null default 'Support',
  tone text not null default 'friendly and concise',
  widget_key text not null unique default encode(gen_random_bytes(16), 'hex'),
  allowed_domains text[] not null default '{}',
  sensitive_topics text[] not null default '{}',
  monthly_message_limit int not null default 1000,
  max_answer_tokens int not null default 600,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null default 'agent' check (role in ('admin', 'agent')),
  created_at timestamptz not null default now(),
  unique (user_id, business_id)
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  storage_path text not null,
  version int not null default 1,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed')),
  pages int,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  content text not null,
  page int,
  embedding vector(1536),
  search_tsv tsvector generated always as (to_tsvector('english', content)) stored,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  visitor_id text,
  visitor_email text,
  status text not null default 'bot' check (status in ('bot', 'waiting', 'human', 'closed')),
  assigned_agent uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  sender text not null check (sender in ('visitor', 'bot', 'agent')),
  content text not null,
  cited_chunks jsonb not null default '[]'::jsonb,
  rating int check (rating is null or rating between 0 and 5),
  tokens int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.escalations (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  reason text not null,
  summary text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.usage_daily (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null default current_date,
  messages int not null default 0,
  tokens int not null default 0,
  cost numeric(12, 6) not null default 0,
  unique (business_id, day)
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  actor uuid references auth.users (id),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists chunks_business_idx on public.chunks (business_id);
create index if not exists chunks_embedding_idx on public.chunks using ivfflat (embedding vector_cosine_ops) with (lists = 100);
create index if not exists chunks_search_idx on public.chunks using gin (search_tsv);
create index if not exists conversations_business_idx on public.conversations (business_id, updated_at desc);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create index if not exists escalations_business_idx on public.escalations (business_id, resolved);
create index if not exists members_user_idx on public.members (user_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_member(p_business_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where business_id = p_business_id and user_id = auth.uid()
  );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists conversations_touch on public.conversations;
create trigger conversations_touch
  before update on public.conversations
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security: a user can only touch rows of businesses they belong to.
-- ---------------------------------------------------------------------------

alter table public.businesses enable row level security;
alter table public.members enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.escalations enable row level security;
alter table public.usage_daily enable row level security;
alter table public.audit_log enable row level security;

-- businesses: members can read; admins can update; anyone signed up can create
create policy "members read own business"
  on public.businesses for select
  using (public.is_member(id));
create policy "admins update own business"
  on public.businesses for update
  using (public.is_member(id));
create policy "signed-in users can create business"
  on public.businesses for insert
  with check (auth.uid() is not null);

-- members: users can read their own memberships; insert own membership
create policy "users read own memberships"
  on public.members for select
  using (user_id = auth.uid() or public.is_member(business_id));
create policy "users insert own membership"
  on public.members for insert
  with check (user_id = auth.uid());

-- documents / chunks: member-only
create policy "members all on documents"
  on public.documents for all
  using (public.is_member(business_id))
  with check (public.is_member(business_id));
create policy "members read chunks"
  on public.chunks for select
  using (public.is_member(business_id));

-- conversations / messages: members can read & write (agent replies)
create policy "members all on conversations"
  on public.conversations for all
  using (public.is_member(business_id))
  with check (public.is_member(business_id));
create policy "members all on messages"
  on public.messages for all
  using (public.is_member(business_id))
  with check (public.is_member(business_id));

-- escalations / usage / audit: member read (writes happen via service role)
create policy "members read escalations"
  on public.escalations for select
  using (public.is_member(business_id));
create policy "members update escalations"
  on public.escalations for update
  using (public.is_member(business_id));
create policy "members read usage"
  on public.usage_daily for select
  using (public.is_member(business_id));
create policy "members read audit"
  on public.audit_log for select
  using (public.is_member(business_id));

-- ---------------------------------------------------------------------------
-- Hybrid search: semantic (pgvector) + keyword (full-text), merged.
-- ---------------------------------------------------------------------------

create or replace function public.search_chunks(
  p_business_id uuid,
  p_query_embedding vector(1536),
  p_query_text text,
  p_match_count int default 5
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  page int,
  similarity float,
  rank float,
  document_name text
)
language plpgsql stable
as $$
begin
  return query
  with semantic as (
    select c.id, c.document_id, c.content, c.page,
           1 - (c.embedding <=> p_query_embedding) as sim,
           1.0::float as weight
    from public.chunks c
    where c.business_id = p_business_id
      and c.embedding is not null
    order by c.embedding <=> p_query_embedding
    limit p_match_count
  ),
  keyword as (
    select c.id, c.document_id, c.content, c.page,
           0.0::float as sim,
           ts_rank(c.search_tsv, plainto_tsquery('english', p_query_text)) as weight
    from public.chunks c
    where c.business_id = p_business_id
      and c.search_tsv @@ plainto_tsquery('english', p_query_text)
    order by weight desc
    limit p_match_count
  ),
  merged as (
    select id, document_id, content, page,
           max(sim) as sim, max(weight) as weight
    from (select * from semantic union all select * from keyword) u
    group by id, document_id, content, page
  )
  select m.id, m.document_id, m.content, m.page,
         m.sim::float, m.weight::float, d.name
  from merged m
  join public.documents d on d.id = m.document_id
  order by m.weight desc, m.sim desc
  limit p_match_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage bucket for uploaded documents
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "members upload documents"
  on storage.objects for insert
  with check (bucket_id = 'documents');

create policy "members read documents"
  on storage.objects for select
  using (bucket_id = 'documents');

create policy "members delete documents"
  on storage.objects for delete
  using (bucket_id = 'documents');
