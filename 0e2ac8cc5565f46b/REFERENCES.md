# 測定図の参考資料

## サイズ欄の寸法併記（2027-01-01確認）

通常のねじ外径・管外径は既存の掲載寸法を25.4 mm/inで表示換算し、種類を明示。ホース継手は雄ねじ外径・TPI入力に限定し、サイズ・ねじ寸法・呼び外径（mm、小数点以下最大2桁）のみ表示する。ホース内径の入力・表示は行わない。ガスケットのサイズは径ではなくTPIであり、1山間隔のin/mmを参考併記する。表示整形は識別判定・トルク値・測定図には使用しない。

NPT雄ねじの参考外径は[Swagelok公式識別ガイド MS-13-77](https://www.swagelok.com/downloads/webcatalogs/en/ms-13-77.pdf)、印刷13ページ（PDF 13ページ）の「Tapered—Male」を照合。呼び1/16・1/8・1/4・3/8・1/2・3/4・1 inの順に、掲載されたin/mmの組をそのまま使用：0.308/7.84、0.401/10.18、0.533/13.54、0.668/16.98、0.832/21.14、1.043/26.49、1.305/33.14。第4〜5完全ねじ山での識別用参考値であり、呼び径・検査公差ではない。外径からの自動判定・未掲載値の補完は行わない。

- [公式ねじ識別ガイド](https://www.swagelok.com/downloads/webcatalogs/en/ms-13-77.pdf)、印刷ページ6〜9・24〜35：雄ねじの山頂間外径、隣接山頂間のピッチ、平行／テーパー、フレア端・Oリング・シール面の区別。
- [公式ノギス取扱説明書](https://manual.mitutoyo.co.jp/download/pdf?id=114902&type=web)、Measurement Method：外側ジョウによる外側測定、内側測定と測定面の当て方。
- [公式ホースカタログ](https://www.swagelok.com/downloads/webcatalogs/en/ms-01-180.pdf)、End Connections：ホース端部、雄ねじ・フレア接続部の形状例。
- [公式継手カタログ](https://www.swagelok.com/downloads/webcatalogs/en/ms-01-140.pdf?301Red=Y)、Tube Fittings：管とナット・継手本体の区別。ナイロンを含む形状例は特定製品の適合を示さない。
- [整備ハンドブック](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_65-9A.pdf)、Aircraft Hardware：ボルトの頭部・軸部・ねじ部とナットの区別。
- [公式取付説明書](https://www.aeroaccessories.com/wp-content/uploads/2020/07/C6LC-L-Installation-Inst-1.pdf)、分解図：環状ガスケットとねじ付き部品の区別。取付対象や規定値を本アプリへ転用していない。

SVGは測定方法を参考にした独自の模式図。資料の図版・ロゴは転載していない。形状例であり縮尺や製品の適合を示さない。測定図の参考資料からトルク値を補完しない。トルク表の照合元は以下に区別する。

工具自体の図は省略し、部品と緑色の両矢印で測定箇所を表示する。圧潰式ガスケットと再使用ナットは、それぞれ対応部品のねじピッチ・対応ボルトを対象にする。

管用ねじプラグの4手順は公式ねじ識別ガイドの印刷ページ7〜9・22〜24を参照。先端から1・4・最後の完全ねじ山を比較し、4または5番目で外径を測る。図のテーパーは直径比1:16（片側1:32、約1°47′）で描画し、先端の面取りと不完全ねじ山を数えない。テーパー比は[メーカー公式NPT解説](https://www.cpcworldwide.com/Knowledge-Center/Literature/General-Purpose/Understanding-NPT-Pipe-Thread-Types)も参照。図の大きさ・山数は製品の寸法・TPIではなく、呼び径を外径から自動推定しない。

## 表2-11・表2-13の照合元（2027-01-01確認）

- [メーカー公式Rev.30一式](https://enstromhelicopter.com/wp-content/uploads/2026/12/TH-28-480-Series-MM-Rev-30-Uncontrolled.pdf)、改訂日2026-10-28。有効ページ一覧vii（PDF 9ページ）でMM-2-20・MM-2-21の有効日2020-02-28を確認。両ページのフッターはRev.26であり、ページ自体をRev.30に書き換えて扱わない。
- 表2-11：MM-2-20（PDF 50ページ）。7行のNPTサイズとin-lb範囲を目視・テキストで照合。旧版の掲載外サイズは除去し、外径からの呼び径推定はしない。
- 表2-13：MM-2-21（PDF 51ページ）。9行。着座トルクは±10%、回転抵抗は締付／取外し時の最小・最大として別列。列順を明示してデータ化し、掲載外の値は補間しない。
- 適用は同版2-22項の個別指定・部品メーカー仕様を優先。[Rev.30訂正通知](https://enstromhelicopter.com/wp-content/uploads/2026/12/Turbine-MM-Rev-30-Correction-Notice-12-15-2026.pdf)はMM-4-97が対象であり、今回の2表に変更なし。他のトルク表は今回の照合対象外。
- 識別の対応関係のみ、[メーカー公開AN規格図](https://airfasco.com/drawings/AN/AN3-AN20/AN3-AN20%20Series%20Print.pdf)4ページでAN3〜AN8とねじサイズを照合。[公開ねじ寸法表](https://www.aspenfasteners.com/content/pdf/thread_pitch.pdf)2ページで4-40（呼び外径0.112 in）・6-32（0.138 in）を照合し、25.4でmm換算。これらの資料からトルク値・適用範囲を追加していない。測定寸法だけでAN規格・再使用可否を確定しない。
