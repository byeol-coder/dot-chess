// 닷 체스 — 규칙 엔진 (의존성 없음)
// 칸 번호: 0 = a8, 7 = h8, 56 = a1, 63 = h1  (row = i>>3 은 위에서부터, file = i&7)

export const FILES = 'abcdefgh';
export const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
export const sqIndex = (n) => FILES.indexOf(n[0]) + (8 - Number(n[1])) * 8;
export const isWhite = (p) => p === p.toUpperCase();
export const sideOf = (p) => (isWhite(p) ? 'w' : 'b');
export const other = (s) => (s === 'w' ? 'b' : 'w');

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// variant: 'standard' | 'pawnwar'(폰만 두고 먼저 끝줄에 닿으면 승리)
//        | 'collect'(흰 쪽만 계속 두며 판 위의 별=검은 말을 모두 모으면 성공)
export function parseFen(fen = START_FEN, variant = 'standard') {
  if(typeof fen!=='string')throw new Error('잘못된 FEN');
  const [rows, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  if(!rows||rows.split('/').length!==8||!rows.split('/').every(row=>/^[prnbqkPRNBQK1-8]+$/.test(row)&&[...row].reduce((n,c)=>n+(/[1-8]/.test(c)?Number(c):1),0)===8)||
     (turn&&!['w','b'].includes(turn))||(castling&&!/^(?:-|K?Q?k?q?)$/.test(castling))||(ep&&!/^(?:-|[a-h][36])$/.test(ep))||
     (half!==undefined&&(!/^\d+$/.test(half)||!Number.isSafeInteger(Number(half))))||(full!==undefined&&(!/^\d+$/.test(full)||Number(full)<1||!Number.isSafeInteger(Number(full))))||
     !['standard','collect','pawnwar'].includes(variant))throw new Error('잘못된 FEN: '+fen);
  const board = [];
  for (const ch of rows) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') for (let k = 0; k < Number(ch); k++) board.push(null);
    else board.push(ch);
  }
  if (board.length !== 64) throw new Error('잘못된 FEN: ' + fen);
  return {
    board, turn: turn || 'w',
    castling: castling && castling !== '-' ? castling : '',
    ep: ep && ep !== '-' ? sqIndex(ep) : -1,
    half: Number(half || 0), full: Number(full || 1), variant,
  };
}

export function toFen(s) {
  let rows = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.board[r * 8 + f];
      if (!p) empty++;
      else { if (empty) { rows += empty; empty = 0; } rows += p; }
    }
    if (empty) rows += empty;
    if (r < 7) rows += '/';
  }
  return `${rows} ${s.turn} ${s.castling || '-'} ${s.ep >= 0 ? sqName(s.ep) : '-'} ${s.half} ${s.full}`;
}

// 같은 국면인지 비교할 때 쓰는 열쇠 (수 번호 제외)
export function positionKey(s){
  const parts=toFen(s).split(' ').slice(0,4);
  // 앙파상 권리가 실제 합법 수로 존재할 때만 국면 차이를 만든다.
  if(s.ep>=0&&!legalMoves(s).some(m=>m.flag==='ep'))parts[3]='-';
  return parts.join(' ');
}

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const inside = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

// sq 칸을 by 쪽이 공격하고 있는가
export function attacked(board, sq, by) {
  const r = sq >> 3, f = sq & 7;
  const P = by === 'w' ? 'P' : 'p', N = by === 'w' ? 'N' : 'n', K = by === 'w' ? 'K' : 'k';
  const B = by === 'w' ? 'B' : 'b', R = by === 'w' ? 'R' : 'r', Q = by === 'w' ? 'Q' : 'q';
  const pr = by === 'w' ? r + 1 : r - 1; // 공격하는 폰이 있을 줄
  for (const df of [-1, 1]) if (inside(pr, f + df) && board[pr * 8 + f + df] === P) return true;
  for (const [dr, df] of KNIGHT) if (inside(r + dr, f + df) && board[(r + dr) * 8 + f + df] === N) return true;
  for (const [dr, df] of KING) if (inside(r + dr, f + df) && board[(r + dr) * 8 + f + df] === K) return true;
  for (const [dirs, slider] of [[DIAG, B], [ORTH, R]]) {
    for (const [dr, df] of dirs) {
      let rr = r + dr, ff = f + df;
      while (inside(rr, ff)) {
        const p = board[rr * 8 + ff];
        if (p) { if (p === slider || p === Q) return true; break; }
        rr += dr; ff += df;
      }
    }
  }
  return false;
}

const kingSquare = (board, side) => board.indexOf(side === 'w' ? 'K' : 'k');

export function inCheck(s, side = s.turn) {
  const k = kingSquare(s.board, side);
  return k >= 0 && attacked(s.board, k, other(side));
}

