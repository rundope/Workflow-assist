# 예시 파일 (Exmap, Experiment Map)

이 폴더의 파일은 모두 **지어낸 데이터**입니다. 실제 실험·업무 데이터가 아닙니다.
Exmap 탭에서 "파일 불러오기…"로 열어 동작을 확인할 때 씁니다.

| 파일 | 형식 | 보여 주는 것 |
|---|---|---|
| `exmap-sample.csv` | 표 (CSV) | 행 하나 = 노드 하나, `분류` 열 → 태그 제안, `선행` 열 → 선행→후속 연결 |
| `exmap-sample.md` | Markdown | 날짜 제목 아래의 소제목 = 노드, `#태그`·`태그:` 줄 → 태그 제안, `아이디어:` → 아이디어 노드 |
| `exmap-sheet.json` | Sheet 내용 JSON | 명령줄 그리기(`tools/exmap-render.mjs`)의 입력 형식 |
| `exmap-widget.jsx` | Claude Doc 위젯 코드 | 노트용 Exmap(`--widget`)의 결과 예시. `exmap-sheet.json`으로 만듦 |
| `exmap-sample.json` | 내부 형식 JSON | 내보내기·다시 불러오기 형식 그대로 |
