create extension if not exists pgcrypto;

create table if not exists public.ecu_orders (
  id uuid primary key default gen_random_uuid(),
  customer_email text not null,
  vehicle text not null,
  engine text not null,
  ecu text,
  original_file_path text not null,
  final_file_path text,
  service_name text,
  amount_eur numeric(10,2),
  stripe_session_id text,
  payment_status text not null default 'unpaid',
  order_status text not null default 'awaiting_payment',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  delivered_at timestamptz
);

alter table public.ecu_orders add column if not exists customer_email text;
alter table public.ecu_orders add column if not exists vehicle text;
alter table public.ecu_orders add column if not exists engine text;
alter table public.ecu_orders add column if not exists ecu text;
alter table public.ecu_orders add column if not exists original_file_path text;
alter table public.ecu_orders add column if not exists final_file_path text;
alter table public.ecu_orders add column if not exists service_name text;
alter table public.ecu_orders add column if not exists amount_eur numeric(10,2);
alter table public.ecu_orders add column if not exists stripe_session_id text;
alter table public.ecu_orders add column if not exists payment_status text not null default 'unpaid';
alter table public.ecu_orders add column if not exists order_status text not null default 'awaiting_payment';
alter table public.ecu_orders add column if not exists created_at timestamptz not null default now();
alter table public.ecu_orders add column if not exists paid_at timestamptz;
alter table public.ecu_orders add column if not exists delivered_at timestamptz;

alter table public.ecu_orders enable row level security;
-- Aucun accès public : les fonctions Netlify utilisent uniquement la clé service role côté serveur.
