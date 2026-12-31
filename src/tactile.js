// 닷 체스 — 닷패드(60×40 핀): 8×8 점자 전체판 + 4×4 모양 확대판.
//
//   한 칸 = 가로 7핀 × 세로 5핀, 판은 x 2~57.   칸 안:  [0 빈칸][1 상대 표시][2 빈칸][3·4 점자 글자][5 빈칸][6 커서 줄]
//   말 글자(영어 점자): 폰 p · 룩 r · 나이트 n · 비숍 b · 퀸 q · 킹 k   (세로 1~3번째 핀 줄, 위아래 한 줄씩 비움 = 점자 줄 간격)
//   내 말   = 글자만            상대 말 = 글자 앞에 6점(⠠)            별 = 여섯 점 모두(⠿)
//   전체판 커서 = 네 끝점, 선택 원점 = 왼쪽 가운데 두 점, 갈 곳 = 점 하나
//   x 0     = 줄(랭크)마다 눈금 점 하나     x 59 = 내 차례일 때 올라오는 긴 세로줄
// 각자 자기 말이 아래쪽에 오도록 돌려서 낸다. 점자 표기와 손끝 구별은 실제 기기 검수가 필요하다.
import { sideOf, sqName } from './chess.js';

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

export function renderFrame({ board, side, focus = -1, targets = [], selected = -1, myTurn = false, collect = false }) {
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
    // 말 점자(x+3~4, y+1~3)와 겹치지 않는 표시. 상대 6점(x+1,y+3)도 유지.
    if (p && targetSet.has(sq)) set(x, y + 2);
    if (sq === selected) { set(x+1, y + 1); set(x+1, y + 3); }
    if (sq === focus) {
      for (const [dx, dy] of [[0,0],[6,0],[0,4],[6,4]]) set(x + dx, y + dy);
    }
  }
  for (let row = 0; row < 8; row++) set(0, row * CELL_H + 2);
  if (myTurn) for (let y = 0; y < PAD_H; y++) set(59, y);
  return frame;
}

