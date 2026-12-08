-- views 表から status 列を消す(261207)。261208 に実行済み(views.sql からも status を外した)。Status は使わないことにしたため。
-- 必ず、status を外したアプリを GitHub に公開したあとで実行する。先に消すと、公開中のアプリが保存できなくなる。
-- 列の削除は元に戻せない。Supabase の SQL Editor で実行する。
alter table public.views drop column status;
