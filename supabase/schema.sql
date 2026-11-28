-- Run in Supabase SQL Editor. Service-role server access bypasses RLS; never expose service role key.
create table if not exists public.plaid_items (
  item_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token_encrypted text not null,
  institution_name text,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists plaid_items_user_idx on public.plaid_items(user_id);

create table if not exists public.plaid_accounts (
  account_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.plaid_items(item_id) on delete cascade,
  name text not null,
  mask text,
  type text,
  subtype text,
  current_balance numeric,
  available_balance numeric,
  currency text,
  updated_at timestamptz not null default now()
);
create index if not exists plaid_accounts_user_idx on public.plaid_accounts(user_id);

create table if not exists public.plaid_transactions (
  transaction_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.plaid_items(item_id) on delete cascade,
  account_id text not null references public.plaid_accounts(account_id) on delete cascade,
  name text,
  merchant_name text,
  amount numeric not null,
  date date not null,
  category text,
  pending boolean default false,
  updated_at timestamptz not null default now()
);
create index if not exists plaid_tx_user_date_idx on public.plaid_transactions(user_id,date desc);

alter table public.plaid_items enable row level security;
alter table public.plaid_accounts enable row level security;
alter table public.plaid_transactions enable row level security;
-- No client policies: all bank data is accessed only by authenticated server routes.
