# Workflow-assist — 개발자 인수인계 문서

다른 개발자가 이 도구를 자기 웹사이트에 붙이거나 수정할 때 필요한 모든 정보입니다.

## 1. 한눈에

| 항목 | 내용 |
|---|---|
| 기술 스택 | 순수 HTML + CSS + JavaScript (ES2020). **프레임워크·빌드 도구·npm 없음** |
| 소스 코드 | `index.html`이 소스이자 완성품입니다. 단 Exmap 코드는 `src/exmap.js`가 원본이고, `node tools/build-inline.mjs`가 그 내용을 `index.html` 끝의 `<!-- exmap:begin -->` 블록에 그대로 끼워 넣습니다 (§3-1) |
| 외부 의존성 | Google Fonts 링크 1개 (없어도 동작 — 시스템 Arial/Helvetica로 대체). 그 밖에 앱이 스스로 보내는 외부 요청은 없음 (§10) |
| 서버 | 필요 없음. 정적 파일 호스팅이면 어디든 (GitHub Pages, S3, Nginx, 사내 웹서버) |
| 데이터 | 브라우저 localStorage에 자동 저장. 서버 저장이 필요하면 §4의 API로 JSON을 꺼내 DB에 넣으면 됩니다 |
| 브라우저 | Chrome / Edge / Safari / Firefox 최신 버전 |
| 라이선스 | MIT |

**전달할 파일**: `index.html`, `manual.html`(언어 선택) + `manual_en/kr/jp/cn.html`, `embed-example.html`, `README.md`, `DEVELOPER.md`, `LICENSE`.
`.claude/` 폴더는 개발 중 미리보기 서버 설정일 뿐이므로 전달·배포 대상이 아닙니다.

## 2. "React + TypeScript + Vite가 필요한가?" — 아니오

이 앱은 프레임워크 없이 완결되어 있습니다. 동업자의 사이트가 React/Vue/Next 등 무엇으로 만들어졌든 아래 세 방법 중 하나로 붙일 수 있고, **A가 거의 항상 정답**입니다.

| 방법 | 작업량 | 언제 |
|---|---|---|
| **A. iframe으로 넣고 API로 통신** | 반나절 | 대부분의 경우. 사이트 기술 스택과 무관하고, 에디터 업데이트가 사이트에 영향을 주지 않음 |
| B. 같은 도메인의 정적 경로로 서비스 | 1시간 | 그냥 `/tools/workflow/` 같은 주소로 열어주기만 하면 될 때 |
| C. React 컴포넌트로 포팅 | 수 주 | 사이트의 상태 관리·디자인 시스템과 완전히 한 몸이 되어야 할 때. 사용자 입장에선 이득이 없으므로 **권장하지 않음** |

### A. iframe + API (권장)

```html
<iframe id="editor" src="/tools/workflow-assist/index.html" style="width:100%;height:700px;border:0"></iframe>
<script>
  const editor = document.getElementById('editor').contentWindow;
  // 문서 넣기
  editor.postMessage({ target: 'workflow-assist', type: 'load', doc: savedJson, requestId: 'a1' }, '*');
  // 문서 꺼내기
  editor.postMessage({ target: 'workflow-assist', type: 'getDoc', requestId: 'a2' }, '*');
  window.addEventListener('message', (ev) => {
    if (ev.data?.source !== 'workflow-assist') return;
    if (ev.data.type === 'doc')    save(ev.data.doc);          // JSON → 서버
    if (ev.data.type === 'change') markDirty();                // 자동 저장 시점마다 발생
  });
</script>
```

완전한 동작 예제는 `embed-example.html`입니다 (같은 폴더에서 열면 바로 동작).

같은 도메인(same-origin)이면 postMessage 없이 직접 호출도 됩니다:
```js
const api = document.getElementById('editor').contentWindow.WorkflowAssist;
api.load(doc); const doc = api.getDoc(); const svg = api.exportSVG();
```

### B. 정적 경로

`index.html`, `manual*.html`을 사이트의 정적 폴더(`public/`, `static/`, `wwwroot/` 등)에 복사하고 링크를 겁니다. 끝.

### C. React 포팅 시 참고

포팅한다면 상태(`state`)는 그대로 쓰고, `renderFigure()`의 SVG 생성 로직을 JSX로, `inspector`의 innerHTML 템플릿을 컴포넌트로 옮기는 순서가 자연스럽습니다. 라우팅(`routeEdge`)·인식(`recognize`)·정렬(`alignSel`, `distribute`)은 순수 함수라 그대로 재사용됩니다.

## 3. index.html 코드 구조

파일 안에서 `/* ---------- 이름 ---------- */` 주석으로 구역이 나뉩니다. (줄 번호는 2026-10-13 기준)

| 줄 | 구역 | 내용 |
|---|---|---|
| 5–184 | `<style>` | UI 크롬 스타일. CSS 변수로 라이트/다크 테마 |
| 186–312 | HTML 마크업 | 상단 바(모드 전환 포함), 왼쪽 툴바, 캔버스 `<svg>`, 오른쪽 인스펙터, 마인드맵용 툴바·캔버스·패널, 상태줄 |
| 327 | i18n | UI 언어(한국어/영어). `I18N_EN` 번역표, `L(원문, 인자)`, `applyStaticI18n()`, `setLang()` |
| 394 | constants | `FONTS`, `HUES`/`FILLS`/`STROKES`(팔레트), `SHAPES`, `PRESETS`, `defaultStyle()`, 사용자 색·이미지 라이브러리(localStorage) |
| 447 | state | 문서 상태 `state`, 선택 `sel`, 뷰 `view`, 현재 도구 `tool` |
| 465 | templates | `TEMPLATES.{rnaseq,consort,prisma,studydesign,ml,approval,phases,dataflow,flowchart,orgchart,pdca,asistobe,roadmap,invivo,cohort}` — 예제 문서 생성 함수. 글자는 `TL(한국어, 영어)`로 불러올 때의 화면 언어를 따른다 |
| 699 | history / persistence | undo/redo 스택(`snapshot`/`undo`/`redo`), `mutate(fn)`, `persist()` |
| 709 | geometry | 포트 좌표, 자동 포트 선택(`resolveEnds`), **직각 연결선 라우터 `routeEdge`**, 둥근 모서리 경로 |
| 783 | rendering | 도형 SVG 생성 `nodeShapeEl`, 노드/밴드/텍스트/연결선 렌더, 오버레이(핸들·포트·가이드) |
| 934 | view | viewBox 기반 확대/축소/이동, `fitPage` |
| 957 | tools | 도구 전환 `setTool`, 도형 추가 `addNodeAt`, 연결선 생성 |
| 970 | smart guides | 드래그 중 중심선·모서리 스냅 `smartSnap` |
| 977 | pointer interaction | 단일 `pointerdown/move/up` 상태 머신 (`drag.mode`: move / resize / connect / reattach / bend / marquee / ink / pan) |
| 1051 | inline editing | 더블클릭 텍스트 편집. 노드·텍스트는 contenteditable(`fillRich`/`readRich`, 선택 글자 크기 도구 `editTools`), 밴드·연결선 라벨은 textarea |
| 1090 | sketch recognition | 손그림 → 도형 인식 (`rdp` 단순화 + 모서리 수 + 축/대각선 비율) |
| 1135 | actions | 삭제·복제·복사/붙여넣기(앱 내부 클립보드 `clip`)·정렬·분배·크기 맞춤·길이 통일·그룹·프리셋 |
| 1157 | inspector | 오른쪽 패널 HTML 생성 `renderInspector` + 위임 이벤트 핸들러 (`data-action`, `data-prop`) |
| 1293 | menus / export | 파일·내보내기 메뉴, `buildExportSVG`, PNG 변환, JSON 입출력, 배경 제거 |
| 1324 | keyboard | 단축키 (방향키 이동, Shift+방향키 크기 조절 `resizeSel`) |
| 1348 | embed API | `window.WorkflowAssist` + postMessage 브리지 (§4) |
| 1378 | mind map mode | 마인드맵 화면: 문서 `mm`, 배치 `mmLayout`(양쪽 균형 트리), 가지 `mmBranch`(굵기가 줄어드는 곡선 리본 + 글씨 밑줄), 그림·클립보드(`mmReadImage`, copy/cut/paste 이벤트), 편집·단축키 `mmKeydown`, 드래그 이동 `mmDrop`, 내보내기 `mmExportSVG`, 화면 전환 `setMode` |
| 1647 | boot | UI 언어 적용 → localStorage 복원 → 없으면 예제 로드 → 렌더 → 마지막 화면이 마인드맵이면 전환 |