function pseudoMoves(s) {
  const { board, turn } = s;
  const moves = [];
  const add = (from, to, extra) => moves.push({ from, to, piece: board[from], capture: board[to] || null, ...extra });
  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || sideOf(p) !== turn) continue;
    const r = from >> 3, f = from & 7, t = p.toLowerCase();
    if (t === 'p') {
      const dir = turn === 'w' ? -1 : 1, startRow = turn === 'w' ? 6 : 1, lastRow = turn === 'w' ? 0 : 7;
      const push = (to, extra = {}) => {
        if ((to >> 3) === lastRow && s.variant === 'standard') {
          for (const promo of ['q', 'r', 'b', 'n']) add(from, to, { ...extra, promo });
        } else add(from, to, extra);
      };
      if (inside(r + dir, f) && !board[(r + dir) * 8 + f]) {
        push((r + dir) * 8 + f);
        if (r === startRow && !board[(r + 2 * dir) * 8 + f]) add(from, (r + 2 * dir) * 8 + f, { flag: 'double' });
      }
      for (const df of [-1, 1]) {
        if (!inside(r + dir, f + df)) continue;
        const to = (r + dir) * 8 + f + df;
        if (board[to] && sideOf(board[to]) !== turn) push(to);
        else if (to === s.ep && !board[to] && board[r*8+(f+df)]===(turn==='w'?'p':'P')) moves.push({ from, to, piece: p, capture: turn === 'w' ? 'p' : 'P', flag: 'ep' });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, df] of t === 'n' ? KNIGHT : KING) {
        if (!inside(r + dr, f + df)) continue;
        const to = (r + dr) * 8 + f + df;
        if (!board[to] || sideOf(board[to]) !== turn) add(from, to);
      }
    } else {
      const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (inside(rr, ff)) {
          const to = rr * 8 + ff;
          if (!board[to]) add(from, to);
          else { if (sideOf(board[to]) !== turn) add(from, to); break; }
          rr += dr; ff += df;
        }
      }
    }
  }
  // 캐슬링
  const home = turn === 'w' ? 60 : 4, opp = other(turn);
  const kSide = turn === 'w' ? 'K' : 'k', qSide = turn === 'w' ? 'Q' : 'q', rook = turn === 'w' ? 'R' : 'r';
  if (board[home] === (turn === 'w' ? 'K' : 'k') && !attacked(board, home, opp)) {
    if (s.castling.includes(kSide) && board[home + 3] === rook && !board[home + 1] && !board[home + 2]
      && !attacked(board, home + 1, opp) && !attacked(board, home + 2, opp)) {
      moves.push({ from: home, to: home + 2, piece: board[home], capture: null, flag: 'castleK' });
    }
    if (s.castling.includes(qSide) && board[home - 4] === rook && !board[home - 1] && !board[home - 2] && !board[home - 3]
      && !attacked(board, home - 1, opp) && !attacked(board, home - 2, opp)) {
      moves.push({ from: home, to: home - 2, piece: board[home], capture: null, flag: 'castleQ' });
    }
  }
  return moves;
}

const RIGHT_BY_SQUARE = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };

export function makeMove(s, m) {
  const board = s.board.slice();
  const turn = s.turn;
  board[m.to] = m.promo ? (turn === 'w' ? m.promo.toUpperCase() : m.promo) : m.piece;
  board[m.from] = null;
  if (m.flag === 'ep') board[(m.from >> 3) * 8 + (m.to & 7)] = null;
  if (m.flag === 'castleK') { board[m.to - 1] = board[m.to + 1]; board[m.to + 1] = null; }
  if (m.flag === 'castleQ') { board[m.to + 1] = board[m.to - 2]; board[m.to - 2] = null; }
  let castling = s.castling;
  for (const sq of [m.from, m.to]) {
    const lost = RIGHT_BY_SQUARE[sq];
    if (lost) for (const c of lost) castling = castling.replace(c, '');
  }
  const isPawn = m.piece.toLowerCase() === 'p';
  return {
    board, turn: s.variant === 'collect' ? turn : other(turn), castling,
    ep: m.flag === 'double' ? (m.from + m.to) / 2 : -1,
    half: isPawn || m.capture ? 0 : s.half + 1,
    full: s.full + (turn === 'b' ? 1 : 0),
    variant: s.variant,
  };
}

export function legalMoves(s) {
  const side = s.turn;
  if (pawnwarWinner(s) || collectDone(s)) return [];
  return pseudoMoves(s).filter((m) => !inCheck(makeMove(s, m), side));
}

function pawnwarWinner(s) {
  if (s.variant !== 'pawnwar') return null;
  for (let f = 0; f < 8; f++) {
    if (s.board[f] === 'P') return 'w';
    if (s.board[56 + f] === 'p') return 'b';
  }
  return null;
}

const collectDone = (s) => s.variant === 'collect' && !s.board.some((p) => p && sideOf(p) === 'b');

function insufficientMaterial(board) {
  const rest = board.filter((p) => p && p.toLowerCase() !== 'k');
  if (rest.length === 0) return true;
  if (rest.length === 1 && 'bn'.includes(rest[0].toLowerCase())) return true;
  // 킹과 같은 색 칸의 비숍만 남으면 어떤 합법 수열로도 메이트 불가.
  const bishops = board.flatMap((p,i)=>p?.toLowerCase()==='b' ? [((i>>3)+(i&7))%2] : []);
  return rest.length===bishops.length && bishops.every(c=>c===bishops[0]);
}

// repetitions: 지금 국면이 몇 번째 나왔는지 (세션이 세어서 넘겨 줌)
export function status(s, repetitions = 1) {
  const check = inCheck(s);
  const goal = pawnwarWinner(s);
  if (goal) return { over: true, reason: 'goal', winner: goal, check: false };
  if (collectDone(s)) return { over: true, reason: 'collected', winner: 'w', check: false };
  const moves = legalMoves(s);
  if (moves.length === 0) {
    if (s.variant !== 'standard') return { over: true, reason: 'blocked', winner: other(s.turn), check: false };
    if (check) return { over: true, reason: 'checkmate', winner: other(s.turn), check: true };
    return { over: true, reason: 'stalemate', winner: null, check: false };
  }
  if (s.variant === 'standard') {
    if (insufficientMaterial(s.board)) return { over: true, reason: 'material', winner: null, check };
    if (s.half >= 100) return { over: true, reason: 'fifty', winner: null, check };
    if (repetitions >= 3) return { over: true, reason: 'repetition', winner: null, check };
  }
  return { over: false, reason: null, winner: null, check };
}

export function perft(s, depth) {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of legalMoves(s)) n += perft(makeMove(s, m), depth - 1);
  return n;
}
