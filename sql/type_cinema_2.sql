-- type を Movie から Cinema に変える ②(261208)。Cinema 表記のアプリを公開した「後」に実行する。
-- 既存の Movie をすべて Cinema に書き換え、既定値を Cinema に、入る値を Cinema・Drama だけに戻す。
update public.views set type = 'Cinema' where type = 'Movie';
alter table public.views alter column type set default 'Cinema';
alter table public.views drop constraint views_type_check;
alter table public.views add constraint views_type_check check (type in ('Cinema', 'Drama'));

-- 戻すとき(①②の前の状態へ):
-- alter table public.views drop constraint views_type_check;
-- update public.views set type = 'Movie' where type = 'Cinema';
-- alter table public.views alter column type set default 'Movie';
-- alter table public.views add constraint views_type_check check (type in ('Movie', 'Drama'));