**코드 스타일 메모**: 한 줄에 여러 문장을 쓴 압축된 스타일입니다. 읽기 편하게 만들려면 Prettier를 한 번 돌리면 됩니다: `npx prettier --write index.html` (동작은 바뀌지 않습니다).

**렌더링 원칙**: 상태를 바꾼 뒤 `renderCanvas()`(그림만) 또는 `renderAll()`(그림 + 인스펙터)을 호출하는 단순한 "전체 다시 그리기" 모델입니다. 가상 DOM은 없지만 수백 개 요소까지는 충분히 빠릅니다.

### 3-1. Exmap (Experiment Map, `src/exmap.js`)

- **이름 (2026-12-22)**: 기능 이름은 Exmap(읽기: 익스맵, M은 소문자)입니다. 예전 이름은 "데이터 마인드맵"(코드에서는 `datamap`)이었습니다. 손으로 그리는 "마인드맵" 탭은 다른 기능이라 이름이 그대로입니다. 예전 이름은 호환을 위해서만 남아 있습니다: 저장소 키 이전(`storeKey`), 예전 JSON 형식 읽기(`OLD_FORMAT`), 마지막 화면 값(`figureassist.mode`의 `datamap`). CSS·HTML의 짧은 접두어 `dm-`는 그대로 둡니다.

사용자가 올린 데이터(JSON, CSV·TSV, XLSX, Markdown, 텍스트 메모, Claude Doc·Sheet)에서 항목을 뽑아 태그로 분류하고 그리는 탭입니다. 손으로 그리는 기존 마인드맵 탭과는 별개입니다.

