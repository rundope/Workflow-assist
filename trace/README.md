# Trace-assist 공통 규격 (PRD.md 4-3)

기록 파일을 읽어 **공통 목록**으로 바꾸고, 그 목록을 **묶음**으로 정리해 Sheet와 Exmap으로 넘기는 부분입니다. 읽는 부분 4개(Claude, ChatGPT, 카카오톡, PDF·텍스트)와 묶음 정리 도구가 있습니다. 묶음을 나누는 일은 AI가 `bundle/RULES.md`대로 하고, 코드는 AI에게 줄 글을 만들고 답을 검사합니다. AI를 부르거나 밖으로 보내는 코드는 없습니다. 이 폴더의 예시는 **지어낸 시험 데이터**이고, `samples/scott-diary/`만 저작권이 끝난 공개 자료입니다.

## 폴더

```
trace/
  schema/records.schema.json   공통 목록 (읽는 부분의 출력)
  schema/bundles.schema.json   공통 양식 칸 (묶음 정리 단계의 출력)
  schema/criteria.schema.json  분류 기준 (사용자가 확인한 것)
  schema/draft.schema.json     묶음 초안 (AI의 답)
  lib/                         검사기, zip 풀기, 파일 알림 (공용)
  bundle/                      묶음 규칙(RULES.md), 요청 글, 날짜·숫자 검사, 묶음 ID 이어 주기, Sheet 표
  readers/index.mjs            읽는 부분 등록 (공용, 네 개가 이미 등록됨)
  readers/<이름>/reader.mjs    읽는 부분: claude, chatgpt, kakaotalk, document(PDF·텍스트)
  readers/<이름>/samples/<예시>/  입력 파일 + expected.json(정답)
  samples/lab-note/            시험용 합성 실험노트와 분류 기준·초안·묶음 정답
  samples/scott-diary/         공개 시험 자료 (Scott 일기 1~2장)와 분류 기준·초안
  run.mjs                      파일 → 공통 목록
  bundle.mjs                   공통 목록 → 묶음 → Sheet
  check.mjs                    시험
```

## 쓰는 순서

```
node trace/run.mjs 내보낸파일.zip --out 목록.json
node trace/bundle.mjs request 목록.json --criteria 기준.json --out 요청      요청-1.md를 AI에게 주고 답(JSON)을 파일로 저장
node trace/bundle.mjs build   목록.json --criteria 기준.json --draft 답.json --out 묶음.json
node trace/bundle.mjs build   새목록.json --criteria 기준.json --draft 새답.json --base 묶음.json --out 묶음-2.json   데이터를 더해 다시 묶을 때
node trace/bundle.mjs sheet   묶음.json --out 묶음-sheet.json --csv 묶음.csv
node tools/exmap-render.mjs --in 묶음-sheet.json --out 그림.png --doc "문서 이름" --time "갱신 시각"
node trace/bundle.mjs confirm 묶음.json --out 묶음-확인.json               사용자가 확인했다고 말한 뒤에만
```

- **분류 기준**(`criteria.schema.json`)은 사용자와 정합니다. `confirmed`가 `true`가 아니면 정리를 시작하지 않습니다. 이름 목록이 비어 있으면 정하지 않은 것이고, 목록에 없는 이름이 나오면 "확인 필요"로 표시합니다. 처음 해 보는 경우는 `samples/lab-note/criteria.json`을 본떠 만듭니다.
- **자료가 길면** 요청을 여러 번으로 나눕니다(기본 60,000자). 두 번째부터 `--part 2 --draft 답1.json`처럼 앞의 답을 넣으면 같은 목적이 같은 묶음 ID로 이어집니다. `build`에는 답을 모두 넣습니다.
- **요청 글에는 원문이 그대로 들어 있습니다.** 어느 AI에 붙여 넣을지는 사용자가 정합니다.
- **다시 묶을 때는 `--base`에 예전 묶음 파일을 넣습니다.** 목록과 답은 예전 자료까지 포함한 전체로 만듭니다. 같은 기록이 가장 많이 든 묶음이 예전 ID를 이어받고, 새 묶음은 지금까지 쓴 번호의 다음부터 받습니다. 없어진 ID는 다시 쓰지 않습니다. 묶음이 나뉘면 기록이 많은 쪽이 ID를 이어받습니다. 화면에 그대로·새로·없어진·나뉜·합쳐진 ID가 나옵니다.
- 이어 주는 근거는 묶음 파일의 `keys`(기록 내용의 짧은 지문)입니다. 원문의 글을 고치면 그 기록의 지문이 바뀝니다. 묶음의 기록이 모두 바뀌었으면 원문의 자리와 요약으로 짐작하고, 짐작한 것을 알립니다.
- **만든 묶음은 늘 "초안"**이고 Sheet 이름에도 "(초안)"이 붙습니다.

