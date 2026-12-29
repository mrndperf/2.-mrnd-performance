create table if not exists public.orders (
 id uuid primary key, email text not null, vehicle text not null, engine text not null, ecu text,
 original_file_path text not null, original_file_name text not null, file_size bigint not null,
 product_ids text[], stripe_session_id text, stripe_payment_intent text,
 status text not null default 'awaiting_payment', paid_at timestamptz, created_at timestamptz not null default now()
);
alter table public.orders enable row level security;
-- Aucune policy publique : seul le service-role Netlify accède à cette table.
