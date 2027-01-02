-- MR.ND PERFORMANCE — base de données V1
-- Script idempotent : peut être réexécuté sans supprimer les commandes.
-- À exécuter dans le SQL Editor du projet Supabase retenu.

create extension if not exists pgcrypto;

create table if not exists public.ecu_orders (
  id uuid primary key default gen_random_uuid(),
  customer_email text not null,
  customer_name text,
  vehicle text not null,
  engine text not null,
  ecu text,
  original_file_path text not null,
  original_file_name text,
  original_file_size bigint,
  final_file_path text,
  final_file_name text,
  service_id text,
  service_name text,
  amount_cents integer,
  currency text not null default 'eur',
  stripe_session_id text,
  stripe_payment_intent_id text,
  payment_status text not null default 'unpaid',
  order_status text not null default 'awaiting_upload',
  customer_note text,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  delivered_at timestamptz,
  expires_at timestamptz
);

-- Ajouts non destructifs pour une base qui contiendrait déjà l'ancienne table.
alter table public.ecu_orders add column if not exists customer_name text;
alter table public.ecu_orders add column if not exists original_file_name text;
alter table public.ecu_orders add column if not exists original_file_size bigint;
alter table public.ecu_orders add column if not exists final_file_name text;
alter table public.ecu_orders add column if not exists amount_cents integer;
alter table public.ecu_orders add column if not exists service_id text;
alter table public.ecu_orders add column if not exists currency text not null default 'eur';
alter table public.ecu_orders add column if not exists stripe_payment_intent_id text;
alter table public.ecu_orders add column if not exists customer_note text;
alter table public.ecu_orders add column if not exists admin_note text;
alter table public.ecu_orders add column if not exists updated_at timestamptz not null default now();
alter table public.ecu_orders add column if not exists expires_at timestamptz;

-- Table d'habilitation : seul un utilisateur Auth ajouté explicitement devient administrateur.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

-- Journal d'audit sans exposer les fichiers ni les secrets.
create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.ecu_orders(id) on delete cascade,
  event_type text not null,
  event_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ecu_orders_created_at_idx on public.ecu_orders(created_at desc);
create index if not exists ecu_orders_status_idx on public.ecu_orders(order_status, payment_status);
create unique index if not exists ecu_orders_stripe_session_uidx
  on public.ecu_orders(stripe_session_id) where stripe_session_id is not null;
create index if not exists order_events_order_id_idx on public.order_events(order_id, created_at desc);

alter table public.ecu_orders enable row level security;
alter table public.admin_users enable row level security;
alter table public.order_events enable row level security;

-- Aucune politique client n'est créée pour les commandes et les événements :
-- les fonctions serveur autorisées utilisent la clé service-role uniquement côté serveur.
-- Un administrateur authentifié peut lire sa propre entrée d'habilitation.
drop policy if exists "admin can read own admin record" on public.admin_users;
create policy "admin can read own admin record"
  on public.admin_users for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Les commandes et événements restent non accessibles aux clients directs.
-- L'ajout d'administrateurs se fait par une opération côté serveur / SQL contrôlée,
-- jamais depuis le navigateur public.

-- Bucket privé dédié créé dans Storage : mrnd-ecu-private.
-- Limite configurée : 8 Mo. Les fichiers originaux et finaux ne doivent jamais être publics.
-- L'ancien bucket `ecu clients` est conservé sans changement.