- **분리 방식**: 원본은 `src/exmap.js` 한 파일(CSS 포함). 고친 뒤 `node tools/build-inline.mjs`를 실행하면 `index.html`에 그대로 들어갑니다. `--check`는 두 파일이 어긋났는지만 확인합니다. 외부 패키지는 쓰지 않습니다. 이렇게 한 이유는 `index.html` 한 파일만 내려받아 인터넷 없이 열어도 동작해야 하기 때문입니다.
- **기존 코드와의 연결**: 기존 코드는 `window.WorkflowAssistCore`(번역 `L`, `toast`, `download`, `exportPNG`, 팔레트 `HUES`, 글꼴 `fontFamily`, 그림 규격 `style()` 등)를 내보내고, Exmap은 `window.WorkflowAssistExmap`(`show/hide/exportAction/undo/redo/zoom/fit/keydown/...`)을 내보냅니다. `setMode('exmap')`, 내보내기 메뉴, 실행 취소, 확대, 단축키는 모드가 `exmap`일 때 이쪽으로 넘깁니다. 박스 모서리·선 굵기·글자 크기·글꼴은 워크플로우 문서의 `style`을 그대로 씁니다.
- **처리 순서**: 추출(표는 행 1개 = 노드 1개, 텍스트는 제목·날짜·문단 단위) → 분류(태그) → 연결(날짜순은 그릴 때 계산, 데이터에 적힌 선행·후속은 `edges`에 저장) → 그리기.
- **태그 원칙**: 불러온 원본에서 나온 태그(Markdown의 `#태그`·`태그:` 줄, `#`이 없는 표의 태그 열)는 *제안*으로 들어가고, 사용자가 확정해야 노드에 붙습니다. 예외는 두 가지입니다. ① 내부 형식 JSON을 다시 불러올 때. ② 표에서 값의 절반 이상이 `#`으로 시작하는 열(사용자가 직접 적은 태그 열)이 있을 때: 열 지정 창의 "바로 태그로 적용"이 기본으로 켜지고, 끄면 제안으로 들어갑니다.
- **태그 종류(`group`)**: 표의 태그 열 이름(예: 실험 주제·실험 방법·시료·측정법)이 태그의 `group`이 됩니다. 예전 열 이름 대분류·중분류·소분류는 그대로 읽되 실험 주제·실험 방법·실험 단계로 바꿔 저장·표시합니다(`canonGroup`, 저장된 문서와 가지 단계 설정도 열 때 바뀜, 2026-12-21). 한 칸의 여러 태그는 쉼표(`,;|·`)나 `#` 앞 공백으로 나누고 앞의 `#`은 뗍니다. 태그 열이 둘 이상이면 앞의 두 열을 가지 1·2단계로 정합니다. 제안 출처는 규칙(기존 태그 이름이 제목·요약에 있음, `#태그`), Claude(Claude 페이지에서 `claude.use("sample")`), 사용자의 API 키(전문가용) 세 가지입니다.
- **화면**: 보기 범위(전체 보기 / 태그별 보기), 배치(주제별 트리: 맨 위 가지 머리 → 아래로 노드, 중심 노드는 그리지 않음(2026-12-21) / 날짜 축: 가로 날짜, 태그마다 한 줄). 태그 종류가 있으면 "가지 1단계"로 묶을 종류를, 트리에서는 "가지 2단계"로 그 아래 종류를 고릅니다(예: 실험 주제 → 실험 방법 → 노드). 1단계 종류의 태그가 없는 노드는 `{종류} 없음` 묶음(점선 머리)에 들어갑니다. 트리는 "세로 배열"(기본)과 "가로 배열"(가지 머리 왼쪽, 노드는 오른쪽에 세로로) 중에서 고릅니다. 가지 머리는 눌러도 화면이 바뀌지 않으며, 한 태그만 보려면 왼쪽 "태그별 보기"나 태그 목록을 씁니다. 마우스 휠은 마우스 위치를 중심으로 확대·축소하고(Shift+휠은 가로 이동), 빈 곳을 끌면 화면이 움직입니다. 캔버스에서 끌 때는 글자가 선택되지 않으며(`user-select:none`, 누를 때 선택 해제), 펼친 상세의 글자(`.dm-ext`)만 끌어서 선택·복사할 수 있습니다. 상세 글자 위를 눌러도 카드는 접히지 않습니다. 부모에서 나온 선은 작은 점(분기점)에 모였다가 곡선으로 자식에게 갑니다.
- **화면 색**: 어두운 화면만 씁니다(2026-12-21, "밝은 화면"과 선택 버튼은 없앰. 밝은 화면 그리기 코드는 남아 있으나 `isDark()`가 항상 참). 글자는 그림 규격보다 3pt 크게, 카드 폭 264px, 가지 머리 16/15/14.5px입니다. 어두운 화면은 짙은 남색 배경, 청회색 가지 선(`#4F5B6C`), 태그 색 테두리의 가지 머리, 상자 없이 글자만 있는 노드(아이디어는 점선 테두리, 선택은 주황 바탕)입니다. SVG·PNG 내보내기는 화면 색 그대로이고, 내보내기 메뉴의 "SVG (흰 배경)"·"PNG (흰 배경)"은 배치는 그대로 두고 색만 `WHITE`와 `TAG_PAL_WHITE`로 바꿔 그립니다(태그에 직접 정한 색은 `onWhite`가 대비 4.5가 될 때까지 어둡게 함). 이때 '태그 편집' 글자는 뺍니다. 위쪽 막대의 '그림 복사'(`copyImage`)는 같은 흰 배경 그림을 PNG로 클립보드에 넣고, 클립보드가 막힌 곳에서는 PNG 파일로 내려받습니다. 태그가 여러 개인 노드는 태그마다 중복으로 그리고 `중복 N` 표시, 아이디어 노드는 점선 테두리. 노드를 누르면 오른쪽 패널에 요약·원본·연결.
- **링크로 바로 그리기 (2026-12-21)**: Claude Doc·Sheet 링크로 읽었거나 표를 붙여 넣었을 때, 열 이름으로 ID 칸과 제목 칸을 모두 찾으면 "표 열 지정" 창 없이 바로 그립니다. 지금 데이터와 ID가 겹치면 'ID 기준으로 갱신', 아니면 새로 바꿉니다. 캔버스 왼쪽 위에 "실험 목록 6건 · 시료 목록 18행 불러옴" 같은 한 줄과 "열 직접 지정" 버튼이 나오고, 버튼을 누르면 같은 표로 열 지정 창이 열립니다. 두 칸 가운데 하나라도 못 찾으면 예전처럼 창을 띄웁니다. 파일 불러오기는 그대로 창을 거칩니다.
- **저장된 링크 다시 읽기 (2026-12-21)**: Claude Sheet·Doc 링크로 불러오면 그 링크를 이 브라우저에만 저장합니다(`workflowassist.exmap.sheetlink`). Claude 페이지에서 Exmap 탭을 처음 열 때 이 링크를 다시 읽어 Sheet를 기준으로 맞춥니다: 같은 ID는 Sheet 값으로 바뀌고(태그 값·열 이름 포함), 새 행은 더하고, 그 링크에서 왔는데 Sheet에서 지워진 행은 뺍니다(`source.origin`으로 구분, 다른 파일에서 온 노드는 그대로). 페이지에서 직접 붙인 종류 없는 태그만 남기고, 배너에 몇 개를 남겼는지 이름과 함께 보여 줍니다. 읽지 못하면 저장된 데이터를 보여 주고 배너로 알립니다. 브라우저에 남은 예전 값이 그대로 보이던 문제(예전 태그 이름이 Sheet를 고친 뒤에도 남음)를 막기 위한 것입니다.
- **새로 고침 버튼 (2026-12-22)**: 왼쪽 패널 '데이터' 칸에 있고 Claude 페이지에서만 보입니다. 누르면 저장된 링크를 다시 읽어 위와 같은 규칙으로 맞추되, 보던 위치·배율·선택·펼친 카드·태그별 보기·가지 단계는 그대로 둡니다(`applyImport`의 `keepView`). 읽지 못하거나 Sheet가 비어 있으면 보던 데이터를 바꾸지 않습니다. 저장된 링크가 없으면 링크 넣는 창을 엽니다. 몇 분마다 자동으로 읽는 기능은 일부러 넣지 않았습니다(카드를 보는 중에 화면이 바뀌면 불편함).
- **명령줄 그리기 (2026-12-22, `tools/exmap-render.mjs`)**: 페이지를 열지 않고 Exmap 그림(PNG·SVG)을 만듭니다. Doc에 넣을 그림을 Claude가 명령어로 만드는 용도입니다.
  - 사용: `npm ci --prefix tools`(처음 한 번) 뒤 `node tools/exmap-render.mjs --in sheet.json --out exmap.png --doc "노트 이름" --prev <지난번 지문>`. 입력 형식과 나머지 인자는 파일 첫머리에 있고, 예시는 `examples/exmap-sheet.json`(지어낸 데이터)입니다.
  - 설정은 고정입니다: 주제별 트리, 세로 배열, 선행·후속 연결선 켬, 나머지는 페이지 기본값. 그림 아래에 `노트 이름 · 갱신 시각`을 찍습니다.
  - `src/exmap.js`를 Node에서 그대로 실행합니다(`WorkflowAssistCore.headless`일 때 `drawSheets`만 내보냄). 글꼴 목록·색·기본 스타일은 `index.html`의 정의를 읽어 씁니다. 색·모양·글자 크기는 페이지와 같습니다.
  - 촘촘한 배치(`compact`): Doc에서 글자가 잘 보이도록 카드 폭을 내용에 맞추고 간격과 여백을 줄입니다. 명령줄 그림에만 쓰고 페이지 화면과 페이지의 내보내기는 바뀌지 않습니다.
  - 결과의 `docWidth`·`docHeight`는 Doc에 넣을 때 그림에 지정할 표시 크기(px)입니다. 태그 글자가 Doc 본문 글자(16 px)와 비슷해지는 크기이고, 지정하지 않으면 Doc이 그림을 본문 폭까지 늘려 너무 커집니다. 본문 폭(672 px)보다 넓은 그림은 672 px로 줄어들어 글자도 작아집니다.
  - 지문: 갱신 시각을 뺀 그림 내용의 해시입니다. 접힌 카드에 보이는 값(날짜, 실험 주제·방법·단계, 시료, 측정법, 선행·후속, 같은 날짜가 여럿일 때의 ID), Doc 이름, 그리는 코드가 바뀔 때만 달라집니다. 날짜가 있는 실험의 실험명·상태, 시료 목록은 그림에 안 보이므로 지문이 그대로입니다. 열 목록을 따로 관리하지 않습니다.
  - PNG는 브라우저 없이 `@resvg/resvg-js`로 만듭니다. 글꼴(Arimo, Noto Sans KR)은 처음 한 번 Google Fonts에서 `~/.cache/workflow-assist-exmap`에 받습니다. 변경이 없으면 둘 다 쓰지 않고 끝납니다. Sheet 내용은 밖으로 보내지 않습니다.
