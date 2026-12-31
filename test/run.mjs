// node test/run.mjs
import assert from 'node:assert/strict';
import { parseFen, perft, legalMoves, status, sqIndex, toFen, START_FEN, positionKey, sqName, makeMove, inCheck } from '../src/chess.js';
import { renderFrame, toDtmsHex, fromDtmsHex, renderLessonPattern, renderGlyphFrame, renderZoomFrame, renderUltraFrame, PIECE_SHAPES, zoomRegion, fromViewPos } from '../src/tactile.js';
import { Session } from '../src/session.js';
import { Tutorial, SpecialTutorial, SPECIAL_LESSONS } from '../src/tutorial.js';
import { LESSONS } from '../src/lessons.js';
import { BR, coord, toHex, latin, gameCells, beginnerGameCells, PIECE_KO, ACTION_KO, korean } from '../src/braille.js';
import { createTournament, nextGame, record, standings } from '../src/tournament.js';
import { padCommand } from '../src/pad.js';
import { encodeGrid, newGrid } from '../dotpad-sdk/dot-tunes-link.js';

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('통과 ·', name); };
const pin = (frame, x, y) => frame[y * 60 + x];

test('규칙: 표준 검증 국면 4종의 경우의 수, 체크메이트·스테일메이트', () => {
  assert.deepEqual([1, 2, 3, 4].map((d) => perft(parseFen(), d)), [20, 400, 8902, 197281]);
  assert.deepEqual([1, 2, 3].map((d) => perft(parseFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), d)), [48, 2039, 97862]);
  assert.deepEqual([1, 2, 3].map((d) => perft(parseFen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), d)), [44, 1486, 62379]);
  assert.deepEqual([1, 2, 3, 4].map((d) => perft(parseFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), d)), [14, 191, 2812, 43238]);
  assert.equal(status(parseFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).reason, 'checkmate');
  assert.equal(status(parseFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).reason, 'stalemate');
});

test('촉각 화면: 말이 점자 글자로 나오고, 상대 말 앞에 6점, 네 끝점 커서, 차례 줄', () => {
  const s = parseFen();
  const f = renderFrame({ board: s.board, side: 'w', focus: sqIndex('a1'), myTurn: true });
  // a1 흰 룩(r = 1·2·3·5점): 칸 왼쪽 위가 (2,35), 글자는 x 5~6, y 36~38
  assert.deepEqual([[5, 36], [5, 37], [5, 38], [6, 36], [6, 37], [6, 38]].map(([x, y]) => pin(f, x, y)), [1, 1, 1, 0, 1, 0]);
  assert.equal(pin(f, 3, 38), 0);                       // 내 말에는 앞 표시가 없다
  // a8 검은 룩: 같은 글자 + 앞에 6점
  assert.deepEqual([[5, 1], [5, 2], [5, 3], [6, 2]].map(([x, y]) => pin(f, x, y)), [1, 1, 1, 1]);
  assert.equal(pin(f, 3, 3), 1);
  assert.deepEqual([35, 36, 37, 38, 39].map((y) => pin(f, 8, y)), [1, 0, 0, 0, 1]);
  assert.equal(pin(f,2,35),1);assert.equal(pin(f,2,39),1); // 네 끝점
  assert.equal(pin(f, 59, 0) + pin(f, 59, 39), 2);     // 내 차례 줄
  assert.equal(pin(f, 0, 2), 1);                        // 줄 눈금
  // 점자 줄 간격: 말이 있는 줄 사이(세로 4·5번째 핀 줄)는 커서 줄 말고는 비어 있다
  for (let x = 0; x < 59; x++) if (x !== 8 && x !== 2) assert.equal(pin(f, x, 34) + pin(f, x, 39), 0, 'x=' + x);
  // 검은 쪽에서 보면 뒤집혀서 자기 말이 아래에 온다
  const fb = renderFrame({ board: s.board, side: 'b', focus: -1 });
  assert.equal(pin(fb, 3, 38), 0); assert.equal(pin(fb, 3, 3), 1);
});