### 코드가 찾는 확인할 점 (`checks`)

| code | 뜻 |
|---|---|
| `weekday`, `date-order` | 요일이 달력과 다름, 날짜가 앞으로 돌아감 |
| `date-unreadable`, `date-year` | 날짜를 읽지 못함, 연도를 정할 근거가 없음 |
| `date-computed`, `date-utc` | 연도를 계산해서 정함, UTC 날짜를 그대로 씀 |
| `number` | 한 줄 안의 곱셈·덧셈·합계가 맞지 않음 |
| `gap`, `no-date` | 한 묶음이 `gapDays` 이상 끊김, 날짜 없음 |
| `no-reason`, `link-order`, `link-cycle` | 연결 근거 없음, 선행 묶음이 더 늦음, 연결이 한 바퀴 돎 |
| `new-name`, `unassigned`, `reader` | 기준에 없는 이름, 어느 묶음에도 없는 항목, 읽을 때의 알림 |
| `ai` | AI가 적은 것 (떨어진 곳의 값 차이, 바뀐 대상이나 방법) |

- 연도가 없는 날짜는 앞 날짜와 가장 가까운 해로 계산합니다. 반년 넘게 건너뛴 기록은 해가 틀릴 수 있고, 그때는 보통 `date-order`가 함께 나옵니다. 첫 날짜에 연도가 없으면 사용자가 정한 `startDate`만 씁니다.
- 대화 export의 시간은 UTC입니다. 분류 기준의 `utcOffset`에 `+09:00`을 적으면 한국 날짜로 바꿉니다.
- 흩어진 값끼리의 차이는 코드가 찾지 못합니다. AI가 찾아 적은 것도 빠짐이 있을 수 있습니다.

### Sheet와 Exmap

첫 시트에 `묶음 ID`와 `요약` 열이 있으면 Exmap이 묶음 표로 읽습니다. 관계 종류마다 선 모양이 다르고, 카드를 누르면 그 카드로 들어오고 나가는 흐름만 진하게 보입니다. 선행 묶음, 관계 종류, 연결 근거는 `; `로 나누며 순서가 서로 맞아야 합니다.

## 읽는 부분 하나를 만들 때의 규칙

1. **자기 폴더 `readers/<이름>/`만 고칩니다.** 공용 파일(`schema/`, `lib/`, `readers/index.mjs`, `run.mjs`, `check.mjs`)과 `PRD.md`, `index.html`은 고치지 않습니다. 공용 파일을 바꿔야 하면 멈추고 통합 세션에 알립니다.
2. `reader.mjs`는 `{ id, ready, detect(files), read(files) }`를 기본으로 내보냅니다. `files`는 `[{ name, bytes: Uint8Array }]`이고 zip은 `run.mjs`가 풀어서 넘깁니다(zip 안의 zip도 세 겹까지). `read`는 공통 목록을 돌려줍니다(Promise). 다 만들면 `ready: true`로 바꿉니다.
3. `files`에는 export에 함께 든 다른 파일도 섞여 있습니다. 자기 형식의 파일만 골라 읽고, `source.files`에는 실제로 읽은 파일만 적습니다. `detect`는 자기 형식일 때만 `true`를 돌려주고 오류를 내지 않아야 합니다.
4. 나중에 `index.html`에 넣으므로 브라우저에서 그대로 도는 코드만 씁니다. Node 전용 기능, 외부 패키지, 밖으로 보내는 요청은 쓰지 않습니다. 파일을 나누면 같은 폴더 안에서 `./`로 불러옵니다.
5. 시험은 `node trace/check.mjs <이름>`입니다. 주어진 예시의 `expected.json`은 고치지 않습니다. 틀렸다고 보이면 통합 세션에 알립니다. 새 경우는 `samples/` 아래에 폴더를 더해 시험합니다.
6. 예시는 지어낸 데이터만 넣고 "지어낸 시험 데이터"라고 적습니다. 실제 파일로 하는 시험은 저장소 밖에서만 합니다.

## 공통 목록의 칸

