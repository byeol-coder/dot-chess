// 닷 체스 — 협력 모드에서 상대 역할을 하는 간단한 컴퓨터 (재료 점수 + 얕은 탐색)
import { legalMoves, makeMove, status, sideOf } from './chess.js';

const VALUE = { p: 100, n: 300, b: 310, r: 500, q: 900, k: 0 };
const WIN = 100000;

function evaluate(s) {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.board[i];
    if (!p) continue;
    const t = p.toLowerCase();
    let v = VALUE[t];
    if (t === 'p') v += (sideOf(p) === 'w' ? 6 - (i >> 3) : (i >> 3) - 1) * 8; // 전진한 폰에 가산점
    score += sideOf(p) === s.turn ? v : -v;
  }
  return score;
}

function search(s, depth, alpha, beta, ply) {
  const st = status(s);
  if (st.over) return st.winner ? -(WIN - ply) : 0; // 끝난 판에서 차례인 쪽은 진 쪽
  if (depth === 0) return evaluate(s);
  let best = -Infinity;
  for (const m of legalMoves(s)) {
    const v = -search(makeMove(s, m), depth - 1, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

// depth 1 = 쉬움, 2 = 보통, 3 = 어려움
export function chooseMove(s, depth = 2) {
  let best = null, bestScore = -Infinity;
  for (const m of legalMoves(s)) {
    const v = -search(makeMove(s, m), depth - 1, -Infinity, Infinity, 1);
    if (v > bestScore) { bestScore = v; best = m; }
  }
  return best;
}
