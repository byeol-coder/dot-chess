// 닷 체스 — 말 배우기 6가지. 한 가지에 말 하나, 문구는 짧게.
// variant: collect = 별(검은 폰 자리)을 모두 모으면 성공 · pawnwar = 폰이 끝줄에 먼저 닿으면 성공 · standard = 체크메이트
export const LESSONS = [
  { id: 'p', piece: 'p', title: '폰', variant: 'pawnwar', fen: '8/2pppp2/8/8/8/8/2PPPP2/8 w - - 0 1',
    rule: '폰은 앞으로 한 칸, 처음에만 두 칸 가요. 잡을 때는 앞쪽 대각선이에요.', goal: '폰을 끝줄까지 보내요.' },
  { id: 'r', piece: 'r', title: '룩', variant: 'collect', fen: '8/8/8/p3p3/8/8/8/R3p3 w - - 0 1',
    rule: '룩은 앞뒤와 양옆으로 곧게 가요.', goal: '별 3개를 모아요.' },
  { id: 'b', piece: 'b', title: '비숍', variant: 'collect', fen: '8/8/p7/6p1/2p5/4p3/8/2B2B2 w - - 0 1',
    rule: '비숍은 대각선으로만 가요.', goal: '별 4개를 모아요.' },
  { id: 'n', piece: 'n', title: '나이트', variant: 'collect', fen: '8/8/3p4/8/4p3/2p5/8/1N6 w - - 0 1',
    rule: '나이트는 두 칸 가고 옆으로 한 칸, 니은 모양으로 뛰어요. 다른 말을 넘을 수 있어요.', goal: '별 3개를 모아요.' },
  { id: 'q', piece: 'q', title: '퀸', variant: 'collect', fen: '8/5p2/8/3p3p/8/8/p7/3Q4 w - - 0 1',
    rule: '퀸은 곧게도 대각선으로도 가요.', goal: '별 4개를 모아요.' },
  { id: 'k', piece: 'k', title: '킹', variant: 'standard', fen: '4k3/8/8/8/8/8/8/R2QK3 w - - 0 1',
    rule: '킹은 어느 쪽으로든 한 칸 가요. 킹이 공격받으면 체크, 피할 곳이 없으면 체크메이트예요.', goal: '퀸과 룩으로 상대 킹을 체크메이트해요.' },
];
export const lessonById = (id) => LESSONS.find((l) => l.id === id);
