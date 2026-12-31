// 닷 체스 — 한 판의 진행 (판·차례·자리별 커서·안내 문구). 화면·닷패드·음성은 여기서 만든 결과를 받아 내기만 한다.
//
// 판의 종류(kind)
//   'lesson' 말 배우기   : 혼자. 별 모으기·폰 끝줄·체크메이트 연습. 상대가 있으면 컴퓨터.
//   'cpu'    컴퓨터와    : 혼자(흰 말). 컴퓨터가 검은 말.
//   'pvp'    둘이        : 닷패드 2대. 1P = 흰 말, 2P = 검은 말. 대회 경기도 이것(수 제한·무르기 없음).
//
// 닷패드 기본 6키: 좌·우 패닝, F3 위, F4 아래, F1 선택/확정, F2 취소/게임 메뉴.
// PREV/NEXT는 보조 순차 선택, STATUS·BOARD·HELP는 게임 메뉴에서도 접근할 수 있다.
// 음성은 다른 닷 게임처럼 스피커 하나로 함께 듣는다(체스에는 숨길 정보가 없다). 문구는 짧게.
import { parseFen, toFen, legalMoves, makeMove, status, positionKey, sqName, sideOf, START_FEN } from './chess.js';
import { renderBoardView, toDtmsHex, viewPos, fromViewPos, zoomRegionLabel, nextView, viewLabel, viewCode, renderGlyphFrame, PIECE_SHAPES } from './tactile.js';
import { chooseMove } from './ai.js';
import { lessonById } from './lessons.js';
import { BR, coord, letter, toHex, latin, br, gameCells, beginnerGameCells } from './braille.js';

const PIECE = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸', k: '킹' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PROMO = ['q', 'r', 'b', 'n'];
const TURN_BOUND = new Set(['PREV', 'NEXT', 'MAIN', 'BACK']);
const DIRECTIONS = { LEFT: [-1,0], RIGHT: [1,0], UP: [0,-1], DOWN: [0,1] };

export class Session {
  constructor(opts = {}) {
    this.kind = opts.kind || 'cpu';
    this.lesson = this.kind === 'lesson' ? lessonById(opts.lesson) : null;
    this.level = opts.level || 1;                        // 컴퓨터: 1 쉬움 · 2 보통 · 3 어려움
    this.moveLimit = opts.moveLimit || 0;                // 한 사람이 둘 수 있는 수(0 = 제한 없음). 다 두면 남은 말 점수로 가린다.
    this.allowUndo = opts.allowUndo ?? true;
    this.onOutput = opts.onOutput || null;
    this.state = parseFen(opts.fen || (this.lesson ? this.lesson.fen : START_FEN), opts.variant || (this.lesson ? this.lesson.variant : 'standard'));
    this.history = [];
    this.lastMove = null;
    this.paused = false;
    const two = this.kind === 'pvp';
    this.names = two ? (opts.names || ['1P', '2P']) : ['나'];
    this.seats = (two ? ['w', 'b'] : ['w']).map((side, i) => ({ no: i + 1, id: 'P' + (i + 1), side, name: this.names[i], phase: 'pick', view:'zoom', focus: 0, from: -1, targets: [], promoIdx: 0 }));
    for (const s of this.seats) { const list=this._pickList(s); s.focus=(s.side!==this.state.turn ? list.find(i=>this.state.board[i]?.toLowerCase()==='p') : undefined) ?? list[0] ?? 0; }
    this._say = []; this._sfx = null; this._notice = null;
  }

  seat(id) { return this.seats.find((s) => s.id === id) || null; }
  get solo() { return this.kind !== 'pvp'; }
  get collect() { return this.state.variant === 'collect'; }

  // 남은 말 점수 (폰 1 · 나이트 3 · 비숍 3 · 룩 5 · 퀸 9)
  material() {
    const m = { w: 0, b: 0 };
    for (const p of this.state.board) if (p) m[sideOf(p)] += VALUE[p.toLowerCase()];
    return m;
  }
  movesBy(side) { return this.history.filter((h) => h.side === side).length; }

