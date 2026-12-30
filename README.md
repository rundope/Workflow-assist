# Workflow-assist

**[English](#english) · [한국어](#한국어) · [日本語](#日本語) · [中文](#中文)**

---

## English

A web editor for drawing journal-grade workflows and flowcharts for papers and reports. **The rules — grid, spacing, symmetric connectors — are kept automatically, while every element stays freely adjustable.** It runs from a single `index.html` file with no server or build step.

- **Live demo: [https://rundope.github.io/Workflow-assist/](https://rundope.github.io/Workflow-assist/)** (`index.html`)
- User guide: [`manual.html`](https://rundope.github.io/Workflow-assist/manual.html) (opens the guide in your browser's language — [English](https://rundope.github.io/Workflow-assist/manual_en.html) · [한국어](https://rundope.github.io/Workflow-assist/manual_kr.html) · [日本語](https://rundope.github.io/Workflow-assist/manual_jp.html) · [中文](https://rundope.github.io/Workflow-assist/manual_cn.html))
- Work is auto-saved in the browser (localStorage) and can be exported as SVG / PNG / JSON.

> **Interface language:** English and Korean — switch with the globe button in the top bar. The editor starts in English unless your browser is set to Korean.

### Features

- **Rules kept automatically** — grid snapping, standard spacing, symmetric orthogonal connectors, magnetic center-line guides while dragging
- **Free adjustment** — override position, size, font and color by dragging or typing values
- **Connectors** — drag from a port to create one (drop on empty space to create a new aligned node), reconnect endpoints, move bends, equalize lengths
- **Layout tools** — 6 alignments, distribute, fixed gap, match width/height, groups (Ctrl+G)
- **13 shapes** — process, decision, data, hexagon, chevron, star, document, cloud and more
- **Sketch recognition** — rough strokes become standard shapes; switch instantly if the guess is wrong
- **Image library** — upload PNG/JPG/SVG and reuse them like shapes, background removal, grayscale
- **Journal-style presets** — Nature / Cell / Mono, Okabe–Ito-based palettes plus your own colors
- **15 templates** — general (basic flowchart, organization chart, PDCA cycle), papers (experimental workflow, CONSORT, PRISMA 2020, study design, ML pipeline, in vivo timeline, observational cohort/STROBE) and reports (approval process, phase-gate, data flow, AS-IS/TO-BE, roadmap)
- **Mind map mode** — switch the whole screen to an XMind-style mind map: Tab/Enter to add topics, auto-balanced layout, Tony Buzan-style text-on-branch with tapered curves, shapes and pasted pictures, drag to move, collapse/expand, SVG/PNG/JSON export
- **Exmap (Experiment Map)** — load experiment records and see how they connect
  - Load a table (CSV, XLSX), Markdown, text or JSON, or paste a table copied from a document. Opened on claude.ai, it can also read a Claude Sheet from its link
  - View as a topic tree or on a date axis, grouped and colored by tag; click a card to open its details
  - An opened card shows the earlier and later experiments (the later ones are worked out from the links) and, if the table has a `Result and Discussion` column, that line too
  - Links between earlier and later experiments, drawn in four line styles when the table says how they relate: continues, in parallel, interrupted by, refers to
  - With links shown, click a card to highlight the flow into and out of it; the other links fade
  - Works with date-based IDs: `2026.01.05` for the first experiment of a day, then `2026.01.05-01`, `-02`, shown in that order
  - Export SVG / PNG / JSON or copy the figure; a command-line tool also makes a clickable figure for a Claude Doc
- **Embed API** — put the editor into another website with an iframe and exchange documents through `postMessage` (see `embed-example.html`, `DEVELOPER.md`)

### Run locally

You can open the file by double-clicking it, but a simple static server is recommended for reliable fonts and image uploads.

```bash
python -m http.server 5173
```

Then open `http://localhost:5173` in your browser.

### Deploy to the web

Only static files are needed, so any of the following works for free.

1. **GitHub Pages** — in this repository, **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = *main* / *(root)* → Save. After 1–2 minutes the site is at `https://<account>.github.io/Workflow-assist/`.
2. **Netlify Drop** — drag this folder onto https://app.netlify.com/drop and you get a `https://<name>.netlify.app` address right away.
3. **Cloudflare Pages / Vercel** — upload the folder or connect this repository (no build command, output directory `/`).

All three let you connect a custom domain (add a CNAME record); HTTPS is applied automatically.

### Files

```
index.html           The whole app (HTML + CSS + JS, no dependencies) — this file is the source code, except for the Exmap tab
src/exmap.js         Source of the Exmap tab (tools/build-inline.mjs puts it into index.html)
tools/               Scripts: put the Exmap code into index.html, draw Exmap figures from the command line
examples/            Example files for Exmap (made-up data)
trace/               In development: command-line tools that read other kinds of records (chat exports, PDF, text)
skills/              In development: instructions that let an AI chat record experiments as you talk
manual.html          Opens the user guide in the browser's language
manual_en.html       User guide — English
manual_kr.html       User guide — Korean
manual_jp.html       User guide — Japanese
manual_cn.html       User guide — Chinese (Simplified)
embed-example.html   Example of embedding the editor in another site via iframe + API
DEVELOPER.md         Developer documentation: integration, code map, JSON format, API (Korean)
README.md            This document
LICENSE              MIT
```

There is no build step to use it: open `index.html` and it runs; put it on static hosting and it is live. After editing `src/exmap.js`, run `node tools/build-inline.mjs`. No React/Vite tooling is needed — see `DEVELOPER.md` for adding it to an existing site.

### Browser support

Latest Chrome / Edge / Safari / Firefox. Auto-saved work, custom colors and the image library are stored per browser (use JSON export to move work to another computer).

### License

MIT — see `LICENSE`.

---

## 한국어

논문·보고서용 워크플로우 / 플로우차트를 **규격(그리드·간격·대칭 연결선)은 자동으로 지키되, 모든 요소는 자유롭게 조정**할 수 있게 그리는 웹 에디터입니다. 서버나 빌드 과정 없이 `index.html` 한 파일로 동작합니다.

- **바로 사용하기: [https://rundope.github.io/Workflow-assist/](https://rundope.github.io/Workflow-assist/)** (`index.html`)
- 사용 설명서: [`manual.html`](https://rundope.github.io/Workflow-assist/manual.html) (브라우저 언어에 맞는 설명서가 열립니다 — [English](https://rundope.github.io/Workflow-assist/manual_en.html) · [한국어](https://rundope.github.io/Workflow-assist/manual_kr.html) · [日本語](https://rundope.github.io/Workflow-assist/manual_jp.html) · [中文](https://rundope.github.io/Workflow-assist/manual_cn.html))
- 작업은 브라우저(localStorage)에 자동 저장되고, SVG / PNG / JSON으로 내보낼 수 있습니다.
- 화면 언어: 한국어 / English — 상단 바의 지구본 버튼으로 바꿉니다.

### 주요 기능

- **규격 자동 유지** — 그리드 스냅, 표준 간격, 대칭 직각 연결선, 이동 시 중심선 자석 가이드
- **자유로운 조정** — 위치·크기·글꼴·색을 드래그 또는 수치 입력으로 변경
- **연결선** — 포트 드래그로 생성(빈 곳에 놓으면 정렬된 새 노드 자동 생성), 끝점 재연결, 꺾임점 이동, 길이 통일
- **정렬 도구** — 정렬 6종, 균등 분배, 간격 고정, 너비·높이 길이 맞춤, 그룹(Ctrl+G)
- **도형 13종** — 프로세스·판단·데이터·육각형·화살 블록·별·문서·클라우드 등
- **손그림 인식** — 대충 그린 도형·선을 규격 도형으로 변환하고, 틀리면 즉시 다른 도형으로 전환
- **이미지 라이브러리** — PNG/JPG/SVG 업로드 후 도형처럼 재사용, 배경 제거(누끼), 회색조 변환
- **학술지 스타일 프리셋** — Nature / Cell / Mono, Okabe–Ito 계열 팔레트 + 사용자 색 추가
- **예제 15종** — 일반(기본 순서도, 조직도, PDCA 순환도), 논문용(실험 워크플로우, CONSORT, PRISMA 2020, 연구 설계, ML 파이프라인, 동물실험 타임라인, 관찰 코호트/STROBE), 보고서용(승인 프로세스, Phase-gate, 데이터 흐름도, AS-IS/TO-BE, 로드맵)
- **마인드맵 모드** — 화면 전체를 XMind식 마인드맵으로 전환: Tab/Enter로 주제 추가, 양쪽 자동 배치, 가지 위에 글씨를 얹는 토니 부잔식 곡선 가지, 모양·붙여넣은 그림, 끌어서 옮기기, 접기/펼치기, SVG/PNG/JSON 내보내기
- **Exmap (Experiment Map, 익스맵)** — 실험 기록을 불러와 실험끼리 어떻게 이어지는지 보기
  - 표(CSV, XLSX), Markdown, 텍스트, JSON 파일을 열거나 문서에서 복사한 표를 붙여 넣기. claude.ai에서 연 페이지에서는 Claude Sheet를 링크로 읽기
  - 주제별 트리와 날짜 축으로 보기, 태그별로 묶고 색으로 구분, 카드를 누르면 상세가 펼쳐짐
  - 펼친 카드에 선행·후속 실험을 보여 줌(후속은 선행 칸을 보고 자동으로 채움). 표에 `Result and Discussion` 칸이 있으면 그 내용도 보여 줌
  - 선행·후속 실험의 연결선. 표에 관계 종류를 적으면 선 모양 세 가지(이어짐·병행·참고)로 구분하고, 그림에 선마다 뜻을 적음
  - 연결선을 켜고 카드를 누르면 그 실험으로 들어오고 나가는 흐름만 진하게 보이고 나머지 선은 흐려짐
  - 날짜로 만든 ID를 읽음: 그날 첫 실험은 `2026.01.05`, 그다음은 `2026.01.05-01`, `-02`이고 이 순서로 보여 줌
  - SVG / PNG / JSON 내보내기와 그림 복사. 명령줄 도구로 Claude Doc에 넣는 누를 수 있는 그림도 만듦
  - Claude Doc에 넣는 그림에서는 여러 날 이어진 실험을 카드 1장에 담고, 누르면 날짜별 한 줄 요약을 보여 줌
- **임베드 API** — 다른 웹사이트에 iframe으로 넣고 `postMessage`로 문서를 주고받기 (`embed-example.html`, `DEVELOPER.md` 참고)

### 로컬에서 실행

파일을 더블클릭해 열어도 되지만, 한글 폰트와 이미지 업로드를 안정적으로 쓰려면 간단한 정적 서버로 여는 것을 권장합니다.

```bash
python -m http.server 5173
```

브라우저에서 `http://localhost:5173` 을 엽니다.

### 웹에 올리기 (배포)

정적 파일만 있으면 되므로 아래 어느 방법이든 무료로 가능합니다.

1. **GitHub Pages** — 이 저장소의 **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = *main* / *(root)* → Save. 1~2분 뒤 `https://<계정>.github.io/Workflow-assist/` 로 접속됩니다.
2. **Netlify Drop** — https://app.netlify.com/drop 에 이 폴더를 끌어다 놓으면 바로 `https://<이름>.netlify.app` 주소가 생깁니다.
3. **Cloudflare Pages / Vercel** — 폴더를 업로드하거나 이 저장소를 연결합니다(빌드 명령 없음, 출력 디렉터리 `/`).

세 서비스 모두 사용자 지정 도메인을 연결할 수 있고(DNS에 CNAME 추가), HTTPS는 자동으로 적용됩니다.

### 파일 구조

```
index.html           앱 전체 (HTML + CSS + JS, 외부 의존성 없음) — Exmap 탭을 뺀 나머지는 이 파일이 곧 소스코드
src/exmap.js         Exmap 탭의 원본 코드 (tools/build-inline.mjs가 index.html에 끼워 넣음)
tools/               build-inline.mjs (Exmap 코드를 index.html에 넣는 스크립트), exmap-render.mjs (Exmap 그림을 명령어로 PNG·SVG로 만듦), exmap-widget.mjs (노트용 Exmap: Claude Doc 위젯 코드)
examples/            Exmap 예시 파일 (지어낸 데이터)
trace/               개발 중: 다른 기록(대화 내보내기, PDF, 텍스트)을 읽는 명령줄 도구
skills/              개발 중: 실험하면서 AI와 나눈 대화를 기록하게 하는 지침
manual.html          브라우저 언어에 맞는 사용 설명서로 이동
manual_en.html       사용 설명서 — 영어
manual_kr.html       사용 설명서 — 한국어
manual_jp.html       사용 설명서 — 일본어
manual_cn.html       사용 설명서 — 중국어(간체)
embed-example.html   다른 웹사이트에 iframe으로 넣고 API로 통신하는 예제
DEVELOPER.md         개발자 문서 (통합 방법 · 코드 구조 · JSON 형식 · API)
README.md            이 문서
LICENSE              MIT
```

사용할 때 빌드 과정은 필요 없습니다. `index.html`을 열면 그대로 실행되고, 정적 호스팅에 올리면 그대로 서비스됩니다. `src/exmap.js`를 고친 뒤에는 `node tools/build-inline.mjs`를 실행합니다. React/Vite 같은 도구는 필요 없으며, 기존 사이트에 넣는 방법은 `DEVELOPER.md`를 보세요.

### 브라우저 지원

Chrome / Edge / Safari / Firefox 최신 버전. 자동 저장된 작업, 사용자 색, 이미지 라이브러리는 브라우저별로 따로 저장됩니다(다른 PC로 옮기려면 JSON 내보내기를 사용하세요).

### 라이선스

MIT — `LICENSE` 참고.

---

## 日本語

論文・レポート用のワークフロー図／フローチャートを、**規格（グリッド・間隔・対称なコネクタ）は自動で守りつつ、すべての要素を自由に調整**できるように描くウェブエディタです。サーバーやビルドは不要で、`index.html` 1 ファイルで動作します。

- **すぐに使う：[https://rundope.github.io/Workflow-assist/](https://rundope.github.io/Workflow-assist/)**（`index.html`）
- ユーザーガイド：[`manual.html`](https://rundope.github.io/Workflow-assist/manual.html)（ブラウザの言語に合ったガイドが開きます — [English](https://rundope.github.io/Workflow-assist/manual_en.html) · [한국어](https://rundope.github.io/Workflow-assist/manual_kr.html) · [日本語](https://rundope.github.io/Workflow-assist/manual_jp.html) · [中文](https://rundope.github.io/Workflow-assist/manual_cn.html)）
- 作業はブラウザ（localStorage）に自動保存され、SVG / PNG / JSON で書き出せます。

> **画面の言語：** 英語と韓国語に対応しています（上部バーの地球アイコンで切り替え）。日本語の画面はまだないため、ユーザーガイドでは各機能名の横に英語と韓国語の表記を添えています。

### 主な機能

- **規格の自動維持** — グリッドスナップ、標準間隔、対称な直角コネクタ、移動時の中心線マグネットガイド
- **自由な調整** — 位置・サイズ・フォント・色をドラッグまたは数値入力で変更
- **コネクタ** — ポートのドラッグで作成（何もない場所に置くと整列した新しいノードを自動作成）、端点の再接続、折れ点の移動、長さの統一
- **整列ツール** — 整列 6 種、均等配置、間隔の固定、幅・高さを揃える、グループ（Ctrl+G）
- **図形 13 種** — 処理・判断・データ・六角形・矢印ブロック・星・文書・クラウドなど
- **手描き認識** — ざっと描いた図形や線を規格の図形に変換し、間違っていればすぐ別の図形に切り替え
- **画像ライブラリ** — PNG/JPG/SVG をアップロードして図形のように再利用、背景の除去、グレースケール変換
- **学術誌スタイルのプリセット** — Nature / Cell / Mono、Okabe–Ito 系のパレット＋ユーザー色の追加
- **テンプレート 15 種** — 一般（基本のフローチャート、組織図、PDCA サイクル）、論文用（実験ワークフロー、CONSORT、PRISMA 2020、研究デザイン、ML パイプライン、動物実験タイムライン、観察コホート/STROBE）、レポート用（承認プロセス、Phase-gate、データフロー図、AS-IS/TO-BE、ロードマップ）
- **マインドマップモード** — 画面全体を XMind 風のマインドマップに切り替え：Tab/Enter でトピック追加、左右の自動配置、枝の上に文字を載せるトニー・ブザン式の曲線、形・貼り付けた画像、ドラッグで移動、折りたたみ/展開、SVG/PNG/JSON 書き出し
- **Exmap (Experiment Map)** — 実験記録を読み込み、実験どうしのつながりを表示
  - 表（CSV、XLSX）、Markdown、テキスト、JSON を開くか、文書からコピーした表を貼り付け。claude.ai で開いたページでは Claude Sheet をリンクから読み込み可能
  - トピック別のツリーと日付軸で表示し、タグごとにまとめて色分け。カードをクリックすると詳細を表示
  - 開いたカードに前後の実験を表示（後の実験はつながりから自動で補完）。表に `Result and Discussion` 列があれば、その内容も表示
  - 前後の実験をつなぐ線。表に関係の種類を書くと、4 種類の線（続き・並行・割り込み・参考）で区別
  - 線を表示した状態でカードをクリックすると、その実験に出入りする流れだけを強調し、ほかの線は薄く表示
  - 日付形式の ID に対応：その日の最初の実験は `2026.01.05`、次は `2026.01.05-01`、`-02` とし、この順に表示
  - SVG / PNG / JSON の書き出しと図のコピー。コマンドラインツールで Claude Doc 用のクリックできる図も作成
- **埋め込み API** — 他のウェブサイトに iframe で埋め込み、`postMessage` で文書をやり取り（`embed-example.html`、`DEVELOPER.md` 参照）

### ローカルで実行

ファイルをダブルクリックして開くこともできますが、フォントや画像アップロードを安定して使うには、簡単な静的サーバーで開くことをおすすめします。

```bash
python -m http.server 5173
```

ブラウザで `http://localhost:5173` を開きます。

### ウェブに公開する

静的ファイルだけで動くので、次のどの方法でも無料で公開できます。

1. **GitHub Pages** — このリポジトリの **Settings → Pages → Build and deployment**：Source = *Deploy from a branch*、Branch = *main* / *(root)* → Save。1〜2 分後に `https://<アカウント>.github.io/Workflow-assist/` で開けます。
2. **Netlify Drop** — https://app.netlify.com/drop にこのフォルダをドラッグすると、すぐに `https://<名前>.netlify.app` のアドレスができます。
3. **Cloudflare Pages / Vercel** — フォルダをアップロードするか、このリポジトリを接続します（ビルドコマンドなし、出力ディレクトリ `/`）。

3 つとも独自ドメインを接続でき（DNS に CNAME を追加）、HTTPS は自動で適用されます。

### ファイル構成

```
index.html           アプリ全体（HTML + CSS + JS、外部依存なし）— Exmap タブ以外はこのファイルがソースコード
src/exmap.js         Exmap タブのソースコード（tools/build-inline.mjs が index.html に組み込む）
tools/               スクリプト：Exmap のコードを index.html に組み込む、Exmap の図をコマンドラインで作成
examples/            Exmap のサンプルファイル（架空のデータ）
trace/               開発中：ほかの記録（チャットの書き出し、PDF、テキスト）を読むコマンドラインツール
skills/              開発中：実験中のAIとの会話を記録させるための指示文
manual.html          ブラウザの言語に合ったユーザーガイドへ移動
manual_en.html       ユーザーガイド — 英語
manual_kr.html       ユーザーガイド — 韓国語
manual_jp.html       ユーザーガイド — 日本語
manual_cn.html       ユーザーガイド — 中国語（簡体字）
embed-example.html   他のウェブサイトに iframe で埋め込み、API で通信するサンプル
DEVELOPER.md         開発者向けドキュメント（統合方法・コード構成・JSON 形式・API、韓国語）
README.md            この文書
LICENSE              MIT
```

ビルドは不要です。`index.html` を開けばそのまま動き、静的ホスティングに置けばそのまま公開されます。`src/exmap.js` を編集した後は `node tools/build-inline.mjs` を実行します。React/Vite などのツールは不要で、既存のサイトに組み込む方法は `DEVELOPER.md` を参照してください。

### 対応ブラウザ

Chrome / Edge / Safari / Firefox の最新版。自動保存された作業、ユーザー色、画像ライブラリはブラウザごとに別々に保存されます（他の PC に移すには JSON の書き出しを使ってください）。

### ライセンス

MIT — `LICENSE` を参照。

---

## 中文

一款用于绘制论文和报告用工作流程图 / 流程图的网页编辑器：**自动保持规范（网格、间距、对称连接线），同时每个元素都可以自由调整。** 无需服务器或构建，仅凭一个 `index.html` 文件即可运行。

- **在线使用：[https://rundope.github.io/Workflow-assist/](https://rundope.github.io/Workflow-assist/)**（`index.html`）
- 使用指南：[`manual.html`](https://rundope.github.io/Workflow-assist/manual.html)（按浏览器语言打开对应的指南 — [English](https://rundope.github.io/Workflow-assist/manual_en.html) · [한국어](https://rundope.github.io/Workflow-assist/manual_kr.html) · [日本語](https://rundope.github.io/Workflow-assist/manual_jp.html) · [中文](https://rundope.github.io/Workflow-assist/manual_cn.html)）
- 作品会自动保存在浏览器（localStorage）中，并可导出为 SVG / PNG / JSON。

> **界面语言：** 支持英语和韩语（用顶部栏的地球图标切换）。暂无中文界面，因此使用指南在每个功能名称旁标注了英语和韩语原文。

### 主要功能

- **自动保持规范** — 网格吸附、标准间距、对称直角连接线、拖动时的中心线磁性参考线
- **自由调整** — 通过拖动或输入数值更改位置、大小、字体和颜色
- **连接线** — 拖动端口即可创建（放到空白处会自动生成对齐的新节点），可重新连接端点、移动折弯点、统一长度
- **对齐工具** — 6 种对齐、均匀分布、固定间距、统一宽度/高度、编组（Ctrl+G）
- **13 种图形** — 处理、判断、数据、六边形、箭头块、星形、文档、云形等
- **手绘识别** — 把随手画的图形和线条转换为规范图形，识别错误时可立即切换
- **图片库** — 上传 PNG/JPG/SVG 后像图形一样重复使用，支持去除背景和灰度转换
- **期刊风格预设** — Nature / Cell / Mono，基于 Okabe–Ito 的调色板，并可添加自定义颜色
- **15 个示例模板** — 通用（基本流程图、组织结构图、PDCA 循环图）、论文用（实验工作流程、CONSORT、PRISMA 2020、研究设计、ML 流程、动物实验时间线、观察性队列/STROBE）和报告用（审批流程、Phase-gate、数据流图、AS-IS/TO-BE、路线图）
- **思维导图模式** — 整个界面切换为 XMind 风格的思维导图：Tab/Enter 添加主题、左右自动排布、文字位于分支上的托尼·博赞式曲线、形状和粘贴的图片、拖动移动、折叠/展开、SVG/PNG/JSON 导出
- **Exmap (Experiment Map)** — 载入实验记录，查看实验之间的联系
  - 打开表格（CSV、XLSX）、Markdown、文本或 JSON 文件，也可粘贴从文档中复制的表格。在 claude.ai 上打开页面时，还能通过链接读取 Claude Sheet
  - 以主题树或日期轴显示，按标签分组并着色；点击卡片可展开详情
  - 展开的卡片会显示前后实验（后续实验根据连接关系自动填入）；表格中有 `Result and Discussion` 列时，也会显示其内容
  - 前后实验之间的连接线。表格中写明关系类型时，用四种线型区分（延续、并行、插入、参考）
  - 显示连接线后，点击卡片会突出显示进出该实验的流程，其余连线变淡
  - 支持日期形式的 ID：当天第一个实验为 `2026.01.05`，之后依次为 `2026.01.05-01`、`-02`，并按此顺序显示
  - 导出 SVG / PNG / JSON 或复制图片；命令行工具还可生成用于 Claude Doc 的可点击图
- **嵌入 API** — 用 iframe 嵌入其他网站，通过 `postMessage` 交换文档（参见 `embed-example.html`、`DEVELOPER.md`）

### 本地运行

双击文件即可打开，但为了稳定使用字体和图片上传，建议用简单的静态服务器打开。

```bash
python -m http.server 5173
```

然后在浏览器中打开 `http://localhost:5173`。

### 发布到网上

只需要静态文件，因此以下任何一种方式都可以免费发布。

1. **GitHub Pages** — 在本仓库的 **Settings → Pages → Build and deployment** 中：Source = *Deploy from a branch*，Branch = *main* / *(root)* → Save。1~2 分钟后即可通过 `https://<账号>.github.io/Workflow-assist/` 访问。
2. **Netlify Drop** — 把此文件夹拖到 https://app.netlify.com/drop ，立即获得 `https://<名称>.netlify.app` 地址。
3. **Cloudflare Pages / Vercel** — 上传文件夹或连接本仓库（无构建命令，输出目录 `/`）。

三者都可以绑定自定义域名（在 DNS 中添加 CNAME），并自动启用 HTTPS。

### 文件结构

```
index.html           整个应用（HTML + CSS + JS，无外部依赖）— 除 Exmap 标签页外，此文件即源代码
src/exmap.js         Exmap 标签页的源代码（由 tools/build-inline.mjs 写入 index.html）
tools/               脚本：将 Exmap 代码写入 index.html，用命令行生成 Exmap 图
examples/            Exmap 示例文件（虚构数据）
trace/               开发中：读取其他记录（聊天导出、PDF、文本）的命令行工具
skills/              开发中：让 AI 记录实验过程中对话的说明
manual.html          按浏览器语言跳转到对应的使用指南
manual_en.html       使用指南 — 英语
manual_kr.html       使用指南 — 韩语
manual_jp.html       使用指南 — 日语
manual_cn.html       使用指南 — 中文（简体）
embed-example.html   用 iframe 嵌入其他网站并通过 API 通信的示例
DEVELOPER.md         开发者文档（集成方法、代码结构、JSON 格式、API，韩语）
README.md            本文档
LICENSE              MIT
```

无需构建：打开 `index.html` 即可运行，放到静态托管上即可上线。修改 `src/exmap.js` 后，请运行 `node tools/build-inline.mjs`。不需要 React/Vite 等工具；如需集成到现有网站，请参阅 `DEVELOPER.md`。

### 浏览器支持

最新版 Chrome / Edge / Safari / Firefox。自动保存的作品、自定义颜色和图片库按浏览器分别保存（如需转移到其他电脑，请使用 JSON 导出）。

### 许可证

MIT — 参见 `LICENSE`。
