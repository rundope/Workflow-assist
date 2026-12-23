# Trace-assist 공통 규격 (PRD.md 4-3)

기록 파일을 읽어 **공통 목록**으로 바꾸고, 그 목록을 **묶음**으로 정리해 Sheet와 Exmap으로 넘기는 부분입니다. 지금은 규격, 예시, 시험 도구만 있고 읽는 부분 4개는 틀만 있습니다. 묶음 정리 단계는 아직 없습니다. 이 폴더의 예시는 모두 **지어낸 시험 데이터**입니다.

## 폴더

```
trace/
  schema/records.schema.json   공통 목록 (읽는 부분의 출력)
  schema/bundles.schema.json   공통 양식 칸 (묶음 정리 단계의 출력)
  lib/                         검사기, zip 풀기 (공용)
  readers/index.mjs            읽는 부분 등록 (공용, 네 개가 이미 등록됨)
  readers/<이름>/reader.mjs    읽는 부분: claude, chatgpt, kakaotalk, document(PDF·텍스트)
  readers/<이름>/samples/<예시>/  입력 파일 + expected.json(정답)
  samples/lab-note/            시험용 합성 실험노트와 묶음 정답 (통합 단계용)
  run.mjs                      파일 → 공통 목록
  check.mjs                    시험
```

## 읽는 부분 하나를 만들 때의 규칙

1. **자기 폴더 `readers/<이름>/`만 고칩니다.** 공용 파일(`schema/`, `lib/`, `readers/index.mjs`, `run.mjs`, `check.mjs`)과 `PRD.md`, `index.html`은 고치지 않습니다. 공용 파일을 바꿔야 하면 멈추고 통합 세션에 알립니다.
2. `reader.mjs`는 `{ id, ready, detect(files), read(files) }`를 기본으로 내보냅니다. `files`는 `[{ name, bytes: Uint8Array }]`이고 zip은 `run.mjs`가 풀어서 넘깁니다. `read`는 공통 목록을 돌려줍니다(Promise). 다 만들면 `ready: true`로 바꿉니다.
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
- **날짜 줄이 있는 자료**: 날짜만 적힌 줄이나 제목은 그 아래 항목의 시간이 됩니다. 날짜 줄 자체도 항목으로 남깁니다(카카오톡의 날짜 구분선은 제외). 본문 속 날짜("1월 9일 표를 예약")는 시간으로 쓰지 않습니다.
- **읽을 수 없는 날짜**(없는 날짜, 연도가 없는 날짜): `time`은 `null`, `timeText`에는 원문을 남기고 `time-unreadable`로 알립니다. 앞 날짜를 이어 쓰지 않습니다. 요일이 틀린 날짜는 그대로 읽습니다.
- **말한 사람이 없는 자료**: `speaker`와 `role`을 `null`로 둡니다. 카카오톡의 "들어왔습니다" 같은 안내 줄은 `speaker`가 `null`, `role`이 `system`입니다. 카카오톡은 누가 본인인지 파일에 없으므로 `role`은 `null`입니다.
- **빠뜨린 것은 `warnings`에 개수로 남깁니다**: `branch-omitted`(고쳐 쓰거나 다시 만들기 전의 가지), `hidden-omitted`(생각 과정, 도구, 숨은 메시지), `junk-skipped`(대화가 아닌 값), `attachment-no-text`, `time-unreadable`, `line-unreadable`, `page-unreadable`.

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
- 말한 사람은 회의록의 `○의장 이름`처럼 표시가 분명할 때만 적습니다. "이름: 내용" 모양은 다른 뜻일 수 있어 그대로 둡니다.
- 외부 패키지 없이 PDF를 읽으므로 글자 정보가 들어 있는 PDF만 대상입니다. 스캔한 그림 PDF, 암호 PDF, 글자표가 없는 PDF는 `page-unreadable`로 알립니다. 깨진 글자를 내보내지 않습니다.

## 공통 양식 칸 (`bundles.schema.json`)

PRD 4-3의 표를 코드로 옮긴 것입니다. 묶음 ID = `id`, 대·중·소분류 = `level1`·`level2`·`level3`, 요약 = `summary`, 날짜 = `date{start, end}`, 원문 위치 = `sources`, 확인 필요 = `needsCheck`, 태그 = `tags{group, name}`. 선행 묶음, 관계 종류, 연결 근거는 `links{from, relation, reason}`으로 묶었습니다. 선행 묶음이 여럿이면 관계와 근거가 각각 다르기 때문입니다.

`samples/lab-note/`의 노트에는 요일 오류 하나와 숫자 불일치 하나를 일부러 넣었습니다. `expected-bundles.json`은 묶음 규칙을 적용해 본 정답 초안이며, 통합 단계에서 확인을 받아 확정합니다.