- **노트용 Exmap: Doc 위젯 출력 (2026-12-22, `tools/exmap-widget.mjs`)**: Claude Doc 안에서 카드를 누르면 상세가 펼쳐지는 위젯 코드를 만듭니다 (PRD 4-1).
  - 사용: `node tools/exmap-render.mjs --in sheet.json --widget exmap.jsx --doc "노트 이름" --prev <지난번 지문>`. `--out`과 함께 써도 됩니다. 위젯만 만들 때는 설치도 글꼴도 필요 없습니다. 결과 예시는 `examples/exmap-widget.jsx`(지어낸 데이터)입니다.
  - 만들어진 파일 내용을 그대로 Doc 위젯의 `code`로 넣습니다. 처음 넣을 때는 widget `create`와 embed, 바뀐 뒤에는 widget `draft` → `publish`입니다.
  - 배치: 가지(실선)는 화면의 트리와 같은 규칙입니다. 카드의 줄은 기둥끼리 맞춥니다. 선행 실험이 있으면 그보다 아랫줄, 같은 실험에서 갈라진 실험은 같은 줄이라 직렬과 병렬이 줄로 보입니다. 날짜 순서를 거슬러 위로 올라가지 않습니다. 선행·후속 점선은 카드 사이 빈 길로만 지나갑니다.
  - 폭은 760 고정(Doc 본문 672 px에 맞춰 0.88배)이고 한 단에 기둥 4개까지입니다. 넘으면 아래 단으로 내려가며 가지 머리에 `이어서`가 붙습니다.
  - 카드는 한 번에 하나만 펼쳐지고, 펼친 만큼 아래 줄이 밀려 내려갑니다. 맨 위 글자는 실험 ID이고, ID가 날짜 형식(`DATE_ID`: 그날 첫 실험은 `2026.01.05`, 둘째는 `2026.01.05-01`, 셋째는 `-02`)이 아니면 날짜입니다. 첫 실험부터 `-01`을 붙인 예전 표도 적힌 그대로 보여 줍니다. 같은 날짜의 실험은 이 ID의 순서로 놓고(`byDate`), 다른 모양의 ID는 그 뒤에 놓습니다. ID가 겹치면 뒤의 것에 `-2`를 붙이되, 날짜만 적은 ID는 셋째 실험(`-02`)과 헷갈리지 않게 ` (2)`를 붙입니다(`freeId`). ID를 보인 카드는 펼치면 날짜 칸의 글이 기간까지 그대로 나옵니다. 표에 없는 선행·후속(예: `2026.01.26 (계획)`)은 선 없이 상세에 글로만 나옵니다.
  - 여러 날 이어진 실험: 입력 JSON에 `일차`(`{ "실험 ID": [ { "날짜", "이름", "요약" } ] }`)를 넣으면 펼친 카드의 `날짜별 기록`에 날짜 순서로 나옵니다(`toDays`). 카드 수와 선은 바뀌지 않습니다. 날짜에는 연도가 꼭 있어야 하고, 하루 요약은 네 줄까지만 보입니다. 마지막 줄에 두 글자 이하의 단어 하나만 남으면 바로 앞 단어도 함께 내립니다(`keepTail`). 표에 없는 ID는 그리지 않고 결과의 `unknownDays`로 알립니다. 예시는 `examples/exmap-sheet-relations.json`입니다.
  - 지문: `--widget`을 쓰면 위젯에 보이는 값(상태, 실험명, 상세)까지 들어갑니다. PNG만 만들 때의 지문은 예전과 같고, 둘은 서로 비교할 수 없습니다.
  - 강조색(`HOT`: 진행 중 테두리, 흐름 강조)은 어두운 화면에서 페이지와 같은 주황 `#F28C28`, 밝은 화면에서 Doc 강조색(`--cds-chart-categorical-1`)입니다. 위젯은 화면이 어두운지 바로 알 수 없어 글자색 토큰(`--cds-text-primary`)의 밝기로 가릅니다. `rgb(from …)`을 읽지 못하는 오래된 브라우저에서는 강조색이 나오지 않습니다.
  - 나머지 색은 Doc 토큰만 씁니다. 태그 색은 7가지뿐이라 가지 태그나 카드 태그가 8개를 넘으면 같은 색이 다시 나옵니다.
- **보기 설정을 담은 링크**: claude.ai 페이지는 `#exmap-tree-vertical-links`, 직접 올린 페이지나 파일은 `?layout=tree&dir=vertical&links=on`(claude.ai는 `?설정`을 페이지에 넘기지 않음). 값은 `tree`/`timeline`, `vertical`/`horizontal`, `links`(없으면 끔)입니다. 이 링크로 열면 Exmap 탭이 열리고 나머지 보기 설정은 기본값으로 시작합니다.
  - 뒤에 `-sheet-<Sheet id>`(파일·직접 올린 페이지는 `&sheet=<Sheet id>`)를 붙이면 그 Claude Sheet를 자동으로 읽습니다. id는 Sheet 주소의 마지막 부분입니다. claude.ai에서 연 페이지에서만 되고, 페이지를 연 사람이 볼 수 있는 Sheet만 읽습니다. 다른 Sheet를 보던 중이면 링크의 Sheet로 바뀌고, 파일로 불러온 데이터나 직접 만든 태그가 있으면 지우지 않고 합칩니다.