// 확대판: 칸당 14×10, 말 6×6, 네 ㄱ자 모서리와 말 사이 최소 두 핀 열.
// 같은 촉각 부호를 말 배우기에도 사용. 색은 실루엣과 별도인 오른쪽 두 점.
export const PIECE_SHAPES = {
  p: ['..##..','.####.','..##..','..##..','.####.','######'],
  r: ['##..##','######','.####.','.####.','.####.','######'],
  n: ['..###.','.####.','#####.','##.##.','...##.','.#####'],
  b: ['...#..','..##..','.##.#.','.####.','..##..','######'],
  q: ['#.#..#','#.#..#','######','..##..','.####.','######'],
  k: ['..##..','######','..##..','######','.####.','######'],
  star: ['..##..','#.##.#','.####.','.####.','#.##.#','..##..'],
};
export function zoomRegion(side, focus, size=4) {
  const {col,row}=viewPos(side,focus<0?0:focus);
  return {col:Math.floor(col/size)*size,row:Math.floor(row/size)*size};
}
export function zoomRegionLabel(side, focus, view='zoom') {
  if(view==='ultra'){const {col,row}=zoomRegion(side,focus,2);return sqName(fromViewPos(side,col,row))+'~'+sqName(fromViewPos(side,col+1,row+1))+' 구역';}
  const {col,row}=zoomRegion(side,focus);
  return (row===0?'위':'아래')+'쪽 '+(col===0?'왼쪽':'오른쪽')+' 구역';
}
export function renderZoomFrame({board,side,focus=-1,targets=[],selected=-1,myTurn=false,collect=false}) {
  const frame=new Uint8Array(PAD_W*PAD_H);
  const set=(x,y)=>{frame[y*PAD_W+x]=1;};
  const region=zoomRegion(side,focus), targetSet=new Set(targets);
  for(let vr=0;vr<4;vr++)for(let vc=0;vc<4;vc++){
    const sq=fromViewPos(side,region.col+vc,region.row+vr);
    const x=2+vc*14,y=vr*10,p=board[sq],opponent=p&&sideOf(p)!==side;
    if(p){
      const rows=PIECE_SHAPES[collect&&opponent?'star':p.toLowerCase()];
      rows.forEach((line,dy)=>[...line].forEach((v,dx)=>{if(v==='#')set(x+4+dx,y+2+dy);}));
      if(opponent&&!collect){set(x+12,y+4);set(x+12,y+5);}
      if(targetSet.has(sq))set(x+1,y+5);
    }else if(targetSet.has(sq)){
      for(const dx of [6,7])for(const dy of [4,5])set(x+dx,y+dy);
    }
    if(sq===selected){set(x+1,y+3);set(x+1,y+6);}
    if(sq===focus){
      for(const [dx,dy,sx,sy] of [[0,0,1,1],[13,0,-1,1],[0,9,1,-1],[13,9,-1,-1]]){
        set(x+dx,y+dy);set(x+dx+sx,y+dy);set(x+dx,y+dy+sy);
      }
    }
  }
  for(let r=0;r<4;r++)set(0,r*10+4);
  if(myTurn)for(let y=0;y<PAD_H;y++)set(59,y);
  return frame;
}
export const nextView = view => view==='zoom'?'overview':view==='overview'?'ultra':'zoom';
export const viewLabel = view => view==='overview'?'8×8 전체판':view==='ultra'?'2×2 초확대판':'4×4 확대판';
export const viewCode = view => view==='overview'?'a':view==='ultra'?'u':'z';
export function renderUltraFrame({board,side,focus=-1,targets=[],selected=-1,myTurn=false,collect=false}) {
  const frame=new Uint8Array(PAD_W*PAD_H), set=(x,y)=>{frame[y*PAD_W+x]=1;};
  const region=zoomRegion(side,focus,2), targetSet=new Set(targets);
  for(let vr=0;vr<2;vr++)for(let vc=0;vc<2;vc++){
    const sq=fromViewPos(side,region.col+vc,region.row+vr),x=2+vc*28,y=vr*20,p=board[sq],opponent=p&&sideOf(p)!==side;
    if(p){
      PIECE_SHAPES[collect&&opponent?'star':p.toLowerCase()].forEach((line,dy)=>[...line].forEach((v,dx)=>{
        if(v==='#')for(let a=0;a<2;a++)for(let b=0;b<2;b++)set(x+8+dx*2+a,y+4+dy*2+b);
      }));
      if(opponent&&!collect){set(x+24,y+8);set(x+24,y+11);}
      if(targetSet.has(sq))set(x+3,y+10);
    }else if(targetSet.has(sq)){
      for(let a=12;a<16;a++)for(let b=8;b<12;b++)set(x+a,y+b);
    }
    if(sq===selected){set(x+3,y+7);set(x+3,y+13);}
    if(sq===focus)for(const [dx,dy,sx,sy] of [[0,0,1,1],[27,0,-1,1],[0,19,1,-1],[27,19,-1,-1]])
      for(let d=0;d<4;d++){set(x+dx+d*sx,y+dy);set(x+dx,y+dy+d*sy);}
  }
  set(0,9);set(0,29);
  if(myTurn)for(let y=0;y<PAD_H;y++)set(59,y);
  return frame;
}
export function renderBoardView(opts){
  return opts.view==='overview'?renderFrame(opts):opts.view==='ultra'?renderUltraFrame(opts):renderZoomFrame(opts);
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

// 한 화면에 말 하나를 크게, 외곽선으로 만져 본다. 대국 점자와 별개.
export function renderGlyphFrame(rows) {
  const frame = new Uint8Array(PAD_W * PAD_H);
  const scale = 4, x0 = Math.floor((PAD_W - rows[0].length * scale) / 2), y0 = Math.floor((PAD_H - rows.length * scale) / 2);
  const solid = (x,y) => rows[y]?.[x] === '#';
  for (let y=0; y<rows.length*scale; y++) for (let x=0; x<rows[0].length*scale; x++) {
    const filled = (a,b) => a>=0 && b>=0 && solid(Math.floor(a/scale),Math.floor(b/scale));
    if (filled(x,y) && (!filled(x-1,y)||!filled(x+1,y)||!filled(x,y-1)||!filled(x,y+1))) frame[(y+y0)*PAD_W+x+x0]=1;
  }
  return frame;
}

// 7×7 이동 지도. 중앙의 실전 확대 모양과 이동 표시를 분리한다.
export function renderLessonPattern(piece) {
  const frame = new Uint8Array(PAD_W*PAD_H);
  const set = (x,y) => { if(x>=0&&x<PAD_W&&y>=0&&y<PAD_H) frame[y*PAD_W+x]=1; };
  const cx=30, cy=20;
  const shape=PIECE_SHAPES[piece] || [];
  shape.forEach((line,dy)=>[...line].forEach((v,dx)=>{if(v==='#')set(cx-3+dx,cy-3+dy);}));
  for(let dy=-3;dy<=3;dy++) for(let dx=-3;dx<=3;dx++) {
    if(!dx&&!dy) continue;
    const ax=Math.abs(dx),ay=Math.abs(dy);
    const target = piece==='p' ? dx===0&&(dy===-1||dy===-2) : piece==='r' ? !dx||!dy : piece==='b' ? ax===ay : piece==='n' ? ax*ay===2 : piece==='q' ? !dx||!dy||ax===ay : Math.max(ax,ay)===1;
    const attack=piece==='p'&&ax===1&&dy===-1;
    const x=cx-1+dx*7,y=cy-1+dy*5;
    if(target) { set(x,y);set(x+1,y);set(x,y+1);set(x+1,y+1); }
    if(attack) { set(x,y);set(x,y+1); }
  }
  // 네 모서리와 줄 위치를 안내하는 테두리 (중앙과 겹치지 않음)
  for(let d=0;d<3;d++) for(const [x,y,sx,sy] of [[6,2,1,1],[54,2,-1,1],[6,37,1,-1],[54,37,-1,-1]]) {set(x+d*sx,y);set(x,y+d*sy);}
  return frame;
}
