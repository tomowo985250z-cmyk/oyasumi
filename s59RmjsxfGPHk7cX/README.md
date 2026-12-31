# 年号・年齢

外部通信・ライブラリなしの独立PWA。早見表（明治以降・今年＋20年）、相互変換、生年月日と基準日による満年齢、学年・入学卒業年、家族登録、経過年数、長寿祝い、厄年、元号の相当年換算。日付は新暦1873〜2199年、内部形式はYYYY-MM-DD。改元年の年だけの指定は両元号を表示し、日付指定では改元日を判定する。未来の元号年は現在の元号が続く場合の参考表示。

満年齢は基準日開始時点。平年の2月29日生まれは3月1日から加齢。[文部科学省の学年説明](https://www.mext.go.jp/a_menu/shotou/shugaku/detail/1422233.htm)に従い4月1日生まれまでを早生まれとして計算。就学年数は一般的な6・3・3・4年。長寿祝い・厄年は数え年の慣習上の参考値。元号は[内閣府](https://www.cao.go.jp/others/soumu/gengou/index.html)と[国立天文台](https://eco2.mtk.nao.ac.jp/koyomi/wiki/CEF2BBCB2FB8B5B9E6.html)の改元資料を参照。

設定・家族情報だけを専用localStorageキー`oyasumi.s59RmjsxfGPHk7cX.v1`に保存。同名の家族の再登録は生年月日を更新。アンインストール・サイトデータ消去で保存内容は失われる。ネットワークは自身の静的ファイルのみ。Service Workerのキャッシュ範囲・保存キーは他アプリと分離。検索除外・トップから非リンク。

検証：`node s59RmjsxfGPHk7cX/core.test.mjs`、`node s59RmjsxfGPHk7cX/browser.test.cjs`。ブラウザーテストは既存の開発用Playwrightを使用。`YEAR_OFFLINE=1`でPWAインストール後に通信を切断して再読込・計算を確認する。実行時依存なし。
