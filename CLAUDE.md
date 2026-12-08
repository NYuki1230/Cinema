# Cinema & Drama

観た映画とドラマを記録する Web アプリ(PWA)。自分専用。ひな形(`../app-template`)から作り、Books と同じ見た目と構成にそろえた。
画面は1つにまとめる(Overview・Log・Insights・For You を縦に並べ、右下の「＋ Add Title」でフォームを開く)。アプリの文言は英語、データの中身は日本語のままでよい。
共通のルールは `Resource/App Playbook.md` に従う。ここには、このアプリだけの決めごとを書く。

## 進め方

- 返答は日本語。短く、結論から。一度に聞く決めごとは1つ
- 見た目は `design/Revolut.md`(暗いモノクロ)に従う。`style.css` は Books と同じものに、このアプリの分を末尾に足している
- ビルド不要の HTML・CSS・JavaScript で作る(GitHub Pages でそのまま動く形)
- ファイルの削除と GitHub への公開は、実行前に必ず私に確認する
- 仕様の原本は Vault の `20_Projects/Cinema & Drama/Spec_261204.md`。仕様を変えるときは、先に仕様書を直す

## データと鍵

- Supabase は Books と同じプロジェクト。表は `views`(視聴記録)と `cinema_recs`(For You)。Books の表には触らない
- ログインした本人の行だけ読み書きできる(Row Level Security)。SQL の控えは `sql/views.sql` と `sql/cinema_recs.sql`
- 書き出した JSON はリポジトリに入れない。このフォルダの外(`../../Data/`)に置く
- アプリに入れてよい Supabase の値は、Project URL と publishable key(`sb_publishable_`)だけ
- secret key(`sb_secret_`)は、アプリにもリポジトリにも、チャットにも入れない

## views テーブル

`id`(text)、`user_id`、`type`(Cinema / Drama)、`title`、`director`、`genre`、`watched_on`、`method`、`rating`(1〜5)、`runtime`(分)、`rewatch`(true / false)、`memo`、`created_at`、`updated_at`

- 旧 Artifact から移した 288 件は、id が `v001`〜`v288`。JSON の取り込みでは、同じ `id` は二重に入れない
- 並び順: Watched の新しい順。日付のない記録は最後

## 計算と入力のルール

- Status(観ている途中・途中でやめた)は持たない。記録はすべて観終えたものとして扱う
- ドラマは1シーズンを1件として記録し、Watched には観終わった日を入れる
- 再視聴は観るたびに1件追加し、Rewatch に印を付ける。新しく追加するとき、同じ作品名があれば自動で印を付ける(外せる)
- Titles(作品数)は同じ作品名を1本として数え、Views は記録の件数で数える
- Hours Watched は全記録の Runtime の合計。Runtime が空欄(主にドラマ)は 0
- 日付のない記録(Filmarks から移した 36 件)は、総数と内訳には含め、年のグラフには含めない
- 「今日」と「今年」は日本時間で判断する
- Title は必須。全角の括弧は半角に直して保存する
- Method は Theater / Netflix / Prime Video / U-NEXT / Rental
- Type は Cinema / Drama(261208 に Movie から Cinema へ変更)。古い書き出しファイルや For You の Movie は Cinema として扱う
- Insights は2列で6枚(Views by Year・Hours by Year・By Genre・By Method・Top Directors・By Month)。枚数は偶数にそろえる。各グラフのタイトルの下に説明文は付けない
- 映画とドラマ、ジャンルは色分けせず、文字のラベルで示す。Cinema と Drama を分けるグラフ(Views by Year・Hours by Year・By Genre・By Method)だけ、凡例付きで色を使う。Cinema は青、Drama は紫のグラデーション。各グラフで一番多い項目(最大の年、横棒の1行目)だけ濃く、ほかは同じ色を薄く(40%)する
- Top Directors(12位まで)と By Month は Cinema と Drama を分けず、Books と同じく1位だけグラデーション

## For You

- `cinema_recs` の1行に JSON で置く。形は `{ "items": [{ "title", "type", "genre", "reason" }], "facts": [...] }`。items が Picks、facts が What I noticed として出る(Books と同じ)
- アプリ下の「Update For You」に貼って保存する。保存すると前の内容は上書きされ、アプリには残らない
- ログにある作品と、過去におすすめした作品は除く。過去のおすすめは `../../Data/Cinema For You History.md` に日付ごとに控える(公開リポジトリには置かない)
- 推測は推測として書く。推測はアプリには表示せず、チャットで伝える
