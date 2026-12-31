# RJTU 航空気象（参考専用）

周辺観測：気象庁アメダス宇都宮41277。公開データの`latest_time.txt`と宇都宮のみの3時間ブロックJSONを画面の既存10分更新で取得（CORS対応、サーバー更新・他アプリの変更なし）。風は10分間平均、16方位を真方位に変換し、m/sを1852mの海里に基づきktへ換算。品質フラグ0、30分以内、未来5分以内のみ使用。MSMの有効な取得データの同じJST時刻帯（正時〜59分）の風と比較し、両者3kt以上の場合のみ補足する。観測・MSMの方向判定に従来の滑走路分類を共用し、METAR・MSMの主判定や数値を上書きしない。取得失敗時は保存値を残すが補足を非表示にする。欠測・微風・古い値・対応するMSM時刻なしでも補足しない。

出典：[気象庁アメダス](https://www.jma.go.jp/bosai/amedas/)を加工して作成。[利用条件](https://www.jma.go.jp/jma/kishou/info/coment.html)の公共データ利用規約と出典・加工明示に従う。2026-12-31実通信で宇都宮41277の観測JSON・CORSを確認。補足テスト：`node EniKrCAxy1b90Ctq/amedas.test.mjs`、`WEATHER_AMEDAS=1 node EniKrCAxy1b90Ctq/browser.test.cjs`。

既存アプリとは独立したPWA。METAR有効期間90分、画面取得10分、METAR取得Actions約10分（実行遅延あり）。APIのCORS制限のため、ActionsはNOAA/AWCを並行取得し、最新の有効なRJTU電文を比較採用。このディレクトリのmetar.jsonだけを変更時に保存。画面はCORS対応のraw.githubusercontent.com/mainのJSONを参照するため、ActionsのデータコミットでPages再ビルドを必要としない。全配信元の取得失敗時は保存ファイルを残す。NIL・90分超・未来5分超・UTC日時不整合は実況として使用しない。日だけの電文から現在の月・年を推測せず、配信元の完全な観測日時を検証する。

滑走路真方位は[AIP Japan RJTU AD 2.12の原文写し](https://nagodede.github.io/aip/japan/documents/RJTU_full.pdf)のTHR座標から算出（有効2023-08-10）。01の南端36°30′24.99″N/139°52′13.17″E、19の北端36°31′19.96″N/139°52′18.68″E。AIPの真方位欄は未刊のため、算出値である旨を画面に明示。磁気偏角8°WはAIP 2022年の参考値としてのみ表示し、判定には加算しない。METARは[真方位・kt](https://aviationweather.gov/help/data/)、[Open-Meteo](https://open-meteo.com/en/docs)も地理的な風向として比較する。

モデル現在値は観測ではない。推定QNHは標高102.108mをAPIに指定した地表気圧から標準大気式で算出。モデルの海面更正気圧をQNHとみなさない。METAR欠測項目・未報ガストをモデルや平均風で補完しない。01/19/VRBは風の独自分類であり、滑走路運用の指定ではない。予報は次の正時から12枠、欠測枠も保持する。

検証：`node EniKrCAxy1b90Ctq/core.test.mjs` / `node EniKrCAxy1b90Ctq/browser.test.cjs`。METARデータ更新：`node EniKrCAxy1b90Ctq/update-metar.mjs`。外部依存なし。予報利用はOpen-Meteo無料利用条件（非商用）とCC BY 4.0出典表示に従う。

取得検証（2026-12-29 09:13 JST）：[AWC](https://aviationweather.gov/api/data/metar?ids=RJTU&format=json&hours=24)はHTTP 204（24時間内の該当データなし）。[NOAA](https://tgftp.nws.noaa.gov/data/observations/metar/stations/RJTU.TXT)はHTTP 200だが観測は2026-03-26 06:06 UTC（15:06 JST）、Last-Modifiedも同日で配信内容が古い。ブラウザーの直接取得に必要なCORSヘッダーも両者にないため、従来どおりActions経由を維持。

[IMOC RJTU](https://www.imoc.co.jp/SmartPhone/d/metar.php?Area=2&Lang=Eng&Port=RJTU) は気象庁由来の公開電文を毎時27分のActionsと手動実行時のみ確認。自動取得・再配信の明示的許諾は未確認であり、公開ページの事実データのみ使用する。取得失敗時は再試行を連打せず既存配信元に移行する。掲載の月日・時刻(JST)と電文のUTC時刻を照合し、48時間以内の掲載日時のみ年を補い、90分以内の電文を実況候補にする。NILは実況に使用しない。設定画面に出典を表示する。

シーリングのカードは有効なMETARがある場合のみ表示。BKN/OVC/VVの最低高度を使用し、「報告層なし」と「欠測」を区別。ガスト幅の表示・警戒判定は削除。取得元別の最新電文時刻・有効観測時刻・応答状態はmetar.jsonのprovidersと設定内に表示。配信比較テスト：`node EniKrCAxy1b90Ctq/update-metar.test.mjs`。

予報・推定は無料のOpen-Meteo Forecast APIで`models=jma_msm`を明示し、風向・風速・気温・気圧・降雨を優先取得。[JMA APIの項目説明](https://open-meteo.com/en/docs/jma-api)に従い、非対応のガスト・視程は従来のBest Match（BM）から同時刻の値のみ組み合わせる。BM補助値も現在値の有効性を確認し、欠測を0で埋めない。MSMに有効な保存値がないときは従来のBMへ切り替え、画面と設定に出典を表示。既存保存値は維持し、MSMは別キー`msm`に保存。METARの優先、警戒閾値、10分更新は変更しない。