- **이름·태그를 바꿀 때 점검 순서**: ① `src/exmap.js`·`index.html`·`examples/`·`DEVELOPER.md`에서 예전 이름을 전부 검색 ② 화면 문구는 새 이름으로, 예전 이름을 읽는 호환 코드(`GROUP_ALIAS` 등)는 남김 ③ 브라우저에 저장된 데이터와 설정도 새 이름으로 옮기는 코드를 넣음(`normalize`, `ui.uiv`) ④ 다시 불러오기 시험으로 예전 값이 JSON과 화면에 남지 않는지 확인 ⑤ 보고에 '검색한 곳과 남은 곳'을 적음.
- **태그 제안 칸 숨김 (2026-12-21)**: 왼쪽 패널의 '태그 제안'(규칙으로 제안·Claude 제안·API 키로 제안)은 화면에서 숨겼습니다(`SHOW_SUGGEST = false`). 기능 코드는 남아 있으며, 태그 열이 없는 다른 사람의 데이터를 분류할 때 `true`로 바꾸면 다시 나옵니다. 숨긴 동안은 표의 태그 열 값과 Markdown·텍스트의 태그 줄·`#태그`를 확정 없이 바로 붙이고, 열 지정 창의 '바로 적용' 체크도 보이지 않습니다.
- **태그 색 (2026-12-21)**: 태그 글자와 가지 머리 테두리는 태그 이름으로 정한 색입니다. 이름의 FNV-1a 해시로 10색 팔레트(`TAG_PAL`, 어두운 배경에서 대비를 맞춘 중간 채도 색)에서 고르므로, 같은 이름의 태그는 카드·날짜 축·태그 목록 어디서나 같은 색입니다. 색은 10개뿐이라 다른 태그가 같은 색이 될 수 있습니다(색은 보조이고 구분은 이름으로 함). 주황은 선택·펼친 카드와 '태그 편집 ›'에만 씁니다.
- **노드 카드와 연결선 기본값 (2026-12-21)**: 가지는 최대 3단계입니다(예: 실험 주제 → 실험 방법 → 실험 단계 → 실험). 불러올 때 가지 1~3단계를 이렇게 정합니다(`branchCols`): ① 열 이름에 분류·주제·방법·단계(category·level·topic·method·stage)가 든 태그 열이 둘 이상이면 그 열들(최대 3개). ② 아니면 첫 태그 열부터 표에서 바로 붙어 있는 태그 열들(최대 3개). 시료·측정·장비·시약·담당처럼 세부 정보 열은 가지로 쓰지 않습니다. 예: `실험 주제 | 실험 방법 | 세부 단계 | 시료 | 측정법` → 실험 주제 → 실험 방법 → 세부 단계. 왼쪽 패널에서 언제든 바꿀 수 있습니다. 트리의 노드는 카드입니다: 첫 줄은 날짜(같은 날짜가 여럿이면 옆에 ID), 그 아래는 가지로 쓰지 않은 종류의 태그 요약(예: `#시료A, #시료B · #방법P`). 같은 묶음 안에서는 날짜순입니다. 노드를 누르면 오른쪽 패널에 실험일 → 실험명 → 분류 경로 → 상태·시료·측정법 → 연결 행(시료 목록) → 요약이 나오고, 태그 수정은 '태그 편집'(접힘) 안에 있습니다. "노드 글자"에서 제목으로 바꿀 수 있고, 날짜가 없는 노드는 제목으로 그립니다. 선행·후속 연결선은 기본으로 끕니다("선행·후속 연결선 표시"로 켬). 예전에 저장된 화면 설정은 한 번만 이 기본값으로 바뀝니다(`ui.uiv` 4; 잠시 나갔던 켬 기본값 uiv 3도 끔으로 되돌림). 연결선 모양: 출발은 카드 오른쪽 가장자리 아래쪽(점 표시), 도착은 왼쪽 가장자리 위쪽(화살촉)이라 두 카드가 같은 높이여도 곡선이 되고, 높이가 비슷하면 위로 휘게 그립니다. 같은 기둥 안이면 오른쪽으로 돌아 들어가고, 거꾸로 가는 연결은 왼쪽으로 돌아갑니다. 트리의 기둥 사이는 곡선이 지나갈 만큼 늘 넓게 둡니다(옆 가지 60px, 맨 위 가지 76px). 연결선을 켜고 꺼도 카드 위치가 바뀌지 않게 하려고 켬·끔과 상관없이 같은 값입니다. 모든 실험 카드는 얇은 회색 테두리(`P.card`)를 두르고, 선택한 카드는 주황 테두리입니다. 연결선의 점과 화살촉은 이 테두리에 정확히 닿습니다(2026-12-21: 예전에는 같은 높이의 카드 사이가 수평 직선이 되어 출발·도착이 안 보였음).
- **오른쪽 패널 대신 펼침 (2026-12-21)**: 오른쪽 상세 패널은 없앴습니다(좁아서 읽기 어렵다는 DH 피드백). 노드를 누르면 카드 아래로 상세가 펼쳐지고 다시 누르면 접힙니다(주제별 트리·날짜 축 공통, 여러 개를 함께 펼칠 수 있음, 저장하지 않음). 펼친 내용은 실험명(날짜 카드일 때), 연결 행의 이름 열(예: 시료명) 줄마다, '태그 편집 ›'입니다. 출처 같은 세부 칸은 보이지 않습니다. 펼친 카드가 화면 아래로 넘치면 화면을 그만큼 올립니다. '태그 편집 ›'을 누르면 `#dm-right`가 작은 떠 있는 창으로 열립니다. 카드의 태그 요약(가지로 쓰지 않은 종류)은 주황 글자로, 자르지 않고 줄을 바꿔 모두 보여 줍니다. 날짜 축에서는 2·3단계 태그도 요약에 들어갑니다.
- **연결 표(`records`)**: 시트가 둘 이상이면 열 지정 창에 "연결 표 (선택)"이 나옵니다. 메인 시트의 노드 ID와 값이 절반 이상 맞는 열이 있는 다른 시트를 자동으로 고르고(예: '시료 목록'의 '실험 ID'), 태그 열(이름에 '태그'·'tag'가 있거나 `#`이 든 열)도 추측합니다. 그 시트의 각 행은 `records`로 저장되어 같은 ID의 노드에 붙습니다(한 칸에 ID가 여러 개면 모두). 노드를 눌러 펼치면 그 노드의 연결 행 이름(열 이름에 '명'·'name'이 든 열)이 줄마다 나옵니다. 연결 표가 없는 Sheet도 그대로 동작합니다. 가지로 쓰지 않은 종류의 태그는 노드 아래에 `#태그` 한 줄로 표시합니다.
- **ID 기준으로 갱신(`merge`)**: 데이터가 있을 때 다시 불러오면 기본 방식입니다. 같은 ID는 값을 고치되 사용자가 붙인 태그(종류 없음 또는 이번 원본에 없는 종류)는 남기고, 새 ID는 추가하며, 이번 원본에 없는 노드는 그대로 둡니다. 두 끝이 모두 이번에 불러온 노드인 연결선과, 이번에 불러온 노드의 연결 행은 새것으로 바꿉니다(이번 불러오기에 연결 표가 없으면 기존 연결 행을 남김). 선행·후속 칸의 괄호 덧말(`T-002 (계획)`)은 ID를 찾을 때 무시합니다. 태그 종류는 이번 원본을 따르고(예: 열 이름이 바뀌어 전에는 다른 종류였던 태그가 이번에는 '실험 주제'. 종류가 있는 예전 태그는 이번 원본 값으로 바뀌고, 종류 없는 태그만 사용자 태그로 남음), 이번 원본의 종류인데 이제 아무 노드도 쓰지 않는 태그는 지웁니다. 시트 칸 앞의 작은따옴표(텍스트로 넣은 날짜 `'2026-01-05`)는 떼고 읽습니다.
- **Claude 페이지 모드**: `window.claude.use`가 있으면 `use("mcp")`로 Claude Docs 연결의 `read` 도구를 써서 Claude Doc과 Claude Sheet를 읽습니다(읽기 전용). **Claude Doc**: `read(project)`로 탭 목록을 받고, 이름이 `Overview`·`색인`·`목록`·`index`인 탭(없으면 첫 탭)을 `projection:"outline"`으로 읽어 표 위치와 표 바로 위 제목을 찾은 뒤, 표마다 `{kind:"view", parentId:<표 id>}`로 모든 행을 읽습니다(`complete:false`면 `next`로 이어 읽음). outline이 줄여 쓴 id(`.97`)는 앞에 나온 전체 id의 앞부분을 붙여 되살립니다. 읽은 표는 열 지정 창으로 넘어가며, 이름에 "실험 목록"이 든 표를 먼저 고릅니다. 노드의 원본 링크는 Doc 링크입니다. **Claude Sheet**: `readSheets` → `readCells`(9,000칸씩). 링크 전체로 한 번, 링크 끝의 id만으로 한 번 시도하고, 두 시도의 오류를 모두 보여 줍니다. 2026-12-21 실제 시험에서 페이지의 `read`는 Doc 링크에 `tool_error` "Can't load the sheet. This artifact may link to a doc instead of a sheet…"를 돌려줬습니다(허용 창 없음). 페이지에서는 Sheet만 읽히는 것으로 보이며, 그래서 같은 창에 **표 붙여 넣기**(방법 2)를 둡니다: Doc에서 표를 복사해 붙여 넣으면 클립보드의 HTML `<table>`을 화면에 넣지 않고 DOMParser로 읽고, 없으면 탭으로 나뉜 글자·Markdown 표·CSV로 읽습니다. 이 방법은 Claude 밖에서 연 페이지에서도 됩니다. "연결 시험" 버튼은 `listTools()`·`describeTool()` 결과만 보여 주며 사용자 데이터를 읽지 않습니다. 페이지 선언(capabilities)은 `{mcp:{servers:[{server:"Claude Docs",tools:["read"]}]}, sample:{}, downloads:{}}`입니다.

