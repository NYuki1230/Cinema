-- type を Movie から Cinema に変える ①(261208)。アプリを公開する「前」に実行する。
-- 一時的に Movie・Cinema・Drama のどれでも入るようにする。データはまだ書き換えない。
alter table public.views drop constraint views_type_check;
alter table public.views add constraint views_type_check check (type in ('Movie', 'Cinema', 'Drama'));
