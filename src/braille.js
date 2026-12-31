// 닷 체스 — 점자 줄(20칸) 문구. 바이트의 비트 n-1 = 점 n (dot-games-host 의 틱택토 BR 과 같은 적는 법).
// tag·myTurn·theirTurn·notYou·win·lose·draw·wait 는 틱택토의 것을 그대로 가져왔고,
// 칸 이름(coord)과 승급 글자(letter)만 이 게임에서 새로 적었다 → 점자 표기 검수 필요.
export const br = (...cells) => cells.map((c) => (c === ' ' ? 0 : [...c].reduce((b, d) => b | (1 << (d - 1)), 0)));

const AZ = { a:'1', b:'12', c:'14', d:'145', e:'15', f:'124', g:'1245', h:'125', i:'24', j:'245', k:'13', l:'123', m:'134', n:'1345', o:'135', p:'1234', q:'12345', r:'1235', s:'234', t:'2345', u:'136', v:'1236', w:'2456', x:'1346', y:'13456', z:'1356' };
const DIGIT = { 1:'1',2:'12',3:'14',4:'145',5:'15',6:'124',7:'1245',8:'125',9:'24',0:'245' };

// 20칸 점자 줄에 쓸 짧은 비축약 영문과 숫자. 한글 전문 변환기를 대신하지 않음.
export function latin(text) {
  const out = []; let numeric = false;
  for (const ch of String(text).toLowerCase()) {
    if (DIGIT[ch]) { if (!numeric) out.push(...br('3456')); out.push(...br(DIGIT[ch])); numeric = true; }
    else { numeric = false; out.push(...br(AZ[ch] || ' ')); }
  }
  return out;
}

export const BR = {
  tag: { 1: br('3456', '1', '356', '6', '1234', '256'), 2: br('3456', '12', '356', '6', '1234', '256') }, // 1P / 2P
  myTurn: br('14', '1235', ' ', '56', '126', '5', '34'),                         // 내 차례
  theirTurn: br('123', '2356', '24', '1235', ' ', '56', '126', '5', '34'),       // 상대 차례
  notYou: br('46', '135', '4', '246', '26', '1356', ' ', '123', '2356', '24', '1235', ' ', '56', '126', '5', '34'), // 지금은 상대 차례
  win: br('135', '4', '135', '26'),                                              // 이김
  lose: br('46', '135', '26'),                                                   // 짐
  draw: br('45', '135', '4', '135', '26'),                                       // 비김
  wait: br('4', '135', '24', '5', '135', '14', '1356', ' ', '46', '134', '2356'), // 기다리는 중
};

// 칸 이름 e4 → 로마자표 + e + 수표 + 4 (검수 필요)
export const coord = (name) => br('356', AZ[name[0]], '3456', DIGIT[name[1]]);
// 승급할 말 글자(q r b n) → 로마자표 + 글자 (검수 필요)
export const letter = (ch) => br('356', AZ[ch]);

export const toHex = (cells) => {
  const a = cells.slice(0, 20);
  while (a.length < 20) a.push(0);
  return a.map((b) => (b < 16 ? '0' : '') + b.toString(16)).join('');
};

// 실전 상태줄: [자리] [차례] [좌표] [말/색] [행동] [보기]. 로마자/수표 포함
// 최대 20셀. 필드 전체를 보존하고 자르지 않는다. 한국어 전문 번역은 별도 검수.
export function gameCells({seat=0,turn, square, piece, action, view}){
  const parts=[];
  if(seat)parts.push(latin(String(seat)));
  parts.push(latin(turn),coord(square),latin(piece),latin(action),latin(view==='overview'?'a':'z'));
  const cells=parts.flatMap((part,i)=>i?[0,...part]:part);
  if(cells.length>20)throw new Error('20셀 대국 상태줄 초과: '+cells.length);
  return cells;
}