모든 칸을 항상 적고, 원문에 없으면 `null`(첨부는 `[]`)로 둡니다. **읽는 부분은 짐작하거나 고치지 않습니다.** 원문의 날짜 오류와 숫자 불일치를 다음 단계에서 잡아야 하기 때문입니다.

| 칸 | 내용 |
|---|---|
| `id` | `r1`부터 순번. 이 목록 안에서만 씀. 묶음은 순번이 아니라 `where`로 원문을 가리킴(다시 내보내면 순번이 바뀔 수 있어서) |
| `time` | ISO 형식. 원문에 적힌 만큼만(날짜만, 분까지, 초까지). 시간대가 원문에 없으면 붙이지 않음 |
| `timeText` | 원문 표기 그대로. 두 곳에서 왔으면 ` \| `로 이음 |
| `timeFrom` | `self` = 항목 자체에 적힌 시간, `heading` = 위쪽 날짜 줄에서 가져온 시간 |
| `speaker` | 원문에 적힌 이름 그대로(`human`, `user`, 대화방 이름 등) |
| `role` | `user`, `assistant`, `system`, 모르면 `null` |
| `text` | 내용 원문. 줄바꿈도 그대로 |
| `heading` | 제목이나 날짜 줄이면 단계(1부터), 아니면 `null` |
| `attachments` | `{ name, text }`. 내용이 파일에 없으면 `text`는 `null` |
| `where` | `file`, `part`(대화 ID), `partTitle`, `item`(메시지 ID), `page`, `line`, `lineEnd`. 쪽과 줄은 1부터. `item`, `page`, `line` 가운데 하나는 꼭 적음 |

- **순서**는 원문 순서입니다. 시간으로 다시 정렬하지 않습니다.
- **시간이 없는 자료**: `time`을 `null`로 둡니다. 파일의 수정 시각으로 채우지 않습니다.
- **날짜 줄이 있는 자료**: 날짜만 적힌 줄이나 제목은 그 아래 항목의 시간이 됩니다. 날짜 줄 자체도 항목으로 남깁니다(카카오톡의 날짜 구분선은 제외). 본문 속 날짜("1월 9일 표를 예약")는 시간으로 쓰지 않습니다. 회의록의 `일시: …` 줄은 날짜 줄입니다.
- **읽을 수 없는 날짜**(없는 날짜, 연도가 없는 날짜): `time`은 `null`, `timeText`에는 원문을 남기고 `time-unreadable`로 알립니다. 앞 날짜를 이어 쓰지 않습니다. 요일이 틀린 날짜는 그대로 읽습니다.
- **말한 사람이 없는 자료**: `speaker`와 `role`을 `null`로 둡니다. 카카오톡의 "들어왔습니다" 같은 안내 줄은 `speaker`가 `null`, `role`이 `system`입니다. 카카오톡은 누가 본인인지 파일에 없으므로 `role`은 `null`입니다.
- **빠뜨린 것은 `warnings`에 개수로 남깁니다**: `branch-omitted`(고쳐 쓰거나 다시 만들기 전의 가지), `hidden-omitted`(생각 과정, 도구, 숨은 메시지), `junk-skipped`(대화가 아닌 값), `attachment-no-text`, `time-unreadable`, `line-unreadable`, `page-unreadable`, `file-missing`(나뉜 파일의 번호가 비었거나 목록에 적힌 파일이 없음), `file-skipped`(읽지 않은 대화 파일), `duplicate-omitted`(나뉜 파일에 두 번 든 대화의 이전 판), `order-guessed`(부모를 찾지 못해 파일 순서로 이음).

## 형식별로 확인한 것과 확인하지 못한 것 (2026-12-23)

네 형식 모두 만든 회사의 공식 형식 문서는 찾지 못했습니다. 아래는 GitHub 코드 검색에 나온 공개 해석기와 그 문서의 발췌로 확인한 것이고, 실제 export 파일과는 대조하지 않았습니다.

**Claude** (`conversations.json`)
- 대화: `uuid`, `name`(비어 있을 수 있음), `created_at`, `updated_at`, `chat_messages`. 메시지: `uuid`, `text`, `content`, `sender`(`human`/`assistant`), `created_at`, `attachments[{file_name, extracted_content}]`, `files[{file_name}]`(내용 없음), `parent_message_uuid`.
- 고쳐 쓴 메시지는 같은 부모 아래 가지로 들어 있습니다. 마지막으로 본 가지의 표시는 보통 없으므로 **가장 늦은 끝 메시지에서 부모를 따라 올라간 길**을 씁니다. `parent_message_uuid`가 없는 예전 파일은 파일 순서를 씁니다.
- `content`에서 `type`이 `text`인 것만 빈 줄 하나로 이어 `text`에 넣고, 나머지(`thinking`, `tool_use`, `tool_result` 등)는 `hidden-omitted`로 셉니다. `content`가 없으면 메시지의 `text`를 씁니다.

