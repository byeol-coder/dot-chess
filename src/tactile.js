// 닷 체스 — 닷패드(60×40 핀) 촉각 화면. 말을 그림이 아니라 «점자 글자»로 낸다 — 점자를 읽는 손끝이면 바로 알 수 있게.
//
//   한 칸 = 가로 7핀 × 세로 5핀, 판은 x 2~57.   칸 안:  [0 빈칸][1 상대 표시][2 빈칸][3·4 점자 글자][5 빈칸][6 커서 줄]
//   말 글자(영어 점자): 폰 p · 룩 r · 나이트 n · 비숍 b · 퀸 q · 킹 k   (세로 1~3번째 핀 줄, 위아래 한 줄씩 비움 = 점자 줄 간격)
//   내 말   = 글자만            상대 말 = 글자 앞에 6점(⠠)            별 = 여섯 점 모두(⠿)
//   커서    = 칸 오른쪽의 세로줄(5핀)      갈 수 있는 빈칸 = 점 하나(2점 자리)
//   x 0     = 줄(랭크)마다 눈금 점 하나     x 59 = 내 차례일 때 올라오는 긴 세로줄
// 각자 자기 말이 아래쪽에 오도록 돌려서 낸다. 점자 표기와 손끝 구별은 실제 기기 검수가 필요하다.
import { sideOf } from './chess.js';

export const PAD_W = 60;
export const PAD_H = 40;
export const CELL_W = 7;
export const CELL_H = 5;
export const BOARD_X = 2;
const DOTS = { p: [1, 2, 3, 4], r: [1, 2, 3, 5], n: [1, 3, 4, 5], b: [1, 2], q: [1, 2, 3, 4, 5], k: [1, 3] };
const STAR = [1, 2, 3, 4, 5, 6];
export const LETTER = { p: 'p', r: 'r', n: 'n', b: 'b', q: 'q', k: 'k' };

export function viewPos(side, sq) {
  const r = sq >> 3, f = sq & 7;
  return side === 'w' ? { col: f, row: r } : { col: 7 - f, row: 7 - r };
}
export function fromViewPos(side, col, row) {
  return side === 'w' ? row * 8 + col : (7 - row) * 8 + (7 - col);
}

export function renderFrame({ board, side, focus = -1, targets = [], myTurn = false, collect = false }) {
  const frame = new Uint8Array(PAD_W * PAD_H);
  const set = (x, y) => { frame[y * PAD_W + x] = 1; };
  const cell = (x, y, dots) => { for (const n of dots) set(x + (n > 3 ? 1 : 0), y + 1 + ((n - 1) % 3)); };
  const targetSet = new Set(targets);
  for (let sq = 0; sq < 64; sq++) {
    const { col, row } = viewPos(side, sq);
    const x = BOARD_X + col * CELL_W, y = row * CELL_H, p = board[sq];
    if (p) {
      if (collect && sideOf(p) === 'b') cell(x + 3, y, STAR);
      else { cell(x + 3, y, DOTS[p.toLowerCase()]); if (sideOf(p) !== side) set(x + 1, y + 3); }
    } else if (targetSet.has(sq)) set(x + 3, y + 2);
    if (sq === focus) for (let dy = 0; dy < CELL_H; dy++) set(x + 6, y + dy);
  }
  for (let row = 0; row < 8; row++) set(0, row * CELL_H + 2);
  if (myTurn) for (let y = 0; y < PAD_H; y++) set(59, y);
  return frame;
}

// DTMS: 2×4 점자 칸 단위, 칸 하나 = 1바이트, 비트 번호 = lx*4 + ly → 300바이트 = hex 600자 (host 의 encodeGrid 와 같다)
export function toDtmsHex(frame) {
  let hex = '';
  for (let cy = 0; cy < PAD_H / 4; cy++) for (let cx = 0; cx < PAD_W / 2; cx++) {
    let byte = 0;
    for (let lx = 0; lx < 2; lx++) for (let ly = 0; ly < 4; ly++) if (frame[(cy * 4 + ly) * PAD_W + cx * 2 + lx]) byte |= 1 << (lx * 4 + ly);
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}
export function fromDtmsHex(hex) {
  const frame = new Uint8Array(PAD_W * PAD_H);
  for (let i = 0; i < hex.length / 2; i++) {
    const byte = parseInt(hex.substr(i * 2, 2), 16), cx = i % (PAD_W / 2), cy = Math.floor(i / (PAD_W / 2));
    for (let lx = 0; lx < 2; lx++) for (let ly = 0; ly < 4; ly++) if (byte & (1 << (lx * 4 + ly))) frame[(cy * 4 + ly) * PAD_W + cx * 2 + lx] = 1;
  }
  return frame;
}