### 3-2. 터치 화면 (iPad·휴대폰)

- **입력**: 세 캔버스(워크플로우, 마인드맵, Exmap)는 모두 `touchable(el, {down, move, up, drag, cancel, pan, zoom})`로 포인터를 받습니다. 마우스와 펜은 `down/move/up`으로 그대로 가고, 손가락만 따로 처리합니다. 새 캔버스를 만들면 이 함수를 쓰세요.
  - 두 손가락: 두 손가락의 중심을 기준으로 확대·축소하고 중심을 따라 이동합니다. 도형을 옮기던 중이면 옮기기를 취소합니다.
  - 한 손가락으로 끌기: 화면 이동. 선택한 도형·주제와 조절점, 손그림 도구만 편집으로 처리합니다. 8px 안쪽으로 움직이면 누른 것으로 봅니다.
  - 브라우저의 페이지 확대, 길게 누를 때의 글자 선택·확대경은 캔버스에서 막습니다 (`touch-action`, `touchstart`, Safari `gesturestart`).
- **크기 변화**: `keepView`가 화면 회전이나 패널 여닫기 뒤에 '맞춤' 상태면 다시 맞추고, 확대 중이면 보던 가운데를 지킵니다. 터치 화면(`pointer:coarse`)에서만 동작합니다.
- **배치**: 폭 860px 이하(또는 높이 500px 이하의 터치 화면)에서는 설정 패널을 접고 상단의 패널 단추(`#btn-panel`, `.app.panel-open`)로 엽니다. `pointer:coarse`에서는 단추를 약 44px, 입력 칸 글자를 16px로 키웁니다 (iOS는 16px보다 작은 칸을 누르면 페이지를 확대함).

### 3-3. Trace-assist (`trace/`)

대화 export, 카카오톡, PDF·텍스트를 공통 목록으로 읽어 묶음으로 정리하는 부분입니다(PRD 4-3). 규격과 작업 규칙은 `trace/README.md`에 있고, 시험은 `node trace/check.mjs`입니다. 파일을 읽고 묶음을 만드는 부분은 아직 `index.html`에 들어 있지 않고 명령줄로 씁니다.

만든 Sheet는 Exmap이 읽습니다(`src/exmap.js`).

- `traceCols`: `묶음 ID`와 `요약` 열이 있을 때만 묶음 표로 봅니다. 다른 표의 동작은 바뀌지 않습니다.
- `REL`: 관계 종류별 선 모양과 뜻(`mean`은 실험, `bundle`은 묶음 표). 범례는 `relKey`가 만들고 왼쪽 패널, 내보낸 그림, 노트용 위젯이 함께 씁니다. `edges[].relation`이 없는 연결은 예전 모양 그대로입니다.
- `columnRoutes`: 같은 기둥 안의 연결선. 선마다 세로 자리와 카드에 닿는 높이를 나눕니다. 경로는 `M`·`L`·`Q`와 좌표 쌍만 씁니다(`tools/exmap-render.mjs`가 끝의 두 점으로 화살촉 방향을 정함).
- `flowOf`: 누른 카드의 앞뒤 흐름. 모든 데이터에서 동작하며 내보낸 그림에는 들어가지 않습니다(`focusOff`).
- `끼어듦`은 묶음 표에서만 씁니다. 실험 표에 적혀 있으면 `normalize`가 `병행`으로 바꿔 그립니다. Sheet는 고치지 않습니다.
- `NOT_TAG`: `미확인`, `해당없음`, `미분류`, `없음`처럼 값이 없다는 뜻의 글. 태그로 만들지 않아 빈 칸과 똑같이 그립니다.
- 노드의 `until`, `check`, `where`는 묶음 표에서만 생깁니다.
- `relCols`: `관계 종류`와 `연결 근거` 열은 묶음 표가 아닌 표(예: 실험 목록)에서도 읽습니다. 값은 `선행 실험` 칸의 ID와 같은 순서로 적고, 여러 개면 `;`로 나눕니다(예: `이어짐; 참고`). `연결 근거`는 `;`로만 나누므로 문장 안에 `;`를 쓰지 않습니다. `후속 실험` 칸에만 적힌 연결에는 관계 종류를 붙일 수 없습니다.
- `resultCol`: `Result and Discussion` 열(띄어쓰기와 `&`도 받음)은 노드의 `result`가 되어 펼친 카드에 나옵니다. 어느 표에서나 읽고, 비어 있으면 보이지 않습니다.
- 펼친 카드의 후속은 연결선을 거꾸로 보고 만듭니다. `후속` 칸에 적은 것 중 표에 없는 글은 노드의 `plan`에 남겨 뒤에 붙입니다(`없음`, `미정`은 뺌). Sheet에는 쓰지 않습니다.
- `checkRel`: 관계 종류를 적었는데 연결 근거가 없거나, 쓸 수 없는 값을 적으면 뒤쪽 카드에 `확인 필요`를 붙입니다. 관계 종류가 비어 있으면 이어짐과 같은 점선 화살표로 그리고 알리지 않습니다.
- 노트용 위젯(`tools/exmap-widget.mjs`)도 같은 `REL`로 선을 그립니다. 관계 종류를 적은 표에는 범례에 선마다 뜻이 한 줄씩 나옵니다. 카드를 펼치면 `flowOf`의 흐름은 강조색, 나머지 선은 40%가 됩니다(한 번에 한 카드). 예시는 `examples/exmap-sheet-relations.json`입니다.

## 4. API (임베드용)

에디터 창에는 `window.WorkflowAssist`가 있고, 다른 origin에서는 postMessage로 같은 기능을 씁니다.

### JS API (same-origin)

| 메서드 | 설명 |
|---|---|
| `load(doc)` | JSON 문서를 불러옴 (§5 형식). 잘못된 형식이면 throw |
| `getDoc()` | 현재 문서의 깊은 복사본을 반환 |
| `exportSVG()` | 내보내기용 SVG 문자열 (그리드·선택 표시 없음, 폰트 지정 포함) |
| `loadTemplate(id)` / `templates()` | 예제 불러오기 / 예제 id 목록 |
| `newDocument()` | 빈 문서 |
| `on('change', fn)` | 자동 저장 시점마다 호출. 해제 함수를 반환 |