**ChatGPT** (`conversations.json` 또는 `conversations-000.json`, `-001.json`…)
- 대화: `id`·`conversation_id`, `title`, `mapping`, `current_node`. 노드: `id`, `message`, `parent`. 최근 파일에는 `children`이 없으므로 `parent`만 씁니다.
- `current_node`에서 부모를 따라 올라간 길을 씁니다. 없거나 끊겼으면 가장 늦은 끝 메시지에서 시작합니다.
- 시간은 epoch 초입니다. `time`은 UTC의 밀리초까지, `timeText`는 원래 숫자입니다. 메시지에 시간이 없으면 `null`입니다.
- `author.role`이 `user`·`assistant`이고 `content_type`이 `text`·`multimodal_text`인 것만 항목으로 만듭니다. `is_visually_hidden_from_conversation`, `system`, `tool`은 `hidden-omitted`입니다. `parts`의 글은 줄바꿈으로 잇고 그림은 첨부로 넣습니다.

**카카오톡** (기기마다 다름)

| 기기 | 모양 |
|---|---|
| Windows `.txt` | `--------------- 2026년 1월 5일 월요일 ---------------` 아래 `[이름] [오후 3:21] 내용` (예시 있음) |
| Android `.txt` | `2026년 1월 5일 오후 3:21, 이름 : 내용` |
| iOS `.txt` | `2026. 1. 5. 오후 3:21, 이름 : 내용` |
| Mac `.csv` | `Date,User,Message` 열, 시각은 `2026-01-05 15:21:33` |

- 앞의 형식 머리글이 없는 줄은 바로 앞 메시지에 이어지는 줄입니다. 첨부는 `사진` 같은 글로만 남으므로 `text`에 그대로 둡니다.
- 확인하지 못한 것: iOS 모양은 해석기 한 곳에서만 확인함. 영어 화면의 형식, 파일의 문자 인코딩과 줄바꿈(BOM, CRLF), 큰 대화를 나눠 저장할 때의 이름.

**PDF·텍스트**
- 빈 줄로 나뉜 문단 하나가 항목 하나입니다. 제목과 날짜 줄은 따로 한 항목입니다. Markdown 제목은 `#`을 빼고 `heading`에 단계를 적습니다. PDF는 `page`를, 텍스트는 `line`·`lineEnd`를 적습니다.
- 말한 사람은 회의록의 `○의장 이름`처럼 표시가 분명할 때만 적습니다. "이름: 내용" 모양은 참석자 목록에 있는 이름이거나 두 사람이 번갈아 나와 앞 사람으로 되돌아올 때처럼 근거가 분명할 때만 말한 사람으로 읽고, 아니면 그대로 둡니다.
- 외부 패키지 없이 PDF를 읽으므로 글자 정보가 들어 있는 PDF만 대상입니다. 스캔한 그림 PDF, 암호 PDF, 글자표가 없는 PDF는 `page-unreadable`로 알립니다. 깨진 글자를 내보내지 않습니다.

## 공통 양식 칸 (`bundles.schema.json`)

PRD 4-3의 표를 코드로 옮긴 것입니다. 묶음 ID = `id`, 대·중·소분류 = `level1`·`level2`·`level3`, 요약 = `summary`, 날짜 = `date{start, end}`, 원문 위치 = `sources`, 확인 필요 = `needsCheck`, 태그 = `tags{group, name}`. 선행 묶음, 관계 종류, 연결 근거는 `links{from, relation, reason}`으로 묶었습니다. 선행 묶음이 여럿이면 관계와 근거가 각각 다르기 때문입니다.

`samples/lab-note/`의 노트에는 요일 오류 하나와 숫자 불일치 하나를 일부러 넣었습니다. `criteria.json`, `draft.json`으로 만든 결과가 `expected-bundles.json`과 같아야 시험을 통과합니다. 이 정답은 아직 확인받지 않은 초안입니다. `status`는 만든 직후 `초안`이고, 전체 확인할 점은 `checks`에 모읍니다.
