# 整備 単位換算

依存ライブラリなしの独立したPWA。`units.mjs` はDOM・保存機能に依存せず、将来maintenanceへ取り込める換算モデルです。既存アプリの保存領域は使用しません。

寸法のin入力のみ小数／分数を切り替え可能。整数部・分子・分母を選び、同じテンキーで入力します。`3/16`・`1 1/4`の貼り付けにも対応し、分母0は換算しません。`browser.test.cjs --fractions`で分数入力の画面・操作・オフライン動作を検証します。

国際インチ 0.0254 m、国際フィート 0.3048 m、国際ポンド 0.45359237 kg、標準重力 9.80665 m/s²から力・トルク・psiを導出。1 in-oz = 1/16 in-lb、1 cN·m = 1 N·cm = 0.01 N·m。1 mil = 0.001 in、質量1 oz = 1/16 lb。米液量1 US gal = 3.785411784 L = 4 US qt = 8 US pt = 128 US fl oz、1 mL = 1 cc = 1 cm³。振動速度1 IPS = 25.4 mm/s = 2.54 cm/s = 0.0254 m/s（Peak・RMS等の測定条件は変更しない）。液柱圧はNISTの慣用換算値（Pa）：inHg 3386.389、inH₂O 249.0889、mmHg 133.3224、mmH₂O 9.80665。実際の温度・密度による補正は行いません。

psiはホイール・結果とも一項目に統合。圧力カテゴリーだけで「基準未指定／ゲージ圧／絶対圧」を切替可能（初期値は未指定）。psi入力は選択基準に応じpsi／psig／psiaと表示し、全結果の基準を固定表示します。基準切替で数値は変更せず、大気圧の加減算やゲージ圧・絶対圧の相互換算は行いません。同値のcN·m / N·cm、mL / cc / cm³、hPa / mbarはホイール・結果とも一項目にまとめます。`browser.test.cjs --pressure`で切替・表示・数値維持を検証します。

参考：[NIST SP 811 Appendix B.8](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8)。JavaScript倍精度で計算し、表示時のみ最大12桁の有効数字へ丸めます。正式な測定器・承認済み整備マニュアルの代替ではありません。

`node converter/units.test.mjs` で全組合せ・逆換算・温度・範囲外を検証します。`browser.test.cjs` はこの作業環境に既存のPlaywright/Edgeを使用し、375/390px・両外観・ホイール・オフラインを検証します（アプリへの依存追加なし）。
