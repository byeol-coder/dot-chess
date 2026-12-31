# 닷 체스 · DOT CHESS

닷패드(DotPad)로 하는 촉각 체스입니다. 시각장애 학생이 혼자서, 또는 닷패드 2대로 친구와 둘 수 있고, 여럿이 리그전 대회를 열 수 있습니다.

- 실행 파일은 **`index.html` 하나**입니다. https 주소에 올려서 엽니다(닷패드 블루투스는 https에서만 됩니다).
- 조작, 닷패드 화면, 대회 규칙, 확인한 것과 아직 확인하지 못한 것은 [`README-닷체스.txt`](./README-닷체스.txt)에 있습니다.
- 고칠 때는 `src/`와 `game.css`를 고치고 `node build.mjs`로 `index.html`을 다시 만듭니다. 테스트는 `node test/run.mjs`.

## 키

| | 넘기기 | 정하기 | 뒤로 | 지금 어떤지 | 판 전체 |
|---|---|---|---|---|---|
| 닷패드 | 패닝 좌우 | F1 | F2 | F3 | F4 |
| 키보드 | 방향키 | Enter / F1 | F2 / Esc | F3 | F4 |

## 글꼴

Cinzel, Noto Serif KR, Pretendard (모두 SIL OFL 1.1). 이 게임에 쓰는 글자만 남긴 파일을 `fonts/`에 두었고 라이선스 파일도 같이 있습니다.
