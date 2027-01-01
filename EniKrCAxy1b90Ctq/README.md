# RJTU 航空気象（参考専用）

周辺観測：気象庁アメダス宇都宮41277。公開データの`latest_time.txt`と宇都宮のみの3時間ブロックJSONを起動・復帰・手動更新時に取得（CORS対応、サーバー更新・他アプリの変更なし）。風は10分間平均、16方位を真方位に変換し、m/sを1852mの海里に基づきktへ換算。品質フラグ0、30分以内、未来5分以内のみ使用。MSMの有効な取得データの同じJST時刻帯（正時〜59分）の風と比較し、両者3kt以上の場合のみ補足する。観測・MSMの方向判定に従来の滑走路分類を共用し、METAR・MSMの主判定や数値を上書きしない。取得失敗時は保存値を残すが補足を非表示にする。欠測・微風・古い値・対応するMSM時刻なしでも補足しない。

出典：[気象庁アメダス](https://www.jma.go.jp/bosai/amedas/)を加工して作成。[利用条件](https://www.jma.go.jp/jma/kishou/info/coment.html)の公共データ利用規約と出典・加工明示に従う。2026-12-31実通信で宇都宮41277の観測JSON・CORSを確認。補足テスト：`node EniKrCAxy1b90Ctq/amedas.test.mjs`、`WEATHER_AMEDAS=1 node EniKrCAxy1b90Ctq/browser.test.cjs`。

既存アプリとは独立したPWA。METAR有効期間90分、画面取得は起動・復帰・手動更新時のみ。表示中の定期取得・オンライン復帰だけでの取得は行わず、1分タイマーは古い情報を除外する再描画だけに使用する。METAR取得Actions約10分（実行遅延あり）。APIのCORS制限のため、ActionsはNOAA/AWCを並行取得し、最新の有効なRJTU電文を比較採用。このディレクトリのmetar.jsonだけを変更時に保存。画面はCORS対応のraw.githubusercontent.com/mainのJSONを参照するため、ActionsのデータコミットでPages再ビルドを必要としない。全配信元の取得失敗時は保存ファイルを残す。NIL・90分超・未来5分超・UTC日時不整合は実況として使用しない。日だけの電文から現在の月・年を推測せず、配信元の完全な観測日時を検証する。

滑走路真方位は[AIP Japan RJTU AD 2.12の原文写し](https://nagodede.github.io/aip/japan/documents/RJTU_full.pdf)のTHR座標から算出（有効2023-08-10）。01の南端36°30′24.99″N/139°52′13.17″E、19の北端36°31′19.96″N/139°52′18.68″E。AIPの真方位欄は未刊のため、算出値である旨を画面に明示。磁気偏角8°WはAIP 2022年の参考値としてのみ表示し、判定には加算しない。METARは[真方位・kt](https://aviationweather.gov/help/data/)、[Open-Meteo](https://open-meteo.com/en/docs)も地理的な風向として比較する。

モデル現在値は観測ではない。推定QNHは標高102.108mをAPIに指定した地表気圧から標準大気式で算出。モデルの海面更正気圧をQNHとみなさない。METAR欠測項目・未報ガストをモデルや平均風で補完しない。01/19/VRBは風の独自分類であり、滑走路運用の指定ではない。予報は次の正時から12枠、欠測枠も保持する。

検証：`node EniKrCAxy1b90Ctq/core.test.mjs` / `node EniKrCAxy1b90Ctq/browser.test.cjs`。METARデータ更新：`node EniKrCAxy1b90Ctq/update-metar.mjs`。外部依存なし。予報利用はOpen-Meteo無料利用条件（非商用）とCC BY 4.0出典表示に従う。

取得検証（2026-12-29 09:13 JST）：[AWC](https://aviationweather.gov/api/data/metar?ids=RJTU&format=json&hours=24)はHTTP 204（24時間内の該当データなし）。[NOAA](https://tgftp.nws.noaa.gov/data/observations/metar/stations/RJTU.TXT)はHTTP 200だが観測は2026-03-26 06:06 UTC（15:06 JST）、Last-Modifiedも同日で配信内容が古い。ブラウザーの直接取得に必要なCORSヘッダーも両者にないため、従来どおりActions経由を維持。

[IMOC RJTU](https://www.imoc.co.jp/SmartPhone/d/metar.php?Area=2&Lang=Eng&Port=RJTU) は気象庁由来の公開電文を毎時27分のActionsと手動実行時のみ確認。自動取得・再配信の明示的許諾は未確認であり、公開ページの事実データのみ使用する。取得失敗時は再試行を連打せず既存配信元に移行する。掲載の月日・時刻(JST)と電文のUTC時刻を照合し、48時間以内の掲載日時のみ年を補い、90分以内の電文を実況候補にする。NILは実況に使用しない。設定画面に出典を表示する。

シーリングのカードは有効なMETARがある場合のみ表示。BKN/OVC/VVの最低高度を使用し、「報告層なし」と「欠測」を区別。ガスト幅の表示・警戒判定は削除。取得元別の最新電文時刻・有効観測時刻・応答状態はmetar.jsonのprovidersと設定内に表示。配信比較テスト：`node EniKrCAxy1b90Ctq/update-metar.test.mjs`。

予報・推定は無料のOpen-Meteo Forecast APIで`models=jma_msm`を明示し、風向・風速・気温・気圧・降雨を優先取得。[JMA APIの項目説明](https://open-meteo.com/en/docs/jma-api)に従い、非対応のガスト・視程は従来のBest Match（BM）から同時刻の値のみ組み合わせる。BM補助値も現在値の有効性を確認し、欠測を0で埋めない。MSMに有効な保存値がないときは従来のBMへ切り替え、画面と設定に出典を表示。既存保存値は維持し、MSMは別キー`msm`に保存。METARの優先、警戒閾値は変更しない。

## 高解像度降水ナウキャスト

[気象庁「雨雲の動き」](https://www.jma.go.jp/bosai/nowc/)を本アプリで加工して作成。[気象庁の利用条件](https://www.jma.go.jp/jma/kishou/info/coment.html)と[公共データ利用規約1.0](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)に従い、出典・加工を明示する。公開データの無料利用にAPIキーは不要。公式説明は[高解像度降水ナウキャスト](https://www.jma.go.jp/jma/kishou/know/kurashi/highres_nowcast.html)を参照。ウェブ配信のURL・形式・CORSの継続保証はないため、取得失敗や未知の色は欠測とする。

実通信で時刻一覧N1/N2・hrpns PNG・hrpns_nd GeoJSONのHTTP 200と`Access-Control-Allow-Origin: *`を確認。公式ページが指定する設定XMLの`hrpns`（偶数ズーム・最大ネイティブz10）と`hrpns_nd`（GeoJSON）、公式凡例`legend_jp_normal_hrpns.svg`を照合した。PNGの透明を降水域なしと扱う前に、同時刻の欠測ポリゴンとその穴を検証する。

`core.mjs`の飛行場座標を共用し、z10の909/400、ピクセル219/75を読み取る。最新の同一解析基準の0〜60分（5分刻み）を最大13枠取得。3枠ずつ並行処理し、全体の取得制限15秒、定期取得・連続再試行なし。30分先まで250m、35〜60分先は1kmの予想。色区分はmm/hの範囲として表示し、架空の精密な数値は生成しない。雨雪の区別はしない。

基準が未来・15分超・不正な時刻の場合は使用しない。欠測・不明な色・失敗した枠を0で埋めず、5分間隔の正常な隣接枠だけで開始／終了の予想区間を表示する。欠測を挟んだ変化や厳密な降雨開始時刻を推定しない。全枠欠測・取得失敗時には保存ナウキャストを表示しない。取得済み情報も再描画時に鮮度を再確認する。01／19、METAR、12時間MSM/BM予報とは独立。

検証：`node EniKrCAxy1b90Ctq/nowcast.test.mjs`、`node EniKrCAxy1b90Ctq/nowcast.browser.test.cjs`（375/390px・両外観・欠測/古い情報/取得契機）、同スクリプト`--live`（実通信/CORS）、`--offline`（v19→v20のキャッシュ移行・他アプリのキャッシュ保存・オフライン）、`--live --public`（公開画面）。

## 天気・注意現象の表示

天気アイコンと文字は、実況のMETAR符号とモデルのWMO天気コードをそれぞれ判定する。晴れ・曇りは緑、通常の雨雪は黄、強い雨雪と霧はオレンジ、雷雨・激しい雨は赤、もやは黄、欠測は灰色。実際の視程による既存注意色が高い場合はそちらを優先する。欠測や視程だけから霧・雷・もやを作らない。METARの一時予報・備考は実況判定に含めない。WMOの対応は[Open-Meteoの公式コード表](https://open-meteo.com/en/docs)に従う。

降雨の注意色は20 mm/h未満を黄、20以上30未満をオレンジ、30以上を赤とするアプリ独自の表示。[気象庁の雨の強さの区分](https://www.jma.go.jp/jma/kishou/know/yougo_hp/amehyo.html)を参照し、気象警報の発表を示すものではない。ナウキャストは元の強度区分で判定し、実測の精密な降雨量を生成しない。

雷・霧・もや・降雨の期間は既存の予報・ナウキャスト欄内だけに表示する。降雨は有効なナウキャストの解析・5分予想を優先し、その先はMSM/BMの1時間予報を別に表示する。実況・モデル現在推定・ナウキャスト解析と予想を区別する。正時や5分格子を超える内挿はせず、欠測を跨がず、終了不明・継続を区別する。もやの将来予報はWMOコードにないため、実況BRがあっても終了を推測しない。翌日以降は月日を表示する。風・視程等の既存注意基準、01/19判定、取得契機は維持する。

追加検証：`node weather-color.test.mjs`、`node phenomena.test.mjs`、`node weather.browser.test.cjs`（375/390px・両外観・境界・欠測・日付跨ぎ）。キャッシュ移行はv20→v21。
