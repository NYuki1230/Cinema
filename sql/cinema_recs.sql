-- Cinema & Drama の For You(cinema_recs)。1人1行、中身は JSON。
-- Books の recs とは別の表にする(user_id が主キーなので、同じ表には入らない)。
-- アプリの「Update For You」から、自分の行だけ書ける。
create table public.cinema_recs (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  content    jsonb not null,
  updated_on date not null default current_date
);

grant select, insert, update on public.cinema_recs to authenticated;

alter table public.cinema_recs enable row level security;

create policy "own row: select" on public.cinema_recs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "own row: insert" on public.cinema_recs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "own row: update" on public.cinema_recs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
