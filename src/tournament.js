// 닷 체스 — 대회(리그전). 모든 선수가 서로 한 번씩 둔다. 이기면 1점, 비기면 0.5점.
// 흰 말을 잡은 선수가 1P 닷패드에 앉는다. 순위는 이 대회 안에서만 쓰고 따로 쌓아 두지 않는다.
export function createTournament(names, moveLimit = 30) {
  const list = names.slice();
  if (list.length % 2) list.push(null);             // 홀수면 한 명씩 쉰다
  const n = list.length, games = [], whites = new Map(names.map((x) => [x, 0]));
  for (let round = 0; round < n - 1; round++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a === null || b === null) continue;
      const flip = whites.get(a) > whites.get(b) || (whites.get(a) === whites.get(b) && (round + i) % 2 === 1); // 흰 말을 덜 잡아 본 선수가 흰 말
      const white = flip ? b : a, black = flip ? a : b;
      whites.set(white, whites.get(white) + 1);
      games.push({ round: round + 1, white, black, result: null, note: '' });
    }
    list.splice(1, 0, list.pop());                  // 첫 선수는 두고 나머지를 한 칸씩 돌린다
  }
  return { names: names.slice(), moveLimit, games };
}

export const nextGame = (t) => t.games.findIndex((g) => g.result === null);

// result: 'w' 흰 승 · 'b' 검은 승 · 'd' 비김
export function record(t, index, result, note = '') { t.games[index].result = result; t.games[index].note = note; }

export function standings(t) {
  const rows = new Map(t.names.map((name) => [name, { name, played: 0, win: 0, draw: 0, loss: 0, points: 0 }]));
  for (const g of t.games) {
    if (!g.result) continue;
    const w = rows.get(g.white), b = rows.get(g.black);
    w.played++; b.played++;
    if (g.result === 'd') { w.draw++; b.draw++; w.points += 0.5; b.points += 0.5; }
    else { const win = g.result === 'w' ? w : b, lose = g.result === 'w' ? b : w; win.win++; win.points += 1; lose.loss++; }
  }
  const sorted = [...rows.values()].sort((a, b) => b.points - a.points || b.win - a.win || t.names.indexOf(a.name) - t.names.indexOf(b.name));
  sorted.forEach((r, i) => { r.rank = i > 0 && sorted[i - 1].points === r.points && sorted[i - 1].win === r.win ? sorted[i - 1].rank : i + 1; });
  return sorted;
}