### postMessage 프로토콜

보내기: `{ target: 'workflow-assist', type, requestId?, ...payload }`
받기: `{ source: 'workflow-assist', type, requestId, ...payload }`

| 보내는 type | payload | 응답 type |
|---|---|---|
| `load` | `doc` | `loaded` |
| `getDoc` | — | `doc` (`{doc}`) |
| `exportSVG` | — | `svg` (`{svg}`) |
| `loadTemplate` | `id` | `loaded` |
| `newDocument` | — | `loaded` |
| `templates` | — | `templates` (`{templates:[...]}`) |
| (오류 시) | | `error` (`{message}`) |

에디터가 스스로 보내는 이벤트: `{ source:'workflow-assist', type:'change' }` — 부모 창으로 자동 저장 시점마다 전송.

PNG가 필요하면 `exportSVG()` 결과를 서버에서 변환하거나(예: `sharp`, `resvg`, Inkscape CLI), 브라우저에서 `<canvas>`에 그려 `toBlob`하면 됩니다 (`exportPNG()` 참고).

## 5. 문서 JSON 형식

```jsonc
{
  "page":  { "w": 1200, "h": 680 },                 // 캔버스(=내보내기) 크기, px
  "style": {                                        // 그림 전체 규격
    "font": "helvetica",                            // FONTS id: helvetica | notosans | plex | times
    "fontSize": 12, "textColor": "#1A1A1A",
    "stroke": "#1A1A1A", "strokeWidth": 1.2,        // 기본 선 색·굵기
    "radius": 4, "arrowSize": 8, "gap": 48, "grid": 10,
    "bandFill": "#F4F5F7", "preset": "nature"       // nature | cell | mono
  },
  "elements": [ /* 아래 4종 */ ],
  "edges":    [ /* 연결선 */ ],
  "groups":   [ { "id": "g1", "members": ["n1","n2","e1"] } ]
}
```

요소 4종 (`elements[]`):

```jsonc
// 노드 — 필수: id,type,shape,x,y,w,h,label
{ "id":"n1", "type":"node", "shape":"rounded", "x":100, "y":100, "w":140, "h":48,
  "label":"두 줄은\n\\n으로", "fill":"#DCE8F6",
  "stroke":"#2F6DB5",        // 생략 시 style.stroke, "none" 이면 테두리 없음
  "strokeWidth":1.2, "fontSize":12, "bold":false, "align":"left", "textColor":"#1A1A1A",
  "runs":[{"s":5,"e":9,"fs":9}],  // 선택: label의 [s,e) 글자만 fs 크기 (노드·텍스트). 없으면 전부 fontSize
  "src":"data:image/png;base64,...", "mono":true, "frame":false, "srcOriginal":"..."  // shape:"image" 전용
}
// 단계 밴드 (항상 노드 뒤에 그려짐)
{ "id":"b1", "type":"band", "x":40, "y":40, "w":1120, "h":170,
  "label":"a  Sample collection",   // 첫 글자 + 공백 2칸 → 패널 문자로 굵게
  "fill":null, "radius":6, "border":"none" }         // border: none | solid | dashed
// 텍스트
{ "id":"t1", "type":"text", "x":60, "y":60, "label":"Figure 1", "fontSize":14, "bold":true, "color":"#1A1A1A" }
// 손그림 원본 (인식하지 않고 남긴 스케치)
{ "id":"k1", "type":"ink", "pts":[{"x":1,"y":2}, ...], "stroke":"#1A1A1A" }
```

`shape` 값: `rect rounded pill diamond ellipse parallelogram cylinder hexagon chevron triangle star document cloud image`

연결선 (`edges[]`):

```jsonc
{ "id":"e1",
  "from": { "node":"n1", "port":"auto" },   // port: auto | t | r | b | l   /  노드 없이 { "x":.., "y":.. } 자유 끝점도 가능
  "to":   { "node":"n2", "port":"l" },
  "route":"ortho",                          // ortho | straight | curve
  "startHead":"none", "endHead":"arrow",    // none | arrow | open | dot
  "dash":false, "label":"Yes",
  "bend":58,                                // 직각 경로 꺾임 위치 오프셋(px). 생략 시 자동 대칭
  "stroke":"#1A1A1A", "strokeWidth":1.2, "fontSize":11 }
```

id는 문서 안에서만 유일하면 되는 문자열입니다. 좌표 단위는 캔버스 px (SVG user unit).

### 마인드맵 문서

워크플로우 문서와 따로 저장됩니다. JSON 불러오기는 `root`가 있으면 마인드맵으로 판단해 화면을 바꿉니다.

```jsonc
{ "layout":"balanced",      // "balanced"(양쪽) | "right"
  "shape":"text",           // 주제 기본 모양: "text"(글씨 + 밑줄) | "box"
  "theme":"colorful",       // "colorful" | "mono"
  "font":"helvetica",       // FONTS의 id
  "root":{ "id":"t1", "text":"중심 주제", "collapsed":false, "children":[
    { "id":"t2", "text":"주요 주제", "side":"R", "ci":0,   // side: 1단계만 "L"|"R", ci: 가지 색 번호
      "color":"#2F6DB5", "fs":24, "bold":false,            // 선택: 색·글자 크기·굵게 직접 지정
      "shape":"circle",                                    // 선택: "text"|"box"|"ellipse"|"circle"|"shadow" (중심 주제 기본은 ellipse)
      "fill":"#FFFFFF",                                    // 선택: 중심 주제 바탕색 (기본은 노란색)
      "img":{ "src":"data:image/png;base64,...", "w":110, "h":80, "nw":480, "nh":350 },  // 선택: 붙인 그림(긴 변 480px 이하로 저장), w·h는 화면 크기
      "children":[ { "id":"t3", "text":"하위 주제", "children":[] } ] } ] } }
```

### 5-1. Exmap 문서

내보내기·다시 불러오기 형식입니다. 상단 "JSON 불러오기…"로 열어도 `nodes` 배열이 있으면 Exmap으로 넘어갑니다. 예시: `examples/exmap-sample.json` (지어낸 데이터).

```jsonc
{ "format":"workflow-assist.exmap", "version":1, "title":"불러온 데이터 이름",
  "nodes":[
    { "id":"P-01",                 // 원본 ID, 없으면 자동 생성 (파일이름-행번호 / 파일이름-줄번호)
      "type":"item",               // "item" | "idea"
      "title":"설문 문항 초안 작성",
      "date":"2026-02-02",         // 선택, YYYY-MM-DD
      "status":"완료",             // 선택, 원본 값 그대로
      "tags":["설문"],             // 여러 개 가능
      "summary":"…",               // 선택. 표에서 지정하지 않은 열은 "열 이름: 값" 줄로 여기에 들어감
      "source":{ "name":"exmap-sample.csv", "location":"2행", "link":"https://…" } } ],
  "edges":[ { "from":"P-01", "to":"P-02", "kind":"sequence" } ],   // kind: "sequence"(선행→후속) | "idea"(아이디어→항목)
  "tags":[ { "name":"설문", "color":"#2F6DB5", "description":"선택", "group":"분류" } ],   // color·description·group 선택. group = 태그 종류(표의 열 이름)
  "recordsLabel":"시료 목록",      // 선택. 연결 표 이름
  "records":[ { "nodes":["P-01"], "tags":["가상시료X"], "fields":{ "시료명":"…", "사용량":"1 µL" }, "sheet":"시료 목록" } ] }   // 선택. 연결 표의 행
```