test('촉각 화면: hex 600자이고 host 공용 모듈(encodeGrid)과 똑같이 인코딩됨', () => {
  const frame = renderFrame({ board: parseFen().board, side: 'w', focus: 52, targets: [44, 36], myTurn: true });
  const hex = toDtmsHex(frame);
  assert.equal(hex.length, 600);
  assert.deepEqual(fromDtmsHex(hex), frame);
  const g = newGrid(60, 40);
  frame.forEach((v, i) => { if (v) g[(i / 60) | 0][i % 60] = 1; });
  assert.equal(hex, encodeGrid(g));
});

test('점자 줄: 모든 경우가 20칸 안, hex 40자', () => {
  assert.equal(toHex([...BR.tag[1], 0, ...BR.myTurn, 0, ...coord('e4')]).length, 40);
  const all = [...LESSONS.map((l) => new Session({ kind: 'lesson', lesson: l.id })), new Session({ kind: 'cpu' }), new Session({ kind: 'pvp' })];
  for (const sess of all) for (const seat of sess.seats) for (const opts of [{}, { notice: true }, { tagOnly: true }]) {
    const r = sess.render(seat, opts);
    assert.ok(r.cells.length <= 20, r.line); assert.equal(r.textHex.length, 40); assert.equal(r.hex.length, 600);
  }
});

const moveTo = (sess, id, from, to) => {
  const s = sess.seat(id);
  for(let i=0;i<64&&s.focus!==sqIndex(from);i++) sess.handle(id,'NEXT');
  assert.equal(s.focus,sqIndex(from));
  sess.handle(id, 'MAIN');
  for(let i=0;i<64&&s.focus!==sqIndex(to);i++) sess.handle(id,'NEXT');
  assert.equal(s.focus,sqIndex(to));
  return sess.handle(id, 'MAIN');
};

test('둘이 한 판: 차례 아니면 그 닷패드에만 알림, F2 로 내려놓기, 체크메이트', () => {
  const sess = new Session({ kind: 'pvp', names: ['하늘', '바다'] });
  assert.match(sess.start().say, /하늘 흰 말, 바다 검은 말\. 하늘 차례/);
  const denied = sess.handle('P2', 'MAIN');
  assert.equal(denied.notice, 'P2'); assert.equal(denied.say, ''); assert.equal(denied.seats[1].line, '지금은 상대 차례');
  assert.match(sess.handle('P1', 'MAIN').say, /폰 들었어요/);
  assert.match(sess.handle('P1', 'BACK').say, /내려놓았어요/);
  assert.equal(sess.seat('P1').phase, 'pick');
  moveTo(sess, 'P1', 'f2', 'f3'); moveTo(sess, 'P2', 'e7', 'e5'); moveTo(sess, 'P1', 'g2', 'g4');
  const out = moveTo(sess, 'P2', 'd8', 'h4');
  assert.match(out.say, /바다, 퀸 d8에서 h4\. 체크메이트! 바다 승리/);
  assert.equal(out.sound, 'win');
  assert.deepEqual(out.seats.map((s) => s.line), ['1P 짐', '2P 이김']);
});

test('말 배우기: 6가지 모두 열리고, 룩 배우기는 3수에 성공', () => {
  for (const l of LESSONS) {
    const sess = new Session({ kind: 'lesson', lesson: l.id });
    assert.equal(sess.status().over, false, l.id); assert.ok(legalMoves(sess.state).length > 0, l.id);
    assert.match(sess.start().say, new RegExp(`^${l.title} 배우기`));
  }
  const sess = new Session({ kind: 'lesson', lesson: 'r' });
  assert.match(moveTo(sess, 'P1', 'a1', 'a5').say, /룩 a1에서 a5, 별 잡음\. 내 차례/);
  moveTo(sess, 'P1', 'a5', 'e5');
  const out = moveTo(sess, 'P1', 'e5', 'e1');
  assert.match(out.say, /성공! 3수/); assert.ok(sess.won());
});

test('컴퓨터와: 세 단계 모두 바로 응수하고, 무르기는 응수까지 되돌림', () => {
  for (const level of [1, 2, 3]) {
    const sess = new Session({ kind: 'cpu', level });
    const t = Date.now();
    const out = moveTo(sess, 'P1', 'e2', 'e4');
    assert.match(out.say, /폰 e2에서 e4\. 컴퓨터, .*내 차례/);
    assert.equal(sess.history.length, 2);
    assert.ok(Date.now() - t < 3000, `단계 ${level} 가 너무 느려요`);
    sess.handle('P1', 'UNDO');
    assert.equal(toFen(sess.state), START_FEN);
  }
});