  status() {
    const st = status(this.state, this._repetitions());
    if (!st.over && this.moveLimit && this.movesBy('w') >= this.moveLimit && this.movesBy('b') >= this.moveLimit) {
      const m = this.material();
      return { over: true, reason: 'limit', winner: m.w === m.b ? null : m.w > m.b ? 'w' : 'b', check: false };
    }
    return st;
  }

  currentMover() {
    if (this.status().over) return null;
    return this.seats.find((s) => s.side === this.state.turn) || null;
  }

  _repetitions() {
    const key = positionKey(this.state);
    return 1 + this.history.filter((h) => positionKey(h.state) === key).length;
  }

  // ---------- 시작 안내 ----------
  start() {
    const how = '왼쪽·오른쪽 패닝, F3 위, F4 아래로 탐색하고 F1로 말을 정해요. F2는 취소 또는 게임 메뉴. 확대판은 가로 세로 네 칸씩 보이고 모서리 커서는 말과 떨어져 있어요.';
    if (this.kind === 'lesson') this._tell(`${this.lesson.title} 배우기. ${this.lesson.rule} ${this.lesson.goal} ${how}`);
    else if (this.kind === 'cpu') this._tell(`컴퓨터와 한 판. 내가 흰 말이에요. ${how}`);
    else this._tell(`${this.names[0]} 흰 말, ${this.names[1]} 검은 말.${this.moveLimit ? ` 한 사람 ${this.moveLimit}수까지.` : ''} ${this.names[0]} 차례.`);
    return this._flush();
  }

  // ---------- 명령 ----------
  handle(id, cmd) {
    const seat = this.seat(id);
    if (!seat) return this._flush();
    const st = this.status();
    if (cmd === 'ZOOM') {
      seat.view=nextView(seat.view);
      this._tell(viewLabel(seat.view)+', '+(seat.view==='overview'?'점자로 된 여덟 줄':zoomRegionLabel(seat.side,seat.focus,seat.view))+'. '+this._describe(seat.focus));
      return this._flush();
    }
    if (cmd === 'STATUS') { this._tell(this._statusText(seat, st)); return this._flush(); }
    if (cmd === 'BOARD') { this._tell(this._boardText()); return this._flush(); }
    if (cmd === 'HELP') { this._tell(`${this.lesson ? this.lesson.rule + ' ' : ''}패닝 좌우, F3 위, F4 아래로 탐색. F1로 선택하고 이동해요. F2는 취소 또는 게임 메뉴. 메뉴에서 4 곱하기 4 확대판, 8 곱하기 8 전체판, 2 곱하기 2 초확대판을 전환하고 말 모양을 다시 배울 수 있어요. 대국은 자동 저장되고 저장하고 메뉴로에서 나갈 수 있어요. 양쪽 패닝은 현황 안내.`); return this._flush(); }
    if (cmd === 'UNDO') { if(this.paused){this._tell('닷패드를 기다리는 중이에요.');return this._flush();} if(st.over){this._tell(this._resultText(st));return this._flush();} return this._undo(); }
    // 상대 차례라도 자기 판을 탐색할 수 있다. 말 선택/이동은 자기 차례에만 가능.
    if (DIRECTIONS[cmd]) {
      if (!this.paused && !st.over) this._step(seat, cmd);
      return this._flush();
    }
    if (cmd === 'SELECT') { // 공간 탐색 F1. 기존 순차 NEXT/PREV 시험과 호환.
      if (this.paused || st.over || this.currentMover() !== seat) {
        if (this.currentMover() !== seat) this._notice = seat.id;
      } else this._main(seat, true);
      return this._flush();
    }
    if (!TURN_BOUND.has(cmd)) return this._flush();
    if (this.paused) { this._tell('닷패드를 기다리는 중이에요.'); return this._flush(); }
    if (st.over) { this._tell(this._resultText(st)); return this._flush(); }
    if (this.currentMover() !== seat) { this._notice = seat.id; return this._flush(); } // 그 닷패드 점자 줄에만 잠깐 알린다

    if (cmd === 'NEXT' || cmd === 'PREV') this._cycle(seat, cmd === 'NEXT' ? 1 : -1);
    else if (cmd === 'MAIN') this._main(seat);
    else this._back(seat);
    return this._flush();
  }

