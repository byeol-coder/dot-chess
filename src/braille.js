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
  parts.push(latin(turn),coord(square),latin(piece),latin(action),latin(view==='overview'?'a':view==='ultra'?'u':'z'));
  const cells=parts.flatMap((part,i)=>i?[0,...part]:part);
  if(cells.length>20)throw new Error('20셀 대국 상태줄 초과: '+cells.length);
  return cells;
}

// 제한된 게임 용어의 비축약 한글 점자. 전문 번역기/축약 규칙을 대신하지 않는다.
const INITIAL=['4','6 4','14','24','6 24','5','15','45','6 45','6','6 6','','46','6 46','56','124','125','145','245'];
const VOWEL=['126','1235','345','345 1235','234','1345','156','34','136','1236','1236 1235','13456','346','134','1234','1234 1235','134 1235','146','246','2456','135'];
const FINAL=['','1','1','1 3','25','25 13','25 356','35','2','2 1','2 26','2 12','2 3','2 236','2 256','2 356','26','12','12 3','3','34','2356','13','23','235','236','256','356'];
export function korean(text){
  const out=[];
  for(const ch of text){
    const n=ch.codePointAt(0)-0xac00;
    if(ch===' ')out.push(0);
    else if(n>=0&&n<11172){
      const parts=[INITIAL[Math.floor(n/588)],VOWEL[Math.floor(n/28)%21],FINAL[n%28]];
      out.push(...br(...parts.join(' ').split(' ').filter(Boolean)));
    }else if(DIGIT[ch])out.push(...latin(ch));
    else throw new Error('지원하지 않는 한글 용어');
  }
  return out;
}
export const PIECE_KO={wp:'흰 폰',wr:'흰 룩',wn:'흰 나이트',wb:'흰 비숍',wq:'흰 퀸',wk:'흰 킹',bp:'검 폰',br:'검 룩',bn:'검 나이트',bb:'검 비숍',bq:'검 퀸',bk:'검 킹',st:'별',em:'빈칸'};
export const ACTION_KO={wait:'대기',prom:'승급',hold:'선택',take:'잡기',go:'이동',no:'불가',ck:'체크',pick:'가능',look:'탐색'};
export function beginnerGameCells({seat=0,turn,square,piece,action,view},page=0){
  if(page===2){
    const label=view==='overview'?'전체판':view==='ultra'?'초확대판':'확대판';
    return {cells:[...(seat?latin(String(seat)).concat(0):[]),...korean(label)],code:(seat?seat+' ':'')+label};
  }
  if(page===1){
    const label=(turn==='my'?'내 차례':'상대 차례')+' '+ACTION_KO[action];
    return {cells:[...korean(label)],code:label};
  }
  const name=PIECE_KO[piece],verb=ACTION_KO[action];
  const words=name+' '+verb;
  const cells=[...coord(square),0,...korean(words)];
  if(cells.length>20){
    // 긴 이름은 좌표와 말 이름을 보존하고, 행동은 보조 상태 페이지에서 읽는다.
    return {cells:[...coord(square),0,...korean(name)],code:square+' '+name};
  }
  return {cells,code:square+' '+words};
}
// 20셀 메뉴: 한글 고정 용어와 메뉴 번호. 긴 라벨은 안전한 영문 코드로 대체한다.
export function menuCells(number,title,fallback,mode){
  if(mode==='korean'&&/^[가-힣 ]+$/.test(title)){
    const cells=[...latin(String(number)),0,...korean(title)];
    if(cells.length<=20)return {cells,code:number+' '+title};
  }
  const code=number+' '+fallback.toLowerCase(),cells=latin(code);
  return {cells:cells.length<=20?cells:latin(number+' '+fallback.split(' ')[0]),code:cells.length<=20?code:number+' '+fallback.split(' ')[0].toLowerCase()};
}