test('대회 경기: 수 제한이 끝나면 남은 말 점수로 가리고, 무르기는 안 됨', () => {
  const sess = new Session({ kind: 'pvp', names: ['하늘', '바다'], moveLimit: 2, allowUndo: false, fen: 'k7/8/8/8/8/8/p7/RK6 w - - 0 1' });
  moveTo(sess, 'P1', 'a1', 'a2');                       // 흰이 폰을 잡음
  assert.match(sess.handle('P1', 'UNDO').say, /무를 수 없어요/);
  moveTo(sess, 'P2', 'a8', 'b8'); moveTo(sess, 'P1', 'a2', 'a3');
  const out = moveTo(sess, 'P2', 'b8', 'c8');
  assert.match(out.say, /수를 다 뒀어요\. 점수 하늘 5, 바다 0\. 하늘 승리/);
  assert.equal(sess.status().winner, 'w');
});

test('대회: 리그전 대진과 순위', () => {
  for (const count of [2, 3, 4, 5, 6, 7, 8]) {
    const names = Array.from({ length: count }, (_, i) => '선수' + (i + 1));
    const t = createTournament(names);
    assert.equal(t.games.length, count * (count - 1) / 2, count + '명');
    const pairs = new Set(t.games.map((g) => [g.white, g.black].sort().join('-')));
    assert.equal(pairs.size, t.games.length);            // 모두가 서로 한 번씩
    const whites = names.map((nm) => t.games.filter((g) => g.white === nm).length);
    assert.ok(Math.max(...whites) - Math.min(...whites) <= 2, '흰 말 횟수가 한쪽으로 쏠림 ' + whites);
  }
  const t = createTournament(['가', '나', '다']);
  assert.equal(nextGame(t), 0);
  t.games.forEach((g, i) => record(t, i, g.white === '가' ? 'w' : g.black === '가' ? 'b' : 'd'));
  assert.equal(nextGame(t), -1);
  assert.deepEqual(standings(t).map((r) => [r.rank, r.name, r.points]), [[1, '가', 2], [2, '나', 0.5], [2, '다', 0.5]]);
});