  // 화면에서 칸을 누름(옆에서 돕는 사람용). 지금 차례인 사람의 손으로 친다.
  point(sq) {
    const seat = this.currentMover();
    if (!seat || this.paused || !Number.isInteger(sq) || sq<0 || sq>=64) return this._flush();
    if(seat.phase==='promo'){this._tell('바꿀 말을 먼저 고르고 F1을 눌러 주세요.');return this._flush();}
    const moves = legalMoves(this.state);
    if (seat.phase === 'target' && seat.targets.includes(sq)) { seat.focus = sq; this._main(seat); }
    else if (moves.some((m) => m.from === sq)) { seat.phase = 'pick'; seat.targets = []; seat.focus = sq; this._main(seat); }
    else {seat.focus=sq;this._tell(this._describe(sq)+(seat.phase==='target'?' 이동 불가':''));}
    return this._flush();
  }

  _pickList(seat) {
    let squares;
    if (this.state.turn === seat.side && !status(this.state).over) squares = [...new Set(legalMoves(this.state).map((m) => m.from))];
    else squares = this.state.board.map((p, i) => (p && sideOf(p) === seat.side ? i : -1)).filter((i) => i >= 0);
    return this._sorted(seat, squares);
  }

  // 왼쪽 → 오른쪽, 같은 줄이면 내 쪽에서 가까운 칸부터
  _sorted(seat, squares) {
    return squares.sort((a, b) => {
      const pa = viewPos(seat.side, a), pb = viewPos(seat.side, b);
      return pa.col - pb.col || pb.row - pa.row;
    });
  }

