# RJTU 航空気象（参考専用）

既存アプリとは独立したPWA。METAR有効期間90分、画面更新5分、METAR取得Actions約30分。APIのCORS制限のため、ActionsはNOAA/AWCを取得し、このディレクトリのmetar.jsonだけを変更時に保存。画面はCORS対応のraw.githubusercontent.com/mainのJSONを参照するため、ActionsのデータコミットでPages再ビルドを必要としない。取得失敗は保存値を残し、時刻が古い値を実況として使用しない。

滑走路真方位は[AIP Japan RJTU AD 2.12の原文写し](https://nagodede.github.io/aip/japan/documents/RJTU_full.pdf)のTHR座標から算出（有効2023-08-10）。01の南端36°30′24.99″N/139°52′13.17″E、19の北端36°31′19.96″N/139°52′18.68″E。AIPの真方位欄は未刊のため、算出値である旨を画面に明示。磁気偏角8°WはAIP 2022年の参考値としてのみ表示し、判定には加算しない。METARは[真方位・kt](https://aviationweather.gov/help/data/)、[Open-Meteo](https://open-meteo.com/en/docs)も地理的な風向として比較する。

モデル現在値は観測ではない。推定QNHは標高102.108mをAPIに指定した地表気圧から標準大気式で算出。モデルの海面更正気圧をQNHとみなさない。METAR欠測項目・未報ガストをモデルや平均風で補完しない。01/19/VRBは風の独自分類であり、滑走路運用の指定ではない。予報は次の正時から12枠、欠測枠も保持する。

検証：`node EniKrCAxy1b90Ctq/core.test.mjs` / `node EniKrCAxy1b90Ctq/browser.test.cjs`。METARデータ更新：`node EniKrCAxy1b90Ctq/update-metar.mjs`。外部依存なし。予報利用はOpen-Meteo無料利用条件（非商用）とCC BY 4.0出典表示に従う。