## 6. 브라우저 저장소 키

| 키 | 내용 |
|---|---|
| `figureassist.doc.v3` | 마지막 작업 문서 (JSON) |
| `figureassist.colors.v2` | 사용자 추가 색 `{fill:[],stroke:[],text:[]}` |
| `figureassist.images` | 이미지 라이브러리 `[{id,name,src(dataURL),w,h}]` |
| `figureassist.lang` | UI 언어 `ko` / `en` (없으면 브라우저 언어로 결정: 한국어면 `ko`, 그 외 `en`) |
| `figureassist.mode` | 마지막 화면 `workflow` / `mindmap` / `exmap` |
| `figureassist.mindmap.v1` | 마인드맵 문서 (JSON, 아래 형식) |
| `workflowassist.exmap.v1` | Exmap 문서 (§5-1 형식) |
| `workflowassist.exmap.sheetlink` | 마지막으로 읽은 Claude Sheet·Doc 링크 (페이지를 열 때 다시 읽는 데 씀) |
| `workflowassist.exmap.ui.v1` | Exmap 보기 설정 (보기 범위·배치·연결선·가지 단계 `br1`/`br2`/`br3`·화면 색 `theme`(지금은 쓰지 않음)·트리 방향 `dir`·노드 글자 `leaf`·설정 판 `uiv`) |
| `workflowassist.exmap.suggest.v1` | 확정 전 태그 제안과 거절한 제안 |
| `workflowassist.exmap.apikey` / `.apimodel` | "API 키로 제안"에 쓰는 사용자의 Anthropic API 키와 모델 이름 (사용자가 넣었을 때만) |

호스트 사이트가 문서를 서버에 저장한다면 `load()`/`getDoc()`만 쓰고 localStorage는 무시해도 됩니다.

## 7. 확장하기

- **도형 추가**: `SHAPES`에 항목(id·라벨·아이콘) 추가 → `nodeShapeEl()`의 `switch`에 SVG 생성 case 추가 → 필요하면 `defaultSize()`·`renderNode()`의 텍스트 위치 보정.
- **예제 추가**: `TEMPLATES`에 함수 추가(`N()`, `E()`, `band()`, `T()` 헬퍼 사용) → 상단 "파일" 메뉴에 `<button data-act="tpl:아이디">` 추가.
- **프리셋 추가**: `PRESETS`에 항목 추가 (글꼴·선 굵기·모서리·화살표·밴드색).
- **글꼴 추가**: `FONTS`에 항목 추가 + `<link>`의 Google Fonts 목록에 패밀리 추가. 한글이 있으면 KR 계열 폰트를 쓰세요.
- **팔레트 변경**: `HUES`(채움 계열), `STROKES`(선·글자), `EXTRA_COLORS`(추가 팝업의 후보색).
- **UI 문구/언어**: 한국어 원문이 키입니다. 새 문구는 `L('원문')`으로 감싸고(마크업은 `data-i18n` / `data-i18n-title` 속성) `I18N_EN`에 영어를 추가합니다. 인자는 `L('{n}개 선택',{n})`, 단수형은 `'키|1'`. 언어를 늘리려면 `I18N_EN`과 같은 표를 하나 더 만들고 `L()`과 언어 버튼을 확장합니다.

## 8. 알려진 제약과 개선 후보

- 손그림 인식은 규칙 기반(단순화 → 모서리 수 → 축/대각선 비율)입니다. 정확도를 높이려면 `recognize()`를 $P/$1 인식기나 작은 모델로 교체하면 됩니다.
- 이미지 "배경 제거"는 가장자리에서 이어진 단색 배경만 처리합니다(플러드 필). 사진에는 서버 측 세그멘테이션이 필요합니다.
- PNG 내보내기는 브라우저 `<canvas>`로 그리므로 시스템 글꼴이 쓰입니다. 정확한 글꼴이 필요하면 SVG를 서버에서 변환하세요.
- 다중 사용자 동시 편집, 서버 저장, 로그인은 범위 밖입니다 — 호스트 사이트가 §4 API로 감싸는 구조를 전제로 합니다.
- 접근성: 키보드 단축키는 있으나 스크린리더용 ARIA는 최소한입니다.

## 9. 로컬 실행·테스트

```bash
python -m http.server 5173     # 또는 npx serve, 아무 정적 서버
```
`http://localhost:5173/` (에디터), `http://localhost:5173/embed-example.html` (통합 예제), `http://localhost:5173/manual.html` (설명서).
자동화 테스트는 없습니다. 수동 확인 목록: 노드 드래그 스냅 → 포트 드래그로 새 노드 → 더블클릭 편집 → 다중 선택 정렬 → 손그림 → SVG 내보내기 → 새로고침 후 복원.

## 10. 외부 요청 점검 (2026-12-21)

사용자 데이터는 브라우저 저장소(localStorage)와 사용자가 내려받는 파일에만 저장합니다. 점검 결과:

| 위치 | 요청 | 사용자 데이터 전송 | 비고 |
|---|---|---|---|
| `index.html` `<head>` | `fonts.googleapis.com` 글꼴 CSS (→ `fonts.gstatic.com`) | 없음 (요청 자체로 IP·Referer는 Google에 전달됨) | 오프라인이면 실패하고 시스템 글꼴로 대체, 동작에는 영향 없음 |
| `manual_*.html` | `fonts.googleapis.com` 글꼴 CSS | 없음 | 위와 같음 |
| Exmap "API 키로 제안" | `api.anthropic.com/v1/messages` | **있음** (노드 제목·요약 일부·태그) | 사용자가 키를 넣고, 보낼 내용을 확인 창에서 본 뒤 누를 때만. Claude 페이지에서는 CSP로 막힘 |
| Exmap Claude 페이지 모드 | `claude.use("mcp")`, `claude.use("sample")` | 있음 (claude.ai 안에서만) | Claude 페이지로 열었을 때, 사용자가 버튼을 누를 때만 |

분석 도구, 추적 스크립트, 외부 이미지, `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon`은 위 "API 키로 제안" 1곳 외에 없습니다.

참고: 임베드 API(§4)는 `postMessage(..., '*')`로 응답하므로, 앱을 iframe으로 넣은 어떤 페이지든 `getDoc`으로 워크플로우 문서를 받을 수 있습니다. 외부 서버 요청은 아니지만, 공개 주소에 올린다면 받을 origin을 제한하는 것이 안전합니다. Exmap 문서는 이 API로 노출하지 않습니다.