  _cycle(seat, step) {
    if (seat.phase === 'promo') {
      seat.promoIdx = (seat.promoIdx + step + PROMO.length) % PROMO.length;
      this._tell(PIECE[PROMO[seat.promoIdx]]);
      return;
    }
    const list = seat.phase === 'target' ? seat.targets : this._pickList(seat);
    if (list.length === 0) return;
    const i = list.indexOf(seat.focus);
    seat.focus = list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length];
    if (seat.phase === 'target') this._tell(this._describeTarget(seat, seat.focus));
    else this._tell(`${this._describe(seat.focus)}, 갈 곳 ${this._targetsOf(seat.focus).length}`);
  }

  _step(seat, cmd) {
    if (seat.phase === 'promo') { this._cycle(seat, cmd === 'LEFT' || cmd === 'UP' ? -1 : 1); return; }
    const {col,row}=viewPos(seat.side,seat.focus), [dx,dy]=DIRECTIONS[cmd];
    const x=col+dx,y=row+dy;
    if (x<0||x>7||y<0||y>7) { this._tell('판 끝이에요. ' + this._describe(seat.focus)); return; }
    const oldRegion=zoomRegionLabel(seat.side,seat.focus,seat.view);
    seat.focus=fromViewPos(seat.side,x,y);
    const region=zoomRegionLabel(seat.side,seat.focus,seat.view);
    if(seat.view!=='overview'&&region!==oldRegion)this._tell('확대판 '+region+'.');
    if (seat.phase==='target') this._tell(seat.targets.includes(seat.focus) ? this._describeTarget(seat,seat.focus)+' 이동 가능' : this._describe(seat.focus)+' 이동 불가');
    else this._tell(this._describe(seat.focus));
  }

  _targetsOf(from) { return [...new Set(legalMoves(this.state).filter((m) => m.from === from).map((m) => m.to))]; }

  _main(seat, spatial = false) {
    const moves = legalMoves(this.state);
    if (seat.phase === 'pick') {
      const targets = this._targetsOf(seat.focus);
      if (targets.length === 0) { this._tell(this._describe(seat.focus)+'. 지금 선택할 수 없어요.'); return; }
      seat.from = seat.focus;
      seat.targets = this._sorted(seat, targets);
      seat.phase = 'target';
      if (!spatial) seat.focus = seat.targets[0];
      this._tell(`${PIECE[this.state.board[seat.from].toLowerCase()]} 들었어요. ${spatial ? '이동할 칸으로 가서 F1.' : this._describeTarget(seat, seat.focus)}`);
    } else if (seat.phase === 'target') {
      const cands = moves.filter((m) => m.from === seat.from && m.to === seat.focus);
      if (cands.length === 0) { this._tell('이동할 수 없는 칸이에요. 다른 칸을 골라 주세요.'); return; }
      if (cands[0].promo) { seat.phase = 'promo'; seat.promoIdx = 0; this._tell('끝줄이에요. 패닝으로 바꿀 말을 고르고 F1. 퀸'); return; }
      this._play(seat, cands[0]);
    } else {
      const m = moves.find((x) => x.from === seat.from && x.to === seat.focus && x.promo === PROMO[seat.promoIdx]);
      if (m) this._play(seat, m);
    }
  }

  _back(seat) {
    if (seat.phase === 'promo') { seat.phase = 'target'; this._tell(this._describeTarget(seat, seat.focus)); }
    else if (seat.phase === 'target') { seat.phase = 'pick'; seat.focus = seat.from; seat.targets = []; seat.from=-1; this._tell(`내려놓았어요. ${this._describe(seat.focus)}`); }
    else this._tell('고른 말이 없어요.');
  }

  // ---------- 수 두기 ----------
  _play(seat, move) {
    this._apply(move, seat);
    if (this.solo && this.state.turn === 'b' && !this.status().over) {
      const reply = chooseMove(this.state, this.level);
      if (reply) this._apply(reply, null);
    }
    const st = this.status();
    for (const s of this.seats) {
      s.phase = 'pick'; s.targets = []; s.from = -1;
      if (s === seat) s.focus = move.to; // 공간 탐색 위치 유지. 다른 자리의 커서는 독립적으로 유지.
    }
    if (st.over) this._tell(this._resultText(st));
    else {
      const mover = this.currentMover();
      this._tell(`${this.solo ? '내' : mover.name} 차례. ${this._describe(mover.focus)}.`);
    }
  }

  _apply(move, actor) {
    const side = this.state.turn;
    this.history.push({ state: this.state, lastMove: this.lastMove, side, byAi: !actor });
    this.state = makeMove(this.state, move);
    this.lastMove = move;
    const st = this.status();
    const lost = st.over && st.winner && this.solo && st.winner !== 'w';
    this._sfx = st.over ? (st.winner ? (lost ? 'lose' : 'win') : 'draw') : st.check ? 'check' : move.capture ? 'capture' : 'move';
    const who = !actor ? '컴퓨터, ' : this.solo ? '' : `${actor.name}, `;
    this._tell(who + this._moveText(move) + (st.check && !st.over ? ' 체크!' : ''));
  }

  _moveText(m) {
    let text = (m.flag === 'castleK' || m.flag === 'castleQ') ? `캐슬링, 킹 ${sqName(m.to)}` : `${PIECE[m.piece.toLowerCase()]} ${sqName(m.from)}에서 ${sqName(m.to)}`;
    if (m.capture) text += `, ${this.collect ? '별' : PIECE[m.capture.toLowerCase()]} 잡음`;
    if (m.promo) text += `, ${PIECE[m.promo]}으로 바뀜`;
    return text + '.';
  }

  // 무르기(화면·키보드에서만, 연습 판에서만). 컴퓨터의 응수까지 함께 되돌린다.
  _undo() {
    if (!this.allowUndo) { this._tell('이 판은 무를 수 없어요.'); return this._flush(); }
    if (!this.history.some((h) => !h.byAi)) { this._tell('되돌릴 수가 없어요.'); return this._flush(); }
    let h;
    do { h = this.history.pop(); } while (h.byAi);
    this.state = h.state; this.lastMove = h.lastMove;
    for (const s of this.seats) { s.phase = 'pick'; s.targets = []; s.from = -1; s.focus = this._pickList(s)[0] ?? 0; }
    const mover = this.currentMover();
    this._tell(`한 수 물렀어요. ${this.solo ? '내' : mover.name} 차례.`);
    return this._flush();
  }

  // ---------- 문구 ----------
  _owner(p) {
    const white = sideOf(p) === 'w';
    return this.solo ? (white ? '내' : '상대') : (white ? '흰' : '검은');
  }

  _describe(sq) {
    const p = this.state.board[sq];
    if (!p) return `${sqName(sq)} 빈칸`;
    if (this.collect && sideOf(p) === 'b') return `${sqName(sq)} 별`;
    return `${this._owner(p)} ${PIECE[p.toLowerCase()]} ${sqName(sq)}`;
  }

  _describeTarget(seat, sq) {
    const p = this.state.board[sq];
    if (p) return `${sqName(sq)}, ${this.collect ? '별' : `${this._owner(p)} ${PIECE[p.toLowerCase()]}`} 잡기`;
    if (sq === this.state.ep && this.state.board[seat.from]?.toLowerCase() === 'p') return `${sqName(sq)}, 지나가는 폰 잡기`;
    return sqName(sq);
  }

  _scoreText() {
    const m = this.material();
    return this.solo ? `점수 나 ${m.w}, 상대 ${m.b}.` : `점수 ${this.names[0]} ${m.w}, ${this.names[1]} ${m.b}.`;
  }

  _statusText(seat, st) {
    if (st.over) return this._resultText(st);
    if(this.paused)return '닷패드 연결을 기다리는 중이에요.';
    const mover = this.currentMover();
    let t = `${this.solo ? '내' : mover.name} 차례.`;
    if (st.check) t += ' 체크예요. 킹을 지켜요.';
    t += ` ${this._describe(seat.focus)}.`;
    if (this.collect) t += ` 남은 별 ${this.state.board.filter((p) => p === 'p').length}개.`;
    else if (this.state.variant === 'standard') t += ` ${this._scoreText()}`;
    if (this.moveLimit) t += ` 남은 수 ${this.moveLimit - this.movesBy(mover.side)}.`;
    if (this.lastMove) t += ` 마지막 수 ${sqName(this.lastMove.from)}에서 ${sqName(this.lastMove.to)}.`;
    return t;
  }

  _boardText() {
    const groups = new Map();
    this.state.board.forEach((p, sq) => {
      if (!p) return;
      const star = this.collect && sideOf(p) === 'b';
      const key = star ? '별' : `${this._owner(p)} 말`;
      groups.set(key, [...(groups.get(key) || []), star ? sqName(sq) : `${PIECE[p.toLowerCase()]} ${sqName(sq)}`]);
    });
    return [...groups].map(([k, v]) => `${k}: ${v.join(', ')}.`).join(' ');
  }

  _resultText(st) {
    const next = 'F1을 누르면 넘어가요.';
    if (this.kind === 'lesson') return st.winner === 'w' ? `성공! ${this.movesBy('w')}수. ${next}` : `막혔어요. ${next}`;
    const why = st.reason === 'checkmate' ? '체크메이트! ' : st.reason === 'limit' ? `수를 다 뒀어요. ${this._scoreText()} ` : '';
    if (!st.winner) return `${why}비겼어요. ${next}`;
    if (this.solo) return `${why}${st.winner === 'w' ? '내가 이겼어요!' : '컴퓨터가 이겼어요.'} ${next}`;
    return `${why}${this.names[st.winner === 'w' ? 0 : 1]} 승리! ${next}`;
  }

  // 혼자 하는 판에서 내가 이겼는가 / 둘이 하는 판이 끝났는가
  won(st = this.status()) { return st.over && (this.solo ? st.winner === 'w' : true); }

  // ---------- 자리별 화면 ----------
  // opts.tagOnly: 자리 확인 중(점자 줄에 1P / 2P 만), opts.notice: «지금은 상대 차례»를 잠깐 띄우는 중
  render(seat, opts = {}) {
    const mine = this.currentMover() === seat;
    const frame = seat.phase==='promo'&&!opts.tagOnly ? renderGlyphFrame(PIECE_SHAPES[PROMO[seat.promoIdx]]) : renderBoardView({
      view:seat.view,
      board: this.state.board, side: seat.side, focus: seat.focus, collect: this.collect,
      selected: seat.phase === 'pick' ? -1 : seat.from, targets: seat.phase === 'pick' ? [] : seat.targets, myTurn: mine && !this.paused && !opts.tagOnly,
    });
    const { cells, line, code } = this._braille(seat, mine, opts);
    return { hex: toDtmsHex(frame), textHex: toHex(cells), cells, line, code };
  }

  _braille(seat, mine, opts) {
    const st = this.status(), two = !this.solo;
    const tag = two ? [...BR.tag[seat.no], 0] : [];
    const label = two ? `${seat.no}P ` : '';
    if (opts.tagOnly) return { cells: tag, line: label.trim() };
    if (this.paused) return { cells: [...tag, ...BR.wait], line: `${label}기다리는 중` };
    if (opts.notice) return { cells: BR.notYou, line: '지금은 상대 차례' };
    if (st.over) {
      const w = !st.winner ? 'draw' : st.winner === seat.side ? 'win' : 'lose';
      return { cells: [...tag, ...BR[w]], line: label + { win: '이김', lose: '짐', draw: '비김' }[w] };
    }
    const name=sqName(seat.focus),p=this.state.board[seat.focus];
    const mode=viewLabel(seat.view)+(seat.view==='overview'?'':' '+zoomRegionLabel(seat.side,seat.focus,seat.view));
    const piece=seat.phase==='promo'?seat.side+PROMO[seat.promoIdx]:p?(this.collect&&sideOf(p)==='b'?'st':sideOf(p)+p.toLowerCase()):'em';
    const capture=Boolean(p)||this.state.ep===seat.focus&&this.state.board[seat.from]?.toLowerCase()==='p';
    const action=!mine?'wait':seat.phase==='promo'?'prom':seat.phase==='target'?(seat.focus===seat.from?'hold':seat.targets.includes(seat.focus)?(capture?'take':'go'):'no'):this._targetsOf(seat.focus).length?'pick':st.check?'ck':'look';
    const data={seat:two?seat.no:0,turn:mine?'my':'op',square:name,piece,action,view:seat.view};
    const beginner=opts.brailleMode==='korean'?beginnerGameCells(data,opts.braillePage):null;
    const cells=beginner?.cells||gameCells(data);
    const kor={wait:'상대 차례',prom:'승급 '+PIECE[PROMO[seat.promoIdx]],hold:'선택한 말',take:'잡기 가능',go:'이동 가능',no:'이동 불가',ck:'체크',pick:'선택 가능',look:'탐색'};
    const detail=seat.phase==='promo'?name: this._describe(seat.focus);
    return {cells,line:`${label}${mode} · ${mine?'내 차례':'상대 차례'} · ${detail} · ${kor[action]}${st.check&&mine&&action!=='ck'?' · 체크':''}`,code:beginner?.code||`${two?seat.no+' ':''}${mine?'my':'op'} ${name} ${piece} ${action} ${viewCode(seat.view)}`};
  }

  _tell(text) { if (text) this._say.push(text); }

  _flush() {
    const out = {
      say: this._say.join(' '), sound: this._sfx, notice: this._notice,
      seats: this.seats.map((s) => ({ id: s.id, no: s.no, ...this.render(s, { notice: this._notice === s.id }) })),
    };
    this._say = []; this._sfx = null; this._notice = null;
    if (this.onOutput) this.onOutput(out);
    return out;
  }

  // ---------- 저장·복구 ----------
  snapshot() {
    return JSON.stringify({
      kind: this.kind, lesson: this.lesson?.id, level: this.level, moveLimit: this.moveLimit, allowUndo: this.allowUndo, names: this.names,
      variant: this.state.variant, fen: toFen(this.state),
      history: this.history.map((h) => ({ fen: toFen(h.state), lastMove: h.lastMove, side: h.side, byAi: h.byAi })),
      lastMove: this.lastMove, seats: this.seats,
    });
  }

  static restore(json, opts = {}) {
    const d = JSON.parse(json);
    if(!d||!['cpu','lesson','pvp'].includes(d.kind)||typeof d.fen!=='string'||!Array.isArray(d.history)||!Array.isArray(d.seats)||d.seats.length!==(d.kind==='pvp'?2:1)||!Array.isArray(d.names)||d.names.length!==d.seats.length||!d.names.every(n=>typeof n==='string')||(d.kind==='lesson'&&!lessonById(d.lesson)))throw new Error('잘못된 저장 데이터');
    if(![1,2,3].includes(d.level)||!Number.isSafeInteger(d.moveLimit)||d.moveLimit<0||d.moveLimit>10000||typeof d.allowUndo!=='boolean'||d.history.length>20000)throw new Error('잘못된 대국 설정');
    const validSq=n=>Number.isInteger(n)&&n>=0&&n<64;
    if(!d.seats.every((x,i)=>x&&x.no===i+1&&x.id==='P'+(i+1)&&x.side===(i===0?'w':'b')&&validSq(x.focus)&&['pick','target','promo'].includes(x.phase)&&Array.isArray(x.targets)&&x.targets.every(validSq)&&(x.phase==='pick'||validSq(x.from))&&Number.isInteger(x.promoIdx)&&x.promoIdx>=0&&x.promoIdx<4))throw new Error('잘못된 저장 커서');
    if(d.history.some(h=>!h||typeof h.fen!=='string'||!['w','b'].includes(h.side)))throw new Error('잘못된 대국 이력');
    const s = new Session({ ...opts, kind: d.kind, lesson: d.lesson, level: d.level, moveLimit: d.moveLimit, allowUndo: d.allowUndo, names: d.names, fen: d.fen, variant: d.variant });
    if(s.state.variant==='standard'&&(['K','k'].some(k=>s.state.board.filter(p=>p===k).length!==1)))throw new Error('저장된 왕 위치가 올바르지 않아요');
    if(s.solo&&s.state.turn!=='w'&&!s.status().over)throw new Error('저장된 차례가 올바르지 않아요');
    const legal=legalMoves(s.state);
    for(const seat of d.seats){
      if(seat.phase==='pick')continue;
      const moves=legal.filter(m=>m.from===seat.from);
      const targets=[...new Set(moves.map(m=>m.to))];
      if(seat.side!==s.state.turn||!targets.length||targets.length!==seat.targets.length||!targets.every(sq=>seat.targets.includes(sq))||(seat.phase==='promo'&&!moves.some(m=>m.to===seat.focus&&m.promo)))throw new Error('저장된 선택이 올바르지 않아요');
    }
    s.history = d.history.map((h) => ({ ...h, state: parseFen(h.fen, d.variant) }));
    s.lastMove = d.lastMove; s.seats = d.seats.map((x) => ({ ...x, view:['overview','ultra'].includes(x.view)?x.view:'zoom',...(x.phase==='pick'?{from:-1,targets:[]}: {}) }));
    return s;
  }
}