test('칸 누르기(화면), 승급, 저장·복구, 판 읽기, 닷패드가 빠지면 멈춤', () => {
  const sess = new Session({ kind: 'pvp', fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' });
  sess.point(sqIndex('a7')); sess.point(sqIndex('a8'));
  assert.equal(sess.seat('P1').phase, 'promo');
  const back = Session.restore(sess.snapshot());
  back.handle('P1', 'NEXT'); back.handle('P1', 'MAIN');   // 퀸 다음 = 룩
  assert.equal(back.state.board[sqIndex('a8')], 'R');
  assert.match(back.handle('P2', 'BOARD').say, /흰 말: 룩 a8, 킹 a1\. 검은 말: 킹 h8/);
  back.paused = true;
  assert.equal(back.handle('P2', 'MAIN').seats[1].line, '2P 기다리는 중');
});


test('SDK 기본 6키·모나크 방향 매핑 (길게 누르기 없이 조작)',()=>{
  for(const [key,cmd] of Object.entries({PanningLeft:'LEFT',PanningRight:'RIGHT',KeyFunction1:'SELECT',KeyFunction2:'BACK',KeyFunction3:'UP',KeyFunction4:'DOWN',PanningAll:'STATUS',LPF1:'BOARD',LPF2:'GAME_MENU'}))assert.equal(padCommand(key,null),cmd);
  for(const [dir,cmd] of [[[-1,0],'UP'],[[1,0],'DOWN'],[[0,-1],'LEFT'],[[0,1],'RIGHT']])assert.equal(padCommand(null,dir),cmd);
  assert.equal(padCommand(undefined,null,{}),null);
});
test('공간 탐색: e2 선택 후 커서 유지, e3/e4 이동 및 불법 칸 거부',()=>{
  const sess=new Session({kind:'cpu'}), seat=sess.seat('P1');
  for(let i=0;i<4;i++) sess.handle('P1','RIGHT');
  assert.equal(seat.focus,sqIndex('e2'));sess.handle('P1','SELECT');
  assert.equal(seat.focus,sqIndex('e2'));assert.equal(seat.from,sqIndex('e2'));
  sess.handle('P1','RIGHT');assert.match(sess.handle('P1','SELECT').say,/이동할 수 없는/);assert.equal(sess.history.length,0);
  sess.handle('P1','LEFT');sess.handle('P1','UP');sess.handle('P1','UP');
  assert.equal(seat.focus,sqIndex('e4'));sess.handle('P1','SELECT');
  assert.equal(sess.state.board[sqIndex('e4')],'P');assert.equal(seat.focus,sqIndex('e4'));assert.equal(sess.history.length,2);
});
test('공간 탐색: 상대 시점 상하좌우 반전·판끝·차례 독립',()=>{
  const s=new Session({kind:'pvp'}),w=s.seat('P1'),b=s.seat('P2');
  b.focus=sqIndex('h7'); w.focus=sqIndex('a2');
  s.handle('P1','LEFT');assert.equal(w.focus,sqIndex('a2'));
  s.handle('P2','UP');assert.equal(b.focus,sqIndex('h6'));assert.equal(w.focus,sqIndex('a2'));
  assert.equal(s.handle('P2','SELECT').notice,'P2');assert.equal(s.history.length,0);
  s.handle('P2','RIGHT');assert.equal(b.focus,sqIndex('g6'));
  s.handle('P1','SELECT');s.handle('P1','UP');s.handle('P1','BACK');assert.equal(w.focus,sqIndex('a2'));assert.equal(w.phase,'pick');
});
test('공간 탐색: 승급 종류 F3/F4 선택',()=>{
  const s=new Session({kind:'pvp',fen:'7k/P7/8/8/8/8/8/K7 w - - 0 1'}),seat=s.seat('P1');
  seat.focus=sqIndex('a7');s.handle('P1','SELECT');s.handle('P1','UP');s.handle('P1','SELECT');
  assert.equal(seat.phase,'promo');s.handle('P1','DOWN');s.handle('P1','SELECT');assert.equal(s.state.board[0],'R');
});
test('확대 모양·이동 지도: 6개 패턴 서로 다름, 600자 출력과 왕복 변환',()=>{
  const pieces=['p','r','n','b','q','k'];const hexes=pieces.map(p=>toDtmsHex(renderLessonPattern(p)));
  assert.equal(new Set(hexes).size,6);
  for(const h of hexes){assert.equal(h.length,600);assert.equal(toDtmsHex(fromDtmsHex(h)),h);}
  const g=renderGlyphFrame(['.#.','###','.#.']);assert.equal(g.length,2400);assert.ok(g.some(Boolean));
});
test('커서·선택/공격 핀은 점자 글자 영역과 분리',()=>{
 const board=parseFen().board, q=sqIndex('a2');
 const bare=renderFrame({board,side:'w'}), mark=renderFrame({board,side:'w',focus:q,selected:q,targets:[sqIndex('a7')]});
 for(let y=0;y<40;y++) for(let x=0;x<60;x++){
   if(x>=2&&x<=57&&[3,4].includes((x-2)%7)&&[1,2,3].includes(y%5))assert.equal(pin(bare,x,y),pin(mark,x,y));
 }
 assert.equal(pin(mark,3,31),1);assert.equal(pin(mark,3,33),1);
});
test('점자 메뉴 영문 이름과 숫자·좌표 20칸 이내',()=>{
 assert.deepEqual(latin('pawn'),[15,1,58,29]);assert.equal(toHex(latin('2 knight shape')).length,40);
 const s=new Session({kind:'pvp'});s.handle('P1','SELECT');s.handle('P1','UP');
 for(const seat of s.seats)assert.ok(s.render(seat).cells.length<=20);
});
test('체스 무승부: 같은 색 비숍만 남은 판',()=>{
 assert.equal(status(parseFen('8/8/8/8/8/5k2/6b1/KB6 w - - 0 1')).reason,'material');
});

test('초보자 기본 연습: 닷패드 6키만으로 탐색·선택·취소·재선택·이동·완료',()=>{
 const t=new Tutorial();
 assert.equal(t.stage,'explore');
 for(const key of ['DOWN','DOWN'])t.handle(key);
 assert.equal(t.focus,sqIndex('e2'));assert.equal(t.stage,'select');
 t.handle('SELECT');assert.equal(t.stage,'cancel');assert.equal(t.selected,true);
 t.handle('BACK');assert.equal(t.stage,'selectAgain');assert.equal(t.selected,false);
 t.handle('SELECT');assert.equal(t.stage,'move');
 t.handle('UP');t.handle('SELECT');assert.equal(t.stage,'move'); // e3는 일반 대국에서 가능하지만 이번 튜토리얼 목표는 e4
 t.handle('UP');t.handle('SELECT');assert.equal(t.stage,'done');assert.equal(t.moved,true);
 assert.equal(t.render().hex.length,600);assert.equal(t.render().textHex.length,40);
 assert.equal(t.handle('SELECT'),'lessons');
});

test('확대판: 모든 말의 6×6 부호 다름, 네 ㄱ자 커서 12핀, 말과 두 핀 열 간격',()=>{
 const q=sqIndex('a1'), board=Array(64).fill(null);
 const shapes=new Set(), signatures=[];
 for(const piece of ['p','r','n','b','q','k','star']){
  const collect=piece==='star';board[q]=collect?'p':piece.toUpperCase();
  const bare=renderZoomFrame({board,side:'w',focus:q,collect});
  const empty=renderZoomFrame({board:Array(64).fill(null),side:'w',focus:q});
  const delta=[];for(let i=0;i<2400;i++)if(bare[i]!==empty[i])delta.push(i);
  assert.equal(delta.length,PIECE_SHAPES[piece].join('').split('#').length-1);
  assert.equal(delta.every(i=>i%60>=6&&i%60<=11&&Math.floor(i/60)>=32&&Math.floor(i/60)<=37),true);
  assert.equal(delta.every(i=>empty[i]===0),true);shapes.add(delta.join(','));signatures.push(delta);
  const cursor=[];for(let y=30;y<40;y++)for(let x=2;x<16;x++)if(pin(empty,x,y))cursor.push([x,y]);
  assert.equal(cursor.length,12);
  for(const i of delta)for(const [x,y] of cursor)assert.ok(Math.max(Math.abs(i%60-x),Math.abs(Math.floor(i/60)-y))>=3);
 }
 assert.equal(shapes.size,7);
 for(let i=0;i<signatures.length;i++)for(let j=i+1;j<signatures.length;j++){
  const a=signatures[i],b=signatures[j];assert.ok(a.filter(v=>!b.includes(v)).length+b.filter(v=>!a.includes(v)).length>=5);
 }
});
test('확대판: 64칸·흑백 방향·구역 이동, 전체판 전환은 커서/체스 상태 변경 없음',()=>{
 const s=new Session({kind:'pvp'}),w=s.seat('P1'),b=s.seat('P2');
 for(const side of ['w','b'])for(let sq=0;sq<64;sq++){
  const region=zoomRegion(side,sq),frame=renderZoomFrame({board:s.state.board,side,focus:sq});
  assert.equal(frame.length,2400);assert.ok([0,4].includes(region.col)&&[0,4].includes(region.row));
  const row=side==='w'?(sq>>3):7-(sq>>3),col=side==='w'?(sq&7):7-(sq&7);
  assert.equal(fromViewPos(side,col,row),sq);
  const x=2+(col-region.col)*14,y=(row-region.row)*10;
  for(const [dx,dy] of [[0,0],[13,0],[0,9],[13,9]])assert.equal(pin(frame,x+dx,y+dy),1);
 }
 w.focus=sqIndex('d2');const out=s.handle('P1','RIGHT');
 assert.match(out.say,/오른쪽 구역/);assert.equal(w.focus,sqIndex('e2'));
 const old=s.render(w).hex,fen=toFen(s.state);
 assert.match(s.handle('P1','ZOOM').say,/전체판/);assert.equal(w.view,'overview');assert.equal(b.view,'zoom');
 assert.notEqual(s.render(w).hex,old);assert.equal(w.focus,sqIndex('e2'));assert.equal(toFen(s.state),fen);
 s.handle('P1','ZOOM');assert.equal(w.view,'ultra');assert.notEqual(s.render(w).hex,old);assert.equal(Session.restore(s.snapshot()).seat('P1').view,'ultra');
 s.handle('P1','ZOOM');assert.equal(s.render(w).hex,old);
 assert.equal(Session.restore(s.snapshot()).seat('P1').view,'zoom');
});
test('확대판 선택/상대/이동 표시가 말·커서 부호에 침범하지 않음',()=>{
 const board=Array(64).fill(null),q=sqIndex('e2'),op=sqIndex('f2'),t=sqIndex('e3');
 board[q]='P';board[op]='n';
 const f=renderZoomFrame({board,side:'w',focus:q,selected:q,targets:[t,op]});
 assert.equal(pin(f,3,23),1);assert.equal(pin(f,3,26),1);
 assert.equal(pin(f,28,24),1);assert.equal(pin(f,28,25),1);
 assert.equal(pin(f,17,25),1);
 for(const x of [8,9])for(const y of [14,15])assert.equal(pin(f,x,y),1);
});


test('특수 규칙 7개: 6키만으로 실제 합법 수, 잘못된 칸 거부, F2 취소, 완료',()=>{
 function route(t,to){
   const row=t.focus>>3,col=t.focus&7,r=to>>3,c=to&7;
   for(let i=0;i<Math.abs(c-col);i++)t.handle(c>col?'RIGHT':'LEFT');
   for(let i=0;i<Math.abs(r-row);i++)t.handle(r>row?'DOWN':'UP');
 }
 for(const l of SPECIAL_LESSONS){
   const t=new SpecialTutorial(l.id), before=toFen(t.state);
   assert.equal(t.render().hex.length,600);assert.equal(t.render().textHex.length,40);
   t.handle('SELECT');assert.equal(t.stage,'target');
   t.handle('SELECT');assert.equal(toFen(t.state),before);assert.equal(t.stage,'target');
   t.handle('BACK');assert.equal(t.stage,'pick');
   t.handle('SELECT');route(t,sqIndex(l.to));t.handle('SELECT');
   if(l.id==='promo'){
     assert.equal(t.stage,'promo');const q=t.render().hex;t.handle('RIGHT');assert.notEqual(t.render().hex,q);t.handle('SELECT');
     assert.equal(t.state.board[sqIndex('a8')],'R');
   }
   assert.equal(t.stage,'done',l.id);assert.notEqual(toFen(t.state),before);
   assert.equal(t.state.board[sqIndex(l.from)],null);
   assert.equal(t.render().hex.length,600);assert.equal(t.render().textHex.length,40);
   if(l.id==='castleK')assert.equal(t.state.board[sqIndex('f1')],'R');
   if(l.id==='castleQ')assert.equal(t.state.board[sqIndex('d1')],'R');
   if(l.id==='ep'){assert.equal(t.state.board[sqIndex('d5')],null);assert.equal(t.state.board[sqIndex('d6')],'P');}
   if(l.id==='check')assert.equal(t.state.board[sqIndex('f1')],'K');
   if(l.id==='mate')assert.equal(status(t.state).reason,'checkmate');
   if(l.id==='stalemate')assert.equal(status(t.state).reason,'stalemate');
   assert.equal(t.handle('SELECT'),'special-next');assert.equal(t.handle('BACK'),'special');
 }
});
test('승급 실습: 네 가지 선택, 취소 후 재선택, 실전 승급 확대 모양',()=>{
 for(const [i,p] of ['Q','R','B','N'].entries()){
  const t=new SpecialTutorial('promo');t.handle('SELECT');t.handle('UP');t.handle('SELECT');t.handle('BACK');
  assert.equal(t.stage,'target');t.handle('SELECT');assert.equal(t.stage,'promo');
  for(let j=0;j<i;j++)t.handle('DOWN');
  t.handle('SELECT');assert.equal(t.state.board[0],p);assert.equal(t.stage,'done');
 }
 const s=new Session({kind:'pvp',fen:'7k/P7/8/8/8/8/8/K7 w - - 0 1'});s.point(sqIndex('a7'));s.point(sqIndex('a8'));
 const q=s.render(s.seat('P1')).hex;s.handle('P1','RIGHT');assert.notEqual(q,s.render(s.seat('P1')).hex);
 const restored=Session.restore(s.snapshot());assert.equal(restored.seat('P1').phase,'promo');assert.equal(restored.seat('P1').promoIdx,1);
 restored.handle('P1','SELECT');assert.equal(restored.state.board[0],'R');
});
test('저장 복구: 국면·이력·양측 독립 커서·확대 모드·선택 상태 보존',()=>{
 const s=new Session({kind:'pvp'}),a=s.seat('P1'),b=s.seat('P2');
 a.focus=sqIndex('e2');s.handle('P1','SELECT');s.handle('P1','UP');s.handle('P1','UP');s.handle('P1','SELECT');
 b.focus=sqIndex('d7');s.handle('P2','SELECT');s.handle('P2','UP');s.handle('P2','ZOOM');
 const restored=Session.restore(s.snapshot());
 assert.equal(toFen(restored.state),toFen(s.state));assert.deepEqual(restored.seats,s.seats);assert.equal(restored.history.length,1);
 assert.deepEqual(restored.seats.map(x=>restored.render(x).hex),s.seats.map(x=>s.render(x).hex));
 restored.handle('P2','SELECT');assert.equal(restored.state.board[sqIndex('d6')],'p');
 restored.handle('P2','UNDO');assert.equal(toFen(restored.state),toFen(s.state));
});

test('20셀: 모든 좌표·양쪽 자리·말·행동·보기 조합이 잘리지 않음',()=>{
 let count=0;for(const seat of [0,1,2])for(const turn of ['my','op'])for(let i=0;i<64;i++)for(const piece of ['wp','wr','wn','wb','wq','wk','bp','br','bn','bb','bq','bk','st','em'])for(const action of ['pick','look','hold','go','take','no','prom','ck','wait'])for(const view of ['zoom','overview','ultra']){
  const cells=gameCells({seat,turn,square:sqName(i),piece,action,view});assert.ok(cells.length<=20);assert.equal(toHex(cells).length,40);count++;
 }
 assert.equal(count,145152);
});
test('앙파상: 없는 폰·핀에 묶인 폰의 가짜 권리는 반복 국면에서 제외',()=>{
 for(const fen of ['4k3/8/8/4P3/8/8/8/4K3 w - d6 0 1','k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1']){
  const st=parseFen(fen);assert.ok(!legalMoves(st).some(m=>m.flag==='ep'));assert.equal(positionKey(st),positionKey(parseFen(fen.replace('d6','-'))));
 }
 const fen='4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';assert.notEqual(positionKey(parseFen(fen)),positionKey(parseFen(fen.replace('d6','-'))));
 for(const bad of ['8/8/8/8/8/8/8/x7 w - - 0 1','8/8/8/8/8/8/8/8 x - - 0 1','8/8/8/8/8/8/8/8 w - z1 0 1'])assert.throws(()=>parseFen(bad));
});
test('20셀 실전 코드: 선택·이동 가능·이동 불가·앙파상 잡기',()=>{
 const s=new Session({kind:'pvp'}),a=s.seat('P1');a.focus=sqIndex('e2');assert.match(s.render(a).code,/e2 wp pick/);
 s.handle('P1','SELECT');assert.match(s.render(a).code,/e2 wp hold/);
 a.focus=sqIndex('e4');assert.match(s.render(a).code,/e4 em go/);
 a.focus=sqIndex('f4');assert.match(s.render(a).code,/f4 em no/);
 const e=new Session({kind:'pvp',fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'});e.point(sqIndex('e5'));e.seat('P1').focus=sqIndex('d6');assert.match(e.render(e.seat('P1')).code,/d6 em take/);
});
test('초확대판: 양쪽 시점 모든 좌표, 네 모서리와 12×12 말 격리',()=>{
 const board=Array(64).fill(null),patterns=new Set();
 for(const side of ['w','b'])for(let sq=0;sq<64;sq++){
   board.fill(null);board[sq]=side==='w'?'P':'p';
   const {row,col}=zoomRegion(side,sq,2);
   const vr=(side==='w'?sq>>3:7-(sq>>3))-row,vc=(side==='w'?sq&7:7-(sq&7))-col;
   const x=2+vc*28,y=vr*20,f=renderUltraFrame({board,side,focus:sq,selected:sq,myTurn:true});
   assert.equal(f.length,2400);assert.equal(toDtmsHex(f).length,600);
   for(const [dx,dy,sx,sy] of [[0,0,1,1],[27,0,-1,1],[0,19,1,-1],[27,19,-1,-1]])for(let d=0;d<4;d++){assert.equal(pin(f,x+dx+d*sx,y+dy),1);assert.equal(pin(f,x+dx,y+dy+d*sy),1);}
   assert.equal(pin(f,x+3,y+7),1);assert.equal(pin(f,x+3,y+13),1);
   for(let d=4;d<8;d++)for(let e=4;e<16;e++)assert.equal(pin(f,x+d,y+e),0);
   assert.equal(pin(f,x+24,y+8),0);assert.equal(pin(f,59,y),1);
 }
 for(const piece of Object.keys(PIECE_SHAPES).filter(x=>x!=='star')){board.fill(null);board[0]=piece;const f=renderUltraFrame({board,side:'w',focus:0});patterns.add(toDtmsHex(f));assert.equal(pin(f,26,8),1);assert.equal(pin(f,26,11),1);}
 assert.equal(patterns.size,6);
});
test('한글 20셀: 고정 용어 모든 상태 조합, 두 페이지 20셀 이내',()=>{
 let count=0;
 for(const seat of [0,1,2])for(const turn of ['my','op'])for(let i=0;i<64;i++)for(const piece of Object.keys(PIECE_KO))for(const action of Object.keys(ACTION_KO))for(const view of ['zoom','overview','ultra'])for(const page of [0,1,2]){
   const r=beginnerGameCells({seat,turn,square:sqName(i),piece,action,view},page);assert.ok(r.cells.length<=20);assert.equal(toHex(r.cells).length,40);if(!page)assert.ok(r.code.startsWith(sqName(i)));else if(page===1)assert.ok(r.code.includes(ACTION_KO[action]));else assert.match(r.code,/판/);count++;
 }
 assert.equal(count,435456);
 assert.deepEqual(korean('폰'),[...korean('포'),18]);
});
test('좌표 클릭: 빈칸 탐색, 불법 목표 및 범위 밖 입력이 수를 바꾸지 않음',()=>{
 const s=new Session({kind:'pvp'}),seat=s.seat('P1');
 s.point(sqIndex('e4'));assert.equal(seat.focus,sqIndex('e4'));
 s.point(sqIndex('e2'));assert.equal(seat.phase,'target');
 assert.match(s.point(sqIndex('f4')).say,/이동 불가/);assert.equal(seat.focus,sqIndex('f4'));
 s.point(-1);s.point(64);s.point(NaN);assert.equal(seat.focus,sqIndex('f4'));assert.equal(s.history.length,0);
});
test('체크 상태에서도 방어 가능한 말의 점자 선택 정보가 보존됨',()=>{
 const s=new Session({kind:'pvp',fen:'k3r3/8/8/8/8/8/8/4K3 w - - 0 1'}),seat=s.seat('P1');
 seat.focus=sqIndex('e1');assert.equal(s.status().check,true);assert.match(s.render(seat).code,/pick/);assert.match(s.render(seat).line,/선택 가능 · 체크/);
});
test('잘못된 저장 설정·차례·승급·선택을 안전하게 거부',()=>{
 const s=new Session({kind:'cpu'});s.point(sqIndex('e2'));const snap=JSON.parse(s.snapshot());
 for(const patch of [{level:999},{moveLimit:-1},{allowUndo:'yes'},{fen:'8/8/8/8/8/8/8/4K3 w - - 0 1'},{fen:START_FEN.replace(' w ',' b ')},{seats:[{...snap.seats[0],targets:[0]}]},{seats:[{...snap.seats[0],phase:'promo'}]}])
   assert.throws(()=>Session.restore(JSON.stringify({...snap,...patch})));
 assert.equal(Session.restore(s.snapshot()).seat('P1').phase,'target');
});
test('랜덤 합법 대국 24개: 왕 보존, 자기 왕 노출 없음, FEN 왕복',()=>{
 let seed=0x1234abcd,plies=0;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let g=0;g<24;g++){
  let s=parseFen();
  for(let i=0;i<120&&!status(s).over;i++){
    const moves=legalMoves(s),m=moves[Math.floor(rnd()*moves.length)],side=s.turn;
    assert.notEqual(m.capture?.toLowerCase(),'k');s=makeMove(s,m);
    assert.equal(inCheck(s,side),false);assert.equal(s.board.filter(x=>x==='K').length,1);assert.equal(s.board.filter(x=>x==='k').length,1);
    assert.equal(toFen(parseFen(toFen(s))),toFen(s));plies++;
  }
 }
 assert.ok(plies>=1000,plies+' plies');console.log('  무작위 합법 수 검증:',plies);
});
console.log(`\n모두 통과: ${n}개`);
