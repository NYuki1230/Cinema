-- ジャンル「Drama」を「Human Story」に変える(261208)。Type の Drama と紛らわしいため。
-- アプリの変更は不要。Supabase の SQL Editor で実行する。
update public.views set genre = 'Human Story' where genre = 'Drama';

-- 戻すとき(Human Story はこの変更で初めて使う名前なので、そのまま戻せる):
-- update public.views set genre = 'Drama' where genre = 'Human Story';
