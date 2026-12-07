-- Cinema & Drama の視聴記録(views)。Books と同じ Supabase プロジェクトに足す。
-- Supabase の SQL Editor で実行する。実行したら、このファイルを「実行済みの控え」として残す。
create table public.views (
  id         text primary key default gen_random_uuid()::text,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type       text not null default 'Movie' check (type in ('Movie', 'Drama')),
  title      text not null,
  director   text not null default '',
  genre      text not null default '',
  watched_on date,
  method     text not null default '',
  status     text not null default 'Finished' check (status in ('Watching', 'Finished', 'Dropped')),
  rating     smallint check (rating between 1 and 5),
  runtime    integer check (runtime > 0),
  rewatch    boolean not null default false,
  memo       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index views_user_id_idx on public.views (user_id);

-- 権限: ログインした人(authenticated)だけに許す。新しい表には、権限が自動では付かない。
grant select, insert, update, delete on public.views to authenticated;

-- ルール(Row Level Security): ログインした本人の行だけ読み書きできる
alter table public.views enable row level security;

create policy "own rows: select" on public.views
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "own rows: insert" on public.views
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own rows: update" on public.views
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own rows: delete" on public.views
  for delete to authenticated
  using ((select auth.uid()) = user_id);
