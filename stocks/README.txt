Publication retired on 2026-12-27 (JST). Integrated HTML pages and stocks scoring automation were removed. Shared modules and last data remain for individual monitors.
The text below describes the previous implementation.

# 4社統合モニター：今後30日の上昇期待度（基準v5）

既存の4社タブ・左右スワイプ・キーボード切替を維持し、統合画面はstocks/company.htmlから評価用の静的JSONだけを読む。旧個別モニターの開発段階・過去のニュース一覧・認知度・取得状況の一覧は統合画面では読み込まない。

## 配点と表示

| 項目 | 上限 |
|---|---:|
| 30日以内の上昇材料 | 30 |
| 実現確度・時期 | 25 |
| 現在株価からの上値余地 | 15 |
| 株価・需給 | 15 |
| 下落リスクの低さ | 15 |

評価日（JST）から30日後までを日次で再計算する。日程を含む期間全体が評価窓に収まる未実現材料のみ対象。「2027年前半」のような広い予定、日付不明、実施済みの事実、織り込み済みとの明示がある材料、本文未確認のRSS見出しは加点しない。月単位の予定が既に開始済みの期間にまたがる場合も、未実現とは断定しない。

上昇材料は同じ製品・事象・地域を1件に統合し、最重要材料の点を使う。主要結果・規制判断30点、上市24点、事業契約20点、試験開始15点、決算12点、発表8点、その他6点。公表当日以外の既知予定は60%を上限とし、発表後15%以上上昇を確認できれば更に半減する。これは織り込みを断定するモデルではなく、既知材料を過大評価しないための固定した割引である。

実現確度は同じ将来材料の公式確定予定20点・会社計画12点・本文確認済み第三者情報8点に、日程の明確さ（特定日5点・期間3点）を加算する。株価・需給は直近20営業日の変化6点、20日線との位置5点、直近出来高と直前20日平均4点。30%以上の上昇かつ20日線を20%以上上回る過熱は4点減点する。市場データの確認日は8暦日以内、20本以上の終値と出来高の確認を必要とする。

上値余地は出典・根拠・30日内の対象日・直近の価格を確認できる価格シナリオがある場合だけ評価する。売上倍率や過去高値から目標株価を捏造しない。下落リスクの低さは資金繰り・希薄化・開発・規制の確認範囲が明示され、直近2日以内に確認済みの場合だけ評価する。不足する項目はnullであり、0点・安全・割安とは扱わない。このため初回は未評価が多くなり得る。

未評価を除いた「小計÷評価済み項目の上限合計×100」を暫定期待度として併記する。これは株価が上がる確率ではない。固定色は75〜100赤、50〜74黄、25〜49緑、0〜24青。前日比の上げ下げで色を変えない。

## 日次取得と互換性

既存の4社GitHub Actionsが呼ぶ stocks/scripts/temperature.mjs と stocks/tests/temperature.test.mjs のパスを維持する。スケジュール・無料情報源・23時間キャッシュ・条件付き取得・2MB上限・タイムアウトを流用。株価は既存Yahoo Finance chart、将来材料は既存の公式開示・提携先・ニュース取得を使う。過去の学会書誌・古い承認一覧・製品カタログの追加取得を停止する。外部保存項目は30日窓の将来予定と必要な市場データに限定する。画面からは外部の株価・企業APIへ通信しない。

初回更新時、旧JSON全体を stocks/data/history-backup/<company>-v4.json に保存して新基準のhistoryを新規開始する。バックアップは上書きしない。新旧基準間の前日比はnull。前日（JST）の基準バージョンと評価済み項目が一致する場合だけ比較し、同日内の再実行で前日の基準を変えない。

取得失敗時は同じ基準の当該項目の前回正常値を維持し、維持の表示と確認日時を付ける。正常取得で根拠不足・期限切れになった項目は未評価へ戻し、古い材料を新しい材料として扱わない。ブラウザーの取得失敗時も表示済みの値を維持する。

公開先・Scriptable用JSON名は変更しない：

- https://tomowo985250z-cmyk.github.io/oyasumi/stocks/data/canbas.json
- https://tomowo985250z-cmyk.github.io/oyasumi/stocks/data/kringle.json
- https://tomowo985250z-cmyk.github.io/oyasumi/stocks/data/joby.json
- https://tomowo985250z-cmyk.github.io/oyasumi/stocks/data/medrx.json

トップレベルpercent・deltaも維持し、latest.percent・latest.deltaを同じ値で公開する。評価窓はwindow、評価上限はassessedMax、内訳は既存metricsのキーを維持する。

検証：node --test stocks/tests/temperature.test.mjs、node stocks/browser.cjs。初回再評価：node stocks/scripts/temperature.mjs --company <id>。--cached-externalは保存済みの取得データだけで採点し直す検証用オプション。
