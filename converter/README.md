# 整備 単位換算

依存ライブラリなしの独立したPWA。`units.mjs` はDOM・保存機能に依存せず、将来maintenanceへ取り込める換算モデルです。既存アプリの保存領域は使用しません。

国際インチ 0.0254 m、国際フィート 0.3048 m、国際ポンド 0.45359237 kg、標準重力 9.80665 m/s²から力・トルク・psiを導出。1 mil = 0.001 in、質量1 oz = 1/16 lb。米液量1 US gal = 3.785411784 L = 8 US pt = 128 US fl oz。振動速度1 IPS = 25.4 mm/s（RMS・ピーク等の測定方式は変換しない）。inHgはNISTの慣用換算値3386.389 Paを採用し、実際の水銀温度等の補正は行いません。

psigはゲージ圧で、同じ基準の圧力差を各単位へ換算します。大気圧の加減算や絶対圧との相互変換は行いません。psi等の入力で表示するpsig値は、入力がゲージ圧の場合に限り有効です。画面上でも条件を明記します。

参考：[NIST SP 811 Appendix B.8](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8)。JavaScript倍精度で計算し、表示時のみ最大12桁の有効数字へ丸めます。正式な測定器・承認済み整備マニュアルの代替ではありません。

`node converter/units.test.mjs` で全組合せ・逆換算・温度・範囲外を検証します。`browser.test.cjs` はこの作業環境に既存のPlaywright/Edgeを使用し、375/390px・両外観・ホイール・オフラインを検証します（アプリへの依存追加なし）。
