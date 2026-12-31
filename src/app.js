// 닷 체스 — 화면과 입력. 규칙·문구는 session.js, 닷패드 연결은 pad.js, 대회는 tournament.js.
// 기본 6키로 모든 메뉴·기본 연습·말 학습·대국을 조작한다. F2는 선택 취소, 미선택 상태에서는 게임 메뉴.
import { Session } from './session.js';
import { Tutorial, SpecialTutorial, SPECIAL_LESSONS } from './tutorial.js';
import { LESSONS, lessonById } from './lessons.js';
import { fromDtmsHex, toDtmsHex, renderGlyphFrame, renderLessonPattern, PIECE_SHAPES, nextView, viewLabel, zoomRegion, PAD_W, PAD_H } from './tactile.js';
import { latin, toHex, menuCells, korean, BR } from './braille.js';
import { sideOf, sqName, legalMoves } from './chess.js';
import { createPads } from './pad.js';
import { createTournament, nextGame, record, standings } from './tournament.js';

const $ = (id) => document.getElementById(id);
// 화면에 보이는 말 그림(점 7×7). 촉각 확대판의 단순화한 부호는 tactile.js에 있다.
const GLYPHS = {
  p: ['...#...', '..###..', '..###..', '...#...', '..###..', '.#####.', '.#####.'],
  r: ['#.#.#.#', '#######', '.#####.', '.#####.', '.#####.', '#######', '#######'],
  n: ['..##...', '.####..', '######.', '##.###.', '...###.', '..####.', '.######'],
  b: ['...#...', '..###..', '.##.##.', '.#####.', '..###..', '.#####.', '#######'],
  q: ['#..#..#', '#..#..#', '.#.#.#.', '.#####.', '.#####.', '.#####.', '#######'],
  k: ['...#...', '.#####.', '...#...', '.#####.', '.#####.', '.#####.', '#######'],
  star: ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '#.....#'],
  cup: ['#######', '#.###.#', '#.###.#', '.#####.', '..###..', '...#...', '.#####.'],
  two: ['.#...#.', '###.###', '.#...#.', '.#...#.', '###.###', '###.###', '###.###'],
  lamp: ['..###..', '.#####.', '#######', '#######', '.#####.', '..###..', '...#...'],
};
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const LEVELS = [null, '쉬움', '보통', '어려움'];
const LIMITS = [20, 30, 40, 0];
const SVG_VOL = '<svg class="ti" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 8a5 5 0 0 1 0 8"/><path d="M17.7 5a9 9 0 0 1 0 14"/><path d="M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5"/></svg>';
const SVG_VOL_OFF = '<svg class="ti" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5"/><path d="M16 10l4 4m0 -4l-4 4"/></svg>';

if (new URLSearchParams(location.search).get('embed') === '1') document.body.classList.add('embed');

let screen = 'menu', items = [], idx = 0, studyLesson = null, actionItems = [], actionIdx = 0, actionOwner = null;            // 메뉴 화면: 지금 보이는 목록과 커서
let session = null, game = null, tutorial=null, specialTutorial=null, pendingGame=null;                     // 게임 화면: 지금 판과 그 판의 설정
let actionBack=null, actionTitle='게임 메뉴', actionSeat=null, resultIdx=0, braillePages={}, restoredMessage=false;
let soundOn = true, audio = null, prevBoard = null, resultDone = false, quitArmed = 0;
const pageActive=()=>document.visibilityState!=='hidden';
let deviceSignature='';
let assigned = [];                                   // 실제 닷패드를 배정했을 때 [{ no, address, label }]
let tagUntil = 0, notice = {};
let setup = { count: 4, limit: 30, names: [] };      // 대회 준비
let tournament = null;

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } },
};
const prefDefaults={contrast:false,largeBoard:false,largeText:false,reduce:false,voice:'tts',braille:'english'};
const rawPrefs=store.get('dotchess-accessibility-v1',{})||{};
const prefs={...prefDefaults,...Object.fromEntries(Object.entries(prefDefaults).map(([k,v])=>[k,typeof v==='boolean'?rawPrefs[k]===true:([v,k==='voice'?'reader':'korean'].includes(rawPrefs[k])?rawPrefs[k]:v)]))};
const motionOff=()=>prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyPrefs(){
  for(const [cls,on] of [['high-contrast',prefs.contrast],['large-board',prefs.largeBoard],['large-text',prefs.largeText],['reduce-effects',motionOff()]])document.body.classList.toggle(cls,on);
  for(const id of ['status','menuTitle','actionHelp','resultHelp','liveNotice'])$(id).setAttribute('aria-live',prefs.voice==='reader'?'polite':'off');
  if(prefs.voice==='reader')window.TW_TTS?.stop();
}
function updatePref(key){
  prefs[key]=typeof prefs[key]==='boolean'?!prefs[key]:key==='voice'?(prefs.voice==='tts'?'reader':'tts'):(prefs.braille==='english'?'korean':'english');
  store.set('dotchess-accessibility-v1',prefs);applyPrefs();braillePages={};
  if(screen==='menu')drawCastle();
}
const savedCleared=store.get('dotchess-cleared',[]);
const cleared=new Set(Array.isArray(savedCleared)?savedCleared:[]);
function readTournament(){
  const t=store.get('dotchess-tournament',null);
  return t&&Array.isArray(t.names)&&t.names.length>=2&&t.names.length<=8&&new Set(t.names).size===t.names.length&&t.names.every(n=>typeof n==='string')&&Array.isArray(t.games)&&t.games.length===t.names.length*(t.names.length-1)/2&&t.games.every(g=>g&&g.white!==g.black&&t.names.includes(g.white)&&t.names.includes(g.black)&&[null,'w','b','d'].includes(g.result))?t:null;
}
tournament=readTournament();
const SAVE_KEY='dotchess-saves-v1';
const saveSlot=cfg=>cfg.tgame!==undefined?'tournament':cfg.kind==='lesson'?'lesson:'+cfg.lesson:cfg.kind;
function readSaves(){
  const d=store.get(SAVE_KEY,{});
  return d&&typeof d==='object'&&!Array.isArray(d)?d:{};
}
function savedFor(cfg){
  const slot=saveSlot(cfg),r=readSaves()[slot];
  if(!r||r.v!==1||!r.cfg||typeof r.snap!=='string'||saveSlot(r.cfg)!==slot)return null;
  if(slot==='tournament'){
    const g=tournament?.games?.[r.cfg.tgame];
    if(!g||g.result||r.cfg.tid!==tournament.id||r.cfg.tgame!==cfg.tgame)return null;
  }
  return r;
}
function allSaves(){
  return Object.values(readSaves()).filter(r=>r?.cfg&&savedFor(r.cfg)).sort((a,b)=>b.savedAt-a.savedAt);
}
function removeSave(cfg,strict=false){
  const all=readSaves(),slot=saveSlot(cfg);
  if(strict&&(all[slot]?.snap??null)!==lastSavedSnap)return false;
  delete all[slot];return store.set(SAVE_KEY,all);
}
function saveTitle(cfg){
  return cfg.tgame!==undefined?'대회 '+(cfg.tgame+1)+'경기':cfg.kind==='cpu'?'컴퓨터 · '+LEVELS[cfg.level||1]:cfg.kind==='lesson'?(lessonById(cfg.lesson)?.title||'말')+' 배우기':'둘이 한 판';
}
let lastSavedSnap=null;
function saveCurrent(){
  if(!session||!game||session.status().over)return true;
  if(game.tgame!==undefined){
    const current=store.get('dotchess-tournament',null);
    if(current?.id!==game.tid||current.games?.[game.tgame]?.result!==null)return false;
  }
  const snap=session.snapshot();
  const all=readSaves(),slot=saveSlot(game);
  if(lastSavedSnap!==null&&all[slot]?.snap!==lastSavedSnap)return false; // another tab saved/removed it
  if(lastSavedSnap===snap)return true;
  all[slot]={v:1,cfg:{...game},snap,savedAt:Date.now(),moves:session.history.length,turn:session.state.turn};
  const ok=store.set(SAVE_KEY,all);
  if(ok)lastSavedSnap=snap;
  return ok;
}
function resumeSaved(r){
  try{
    const fresh=savedFor(r.cfg);if(!fresh)throw new Error('저장 판 없음');r=fresh;
    const restored=Session.restore(r.snap);
    if(restored.status().over||restored.kind!==r.cfg.kind||restored.lesson?.id!==(r.cfg.kind==='lesson'?r.cfg.lesson:undefined))throw new Error('저장 국면 불일치');
    startGame(r.cfg,r.snap);
  }catch(e){const msg='저장된 판을 읽을 수 없어요. 새 판을 시작해 주세요.';$('menuTitle').textContent=msg;speak(msg);}
}
function requestGame(cfg){
  const saved=savedFor(cfg);
  if(saved){pendingGame=cfg;open('newConfirm');return;}
  startGame(cfg);
}


// ---------- 소리 (음성은 공용 TW_TTS 만 쓴다) ----------
let lastSpeech='',lastSpeechAt=0;
function speak(t) { if (pageActive() && soundOn && prefs.voice==='tts' && t && window.TW_TTS && (t!==lastSpeech||Date.now()-lastSpeechAt>250)){lastSpeech=t;lastSpeechAt=Date.now();window.TW_TTS.speak(t);} }
function announceNotice(t){$('liveNotice').textContent=t;speak(t);}
const TUNES = { tick: [[660, 0.04]], move: [[523, 0.08]], capture: [[523, 0.07], [784, 0.12]], check: [[880, 0.09], [660, 0.14]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.28]], lose: [[392, 0.14], [330, 0.24]], draw: [[523, 0.12], [523, 0.2]] };
function playSound(name) {
  if (!pageActive() || !soundOn || !audio || !TUNES[name]) return;
  let t = audio.currentTime;
  for (const [freq, dur] of TUNES[name]) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'triangle'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.16, t); gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + dur);
    t += dur * 0.9;
  }
}
const wakeAudio = () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} };

// ---------- 점 그림 ----------
function glyphSvg(rows, cls = '') {
  let dots = '';
  rows.forEach((line, y) => [...line].forEach((ch, x) => { if (ch === '#') dots += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.42"/>`; }));
  return `<svg viewBox="0 0 7 7" class="glyph ${cls}" aria-hidden="true">${dots}</svg>`;
}
// Original Dot Chess landscape: a layered hilltop castle, built from the
// same pin-like dots as the game. Draw once per menu entry; no frame loop.
const SCENE_W=168,SCENE_H=100;
const LIT_KEYS=[...LESSONS.map(l=>l.id),'cpu'];
const WINDOWS=[[37,51],[50,40],[62,27],[74,47],[87,38],[91,59],[62,46]];
const hash=(x,y)=>((Math.imul(x+97,374761393)^Math.imul(y+41,668265263))>>>0)%997/997;
const TOWERS=[
  {x:30,w:13,top:48,roof:12,base:76,spire:true},
  {x:42,w:15,top:38,roof:15,base:76,spire:true},
  {x:56,w:13,top:25,roof:19,base:76,spire:true},
  {x:69,w:13,top:46,roof:0,base:76,spire:false},
  {x:80,w:14,top:36,roof:15,base:76,spire:true},
  {x:89,w:12,top:55,roof:0,base:76,spire:false},
];
function castlePixel(x,y){
  let value=null;
  // Connecting curtain walls with crenellations.
  if(x>=28&&x<=103&&y>=59&&y<=76&&(y>61||(x-28)%6<3))
    value={roof:false,edge:x===28||y===62,light:x<66,stone:true};
  for(const t of TOWERS){
    const c=t.x+(t.w-1)/2,dx=x-t.x;
    if(t.roof&&y>=t.top-t.roof&&y<t.top&&Math.abs(x-c)<=(y-(t.top-t.roof)+1)*((t.w+4)/(2*t.roof)))
      value={roof:true,edge:Math.abs(x-c)>(y-(t.top-t.roof)+1)*((t.w+4)/(2*t.roof))-1.5,light:x<c};
    if(dx>=0&&dx<t.w&&y>=t.top&&y<=t.base&&
       (t.spire||y>t.top+2||dx%5<3))
      value={roof:false,edge:dx<1||dx===t.w-1,light:x<c,stone:y%4!==t.top%4};
    if(t.spire&&Math.abs(x-c)<1&&y>=t.top-t.roof-4&&y<t.top-t.roof)
      value={roof:true,edge:true,light:true};
  }
  // Tall arched entry. The negative space makes the gate legible even in dots.
  if(x>=60&&x<=68&&y>=65&&y<=76&&(y>=70||((x-64)**2+(y-70)**2<=20)))
    value=null;
  return value;
}
function drawCastle(cv=$('castle')){
  const g=cv.getContext('2d'),s=cv.width/SCENE_W;
  g.clearRect(0,0,cv.width,cv.height);
  const dot=(x,y,r,color,alpha=1)=>{
    g.globalAlpha=Math.max(0,Math.min(1,alpha));g.fillStyle=color;g.beginPath();
    g.arc((x+.5)*s,(y+.5)*s,r*s,0,Math.PI*2);g.fill();
  };
  // Crescent halo, star field and a distant mountain range.
  for(let y=0;y<SCENE_H;y++)for(let x=0;x<SCENE_W;x++){
    const n=hash(x,y),d=Math.hypot(x-32,y-24);
    if(d<13){
      const crescent=Math.hypot(x-36,y-20)>10.5;
      if(crescent)dot(x,y,.37,n>.65?'#ead09a':'#c1a77b',.75+n*.22);
      continue;
    }
    if(y<58&&n>.988)dot(x,y,n>.996?.28:.16,'#dce7fa',.28+n*.27);
    const far=58+6*Math.sin(x*.085)+6*Math.cos(x*.048+1.8)+3*Math.sin(x*.23);
    const mid=73+5*Math.sin(x*.09+1.5)+3*Math.cos(x*.17);
    if(y>=far&&y<91&&n>.30)dot(x,y,.33,'#7283ba',.14+(y-far)*.003);
    if(y>=mid&&n>.19)dot(x,y,.35,'#455d96',.36);
  }
  // Rocky promontory and its subtle erosion pattern.
  for(let y=74;y<SCENE_H;y++)for(let x=0;x<SCENE_W;x++){
    const rim=74+Math.max(0,Math.abs(x-64)-27)*.48+2*Math.sin(x*.26);
    if(y<rim||x<12||x>121)continue;
    const fade=Math.max(0,1-(y-75)/35),n=hash(x+13,y+5);
    if(n>.18)dot(x,y,.36,n>.86?'#6c82b0':'#273d64',fade*(.33+n*.38));
  }
  // Backlit stonework: roof seams, outer edges, masonry and warm windows.
  for(let y=0;y<77;y++)for(let x=26;x<=103;x++){
    const p=castlePixel(x,y);if(!p)continue;
    const n=hash(x,y);
    const color=p.edge?(p.light?'#b4b7b7':'#7889b2'):
      p.roof?(p.light?'#7185ba':'#52658e'):
      p.stone?(p.light?'#8e9fc7':'#596f9d'):(p.light?'#60779f':'#394d77');
    dot(x,y,p.edge?.42:.36,color,.72+n*.24);
  }
  // Narrow arch windows; the seven progress lanterns remain linked to lessons.
  for(const t of TOWERS){
    for(let wy=t.top+8;wy<t.base-3;wy+=12){
      const wx=Math.floor(t.x+(t.w-1)/2);
      for(let dy=0;dy<5;dy++)for(let dx=-1;dx<=1;dx++)if(dy||dx===0)
        dot(wx+dx,wy+dy,.42,'#10192c');
    }
    for(let x=t.x;x<t.x+t.w;x++)if(castlePixel(x,t.top+4))dot(x,t.top+4,.38,'#a2acd0',.83);
  }
  WINDOWS.forEach(([wx,wy],i)=>{
    const lit=cleared.has(LIT_KEYS[i]);
    for(let y=0;y<5;y++)for(let x=-1;x<=1;x++)if(y||x===0)
      dot(wx+x,wy+y,.42,lit?'#f5d98d':'#1b2a46',1);
  });
  g.globalAlpha=1;
}
// ---------- 메뉴 화면 ----------
// 목록 한 줄 = { glyph, en, title, desc, lit, act }. 모든 메뉴가 같은 모양이라 조작도 같다.
const TITLES = { settings:'접근성 설정', guide:'점자 읽는 법', menu: '메뉴', tutorial:'기본 연습', special:'특수 규칙 배우기', specialPractice:'특수 규칙 연습', resume:'저장된 대국', newConfirm:'새 판 시작', lessons: '말 배우기', shape: '말 모양 익히기', pattern: '이동 방향 익히기', cpu: '컴퓨터와 한 판', tsetup: '대회 준비', tboard: '대회' };
const PIECE_EN = {p:'pawn',r:'rook',n:'knight',b:'bishop',q:'queen',k:'king'};
const SHAPE_DESC = {p:'둥근 머리와 넓은 받침',r:'두 봉우리와 가운데 홈',n:'옆으로 튀어나온 말 머리',b:'머리 오른쪽의 홈',q:'세 갈래 왕관',k:'십자가와 넓은 몸통'};
const PARENT = { settings:'menu',guide:'settings',tutorial:'menu', special:'menu', specialPractice:'special', resume:'menu', newConfirm:'menu', lessons: 'menu', shape: 'lessons', pattern: 'shape', cpu: 'menu', tsetup: 'menu', tboard: 'menu' };

const BRAILLE_GUIDE='20셀 영문: my 내 차례, op 상대 차례; 좌표 e4; w 흰 말, b 검은 말, p 폰, r 룩, n 나이트, b 비숍, q 퀸, k 킹, em 빈칸, st 별; pick 선택 가능, look 탐색, hold 선택함, go 이동, take 잡기, no 불가, prom 승급, ck 체크, wait 대기. a 전체판, z 확대판, u 초확대판. 한글 시험 모드는 좌표와 말 이름, 행동을 표시하며 양쪽 패닝 또는 현황을 반복해 차례·행동과 자리·보기 페이지를 확인해요. 검은 말은 검, 흰 말은 흰으로 줄여 써요. 빈칸에 잡기가 표시될 수 있는 앙파상도 있어요. 한글 점자는 비축약 고정 용어 시험용이에요.';
function settingsItems(inGame=false){
  const opts=[
    ['contrast','contrast','고대비',prefs.contrast?'켜짐':'꺼짐','검은 배경과 밝은 판 경계를 사용해요.'],
    ['largeBoard','board size','큰 체스판',prefs.largeBoard?'켜짐':'꺼짐','최대 760픽셀, 화면 크기에 맞추고 필요하면 스크롤해요.'],
    ['largeText','text size','큰 글씨',prefs.largeText?'켜짐':'꺼짐','안내와 버튼, 20셀 원문을 확대해요.'],
    ['reduce','motion','연출 줄이기',prefs.reduce?'켜짐':'꺼짐','애니메이션과 인트로 연출을 줄여요. 시스템 설정도 적용돼요.'],
    ['voice','voice','음성 안내',prefs.voice==='tts'?'게임 음성':'스크린리더','스크린리더 모드에서는 게임 음성을 끄고 상태를 읽도록 해요.'],
    ['braille','braille','20셀 점자',prefs.braille==='korean'?'한글 시험':'영문 코드','고정 한글 용어와 영문 상태 코드 중 선택해요.'],
  ];
  return [...opts.map(([key,en,title,value,desc])=>({glyph:GLYPHS.lamp,en:en+' '+(typeof prefs[key]==='boolean'?(prefs[key]?'on':'off'):prefs[key]),title:title+': '+value,short:({'contrast':'대비','largeBoard':'큰 판','largeText':'큰 글씨','reduce':'연출','voice':'음성','braille':'점자'}[key])+' '+(typeof prefs[key]==='boolean'?(prefs[key]?'켜짐':'꺼짐'):key==='voice'?(prefs.voice==='tts'?'게임':'낭독'):(prefs.braille==='korean'?'한글':'영문')),desc:desc+' F1로 변경.',act:()=>{updatePref(key);if(inGame){actionItems=settingsItems(true);refreshActions();}else refresh(true);}})),
    {glyph:GLYPHS.lamp,en:'braille guide',title:'점자 읽는 법',desc:BRAILLE_GUIDE,displayDesc:'20셀 상태·좌표·말·행동 코드 안내',act:()=>inGame?showGuideAction():open('guide')}];
}
function buildItems() {
  if(screen==='settings')return settingsItems();
  if(screen==='guide')return [{glyph:GLYPHS.lamp,en:'guide',title:'점자 읽는 법',desc:BRAILLE_GUIDE,act:()=>open('settings')}];
  if (screen === 'menu') return [
    { glyph: GLYPHS.lamp, en:'TUTORIAL', title:'기본 연습',desc:'처음이라면 체스판과 닷패드 조작부터 익혀요.',act:()=>{tutorial=new Tutorial();open('tutorial');} },
    { glyph: GLYPHS.p, en: 'LEARN', title: '말 배우기', desc: '말 여섯 가지를 하나씩 배워요.', act: () => open('lessons') },
    { glyph: GLYPHS.k, en: 'PLAY', title: '컴퓨터와 한 판', desc: '혼자서 컴퓨터와 둬요.', act: () => open('cpu') },
    { glyph: GLYPHS.two, en: 'DUEL', title: '둘이 한 판', desc: '닷패드·모나크를 연결하고 친구와 둬요.', act: () => requestGame({ kind: 'pvp', names: ['1P', '2P'] }) },
    { glyph: GLYPHS.cup, en: 'TOURNAMENT', title: '대회', desc: tournament ? '하던 대회를 이어서 해요.' : '여럿이 서로 한 번씩 겨뤄요.', act: () => open(tournament ? 'tboard' : 'tsetup') },
    { glyph: GLYPHS.lamp, en:'RULES', title:'특수 규칙 배우기',desc:'캐슬링, 앙파상, 승급, 체크와 무승부를 직접 연습해요.',act:()=>open('special') },
    {glyph:GLYPHS.lamp,en:'SETTINGS',title:'접근성 설정',desc:'고대비·큰 글씨·큰 체스판·음성·20셀 점자.',act:()=>open('settings')},
    ...(allSaves().length?[{glyph:GLYPHS.r,en:'CONTINUE',title:'저장된 대국 이어하기',desc:'이 브라우저에 저장된 판을 이어서 둬요.',act:()=>open('resume')}]:[]),
  ];
  if(screen==='special') return SPECIAL_LESSONS.map(l=>({glyph:GLYPHS[l.piece],en:l.en.toUpperCase(),title:l.title,desc:l.rule,displayDesc:l.goal,lit:cleared.has('special:'+l.id),act:()=>openSpecial(l.id)}));
  if(screen==='specialPractice')return [{glyph:GLYPHS[specialTutorial.lesson.piece],en:'PRACTICE',title:specialTutorial.info.title,desc:(specialTutorial.note?specialTutorial.note+' ':'')+specialTutorial.info.desc,act:()=>tutorialCommand('SELECT')}];
  if(screen==='resume'){
    const list=allSaves().map(r=>({glyph:GLYPHS.k,en:'RESUME '+(r.cfg.kind==='cpu'?'CPU':r.cfg.tgame!==undefined?'MATCH':r.cfg.kind==='lesson'?PIECE_EN[r.cfg.lesson]:'DUEL'),title:saveTitle(r.cfg),desc:r.moves+'번 이동 · '+(r.turn==='w'?'흰 말':'검은 말')+' 차례',act:()=>resumeSaved(r)}));
    return list.length?list:[{glyph:GLYPHS.lamp,en:'BACK',title:'저장된 판이 없어요',desc:'F1로 메뉴로 돌아가요.',act:()=>open('menu')}];
  }
  if(screen==='newConfirm'){
    const r=savedFor(pendingGame);
    return [{glyph:GLYPHS.r,en:'RESUME',title:'저장된 판 이어하기',desc:saveTitle(r?.cfg||pendingGame)+'. 기존 판을 유지해요.',act:()=>r?resumeSaved(r):startGame(pendingGame)},
      {glyph:GLYPHS.k,en:'NEW GAME',title:'새 판 시작',desc:'이 유형의 이전 저장 판을 새 판으로 바꿔요.',act:()=>{const cfg=pendingGame;startGame(cfg);}}];
  }
  if(screen==='tutorial') return [{glyph:GLYPHS.p,en:'PRACTICE',title:tutorial.info.title,desc:(tutorial.note?tutorial.note+' ':'')+tutorial.info.desc,act:()=>tutorialCommand('SELECT')}];
  if (screen === 'lessons') return LESSONS.map((l, i) => ({ glyph: GLYPHS[l.piece], en: 'LESSON ' + ROMAN[i], title: l.title, desc: l.goal, lit: cleared.has(l.id),
    act: () => openStudy(l.id) }));
  if (screen==='shape') { const l=lessonById(studyLesson); return [{glyph:PIECE_SHAPES[l.piece], en:PIECE_EN[l.piece], title:l.title+' 모양', desc:SHAPE_DESC[l.piece]+'. 실전 확대판과 같은 부호예요. 충분히 만진 뒤 F1로 이동 방향 익히기.', act:()=>open('pattern')}]; }
  if (screen==='pattern') { const l=lessonById(studyLesson); return [{glyph:GLYPHS[l.piece],en:PIECE_EN[l.piece]+' MOVES',title:l.title+' 이동',desc:l.rule+' F1로 연습판 시작.',act:()=>requestGame({kind:'lesson',lesson:l.id})}]; }
  if (screen === 'cpu') return [1, 2, 3].map((level) => ({ glyph: GLYPHS.k, en: 'LEVEL ' + ROMAN[level - 1], title: LEVELS[level], desc: ['처음이라면 여기서.', '조금 익숙해졌다면.', '컴퓨터가 더 멀리 내다봐요.'][level - 1],
    act: () => requestGame({ kind: 'cpu', level }) }));
  if (screen === 'tsetup') return [
    { glyph: GLYPHS.two, en: 'PLAYERS', title: `선수 ${setup.count}명`, desc: 'F1을 누를 때마다 한 명씩 늘어요(2~8명).', act: () => { setup.count = setup.count >= 8 ? 2 : setup.count + 1; refresh(true); } },
    { glyph: GLYPHS.lamp, en: 'MOVES', title: setup.limit ? `한 사람 ${setup.limit}수` : '수 제한 없음', desc: '수를 다 두면 남은 말 점수로 가려요. F1로 바꿔요.', act: () => { setup.limit = LIMITS[(LIMITS.indexOf(setup.limit) + 1) % LIMITS.length]; refresh(true); } },
    { glyph: GLYPHS.cup, en: 'START', title: '대회 시작', desc: `모두 ${setup.count * (setup.count - 1) / 2}경기를 해요.`, act: startTournament },
  ];
  // 대회 진행
  const i = nextGame(tournament), g = tournament.games[i], total = tournament.games.length;
  const list = [];
  if (g) {
    const cfg={kind:'pvp',names:[g.white,g.black],moveLimit:tournament.moveLimit,allowUndo:false,tgame:i,tid:tournament.id},r=savedFor(cfg);
    list.push({glyph:GLYPHS.k,en:`GAME ${i+1} / ${total}`,title:`${g.white} 대 ${g.black}`,desc:`흰 말 ${topic(g.white)} 1P 닷패드, 검은 말 ${topic(g.black)} 2P 닷패드. F1로 ${r?'이어서 두기':'시작'}.`,act:()=>r?resumeSaved(r):startGame(cfg)});
  }
  list.push({ glyph: GLYPHS.cup, en: 'RANKING', title: g ? '순위 듣기' : `우승 ${standings(tournament).filter((r) => r.rank === 1).map((r) => r.name).join(', ')}`, desc: rankingText(3), lit: !g, act: () => speak(rankingText()) });
  list.push({ glyph: GLYPHS.lamp, en: 'NEW', title: '새 대회', desc: g ? '지금 대회를 그만두고 새로 준비해요. F1을 두 번.' : '새 대회를 준비해요.', act: () => {
    if (g && Date.now() > quitArmed) { quitArmed = Date.now() + 4000; speak('지금 대회를 그만둘까요? 그만두려면 F1을 한 번 더.'); return; }
    removeSave({tgame:0}); tournament = null; store.set('dotchess-tournament', null); open('tsetup');
  } });
  return list;
}
function rankingText(top = 99) {
  return standings(tournament).slice(0, top).map((r) => `${r.rank}위 ${r.name} ${r.points}점`).join(', ') + '.';
}
// 이름 뒤 조사(은/는): 받침이 있으면 «은». 숫자·영문으로 끝나는 이름도 읽는 소리에 맞춘다.
function topic(name) {
  const ch = name.trim().slice(-1), code = ch.charCodeAt(0);
  const final = code >= 0xAC00 && code <= 0xD7A3 ? (code - 0xAC00) % 28 !== 0 : '013678'.includes(ch) || /[lmnr]/i.test(ch);
  return name + (final ? '은' : '는');
}
const itemLabel = (it) => `${it.title}. ${it.desc}`;
const esc = (v) => String(v).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function openStudy(id) { studyLesson=id; open('shape'); }
function openSpecial(id){specialTutorial=new SpecialTutorial(id);open('specialPractice');}
function parentScreen(){return screen==='newConfirm'?(pendingGame?.kind==='cpu'?'cpu':pendingGame?.kind==='lesson'?'pattern':'menu'):(PARENT[screen]||'menu');}
function open(next, quiet) {
  if(next==='menu'||next==='tboard')tournament=readTournament();
  if(next==='tboard'&&!tournament)next='menu';
  if(next==='tboard'&&tournament&&!tournament.id){tournament.id=Date.now().toString(36);store.set('dotchess-tournament',tournament);}
  if(next==='tutorial'&&!tutorial)tutorial=new Tutorial();
  if(next==='specialPractice'&&!specialTutorial)next='special';
  if(next==='newConfirm'&&!pendingGame)next='menu';
  if ((next==='shape'||next==='pattern') && !lessonById(studyLesson)) next='lessons';
  actionOwner=null; $('actions').hidden=true;
  screen = next; idx = 0; session = null; game = null;
  $('scene-menu').dataset.screen = next; $('scene-menu').scrollTop=0; $('stage').scrollTop=0;
  $('scene-menu').hidden = false; $('scene-play').hidden = true; $('result').hidden = true; hideIntro();
  for (const id of ['help', 'read', 'undo', 'primary']) $(id).hidden = true;
  $('pinToggle').hidden=false;
  $('menuBtn').hidden = next === 'menu';
  setPinVisibility((next==='tutorial'||next==='specialPractice')&&!pads.connected);
  $('titleArt').hidden = next !== 'menu';syncModal();
  $('arenaBackdrop').hidden=!['tutorial','specialPractice','shape','pattern'].includes(next);
  if(!$('arenaBackdrop').hidden) drawCastle($('arenaBackdrop'));
  if (next === 'menu') drawCastle();
  if (next === 'lessons') { const firstDark = LESSONS.findIndex((l) => !cleared.has(l.id)); idx = firstDark < 0 ? 0 : firstDark; }
  refresh();
  if(!quiet)focusMenu();
  if (!quiet) speak(`${next === 'menu' ? '닷 체스. ' : ''}${TITLES[next]}. 패닝으로 고르고 F1. ${itemLabel(items[idx])}`);
}

function menuCaption(){if(screen==='tutorial'){const pos=['explore','select','cancel','selectAgain','move'].indexOf(tutorial.stage);return pos<0?'기본 연습 · 완료':'기본 연습 · '+(pos+1)+'/5';}if(screen==='specialPractice')return '특수 규칙 연습 · '+specialTutorial.lesson.title;return TITLES[screen]+' · '+(idx+1)+'/'+items.length+' · '+items[idx].title;}
function focusMenu(){ $('list').children[idx]?.querySelector?.('button')?.focus({preventScroll:true}); }
function refresh(say) {
  const hadFocus=!!document.activeElement?.closest?.('#list [data-i]');
  const pinFocus=!!document.activeElement?.closest?.('#pinwrap .padkeys');
  items = buildItems();
  idx = Math.min(idx, items.length - 1);
  $('menuTitle').textContent = menuCaption();
  $('list').innerHTML = items.map((it, i) => `<li><button type="button" class="node ${it.lit ? 'lit' : ''} ${i === idx ? 'cursor' : ''}" data-i="${i}" aria-current="${i===idx?'true':'false'}" aria-label="${esc(itemLabel(it))}">
      <span class="lantern">${glyphSvg(it.glyph)}</span>
      <span class="card"><small>${esc(it.en)}</small><b class="${screen === 'tboard' ? 'plain' : ''}">${esc(it.title)}</b><span>${esc(it.displayDesc||it.desc)}</span></span></button></li>`).join('');
  const el = $('list').children[idx];
  if(el&&(say||screen!=='menu')&&!['tutorial','specialPractice'].includes(screen))el.scrollIntoView({block:'nearest'});
  if((hadFocus||say)&&el&&!pinFocus)focusMenu();
  renderSetup(); renderStandings();
  buildPins();
  const practice=screen==='tutorial'||screen==='specialPractice';
  const study = screen==='shape'||screen==='pattern';
  $('lessonVisual').hidden=!study;
  $('practiceArena').hidden=!practice;
  $('practiceProgress').hidden=!practice;
  if(study) drawFrame($('lessonVisual'), menuFrame().hex);
  if(practice) renderPractice();
  pushPads();
  if (say) speak(itemLabel(items[idx]));
}
// Sighted learners see a traditional coordinate board. The exact device
// frame remains available in the optional tactile panel, driven by the same state.
function renderPractice(){
  const basic=screen==='tutorial',active=basic?tutorial:specialTutorial;
  const {board,focus,selected,targets,view}=active.visual;
  const size=view==='overview'?8:view==='ultra'?2:4,region=zoomRegion('w',focus,size);
  let html='';
  for(let sq=0;sq<64;sq++){
    const p=board[sq],row=sq>>3,col=sq&7,cls=['cell','practice-square'];
    if((row+col)%2===0)cls.push('light');
    if(row>=region.row&&row<region.row+size&&col>=region.col&&col<region.col+size){
      cls.push('in-region');
      if(size<8){if(row===region.row)cls.push('region-top');if(row===region.row+size-1)cls.push('region-bottom');if(col===region.col)cls.push('region-left');if(col===region.col+size-1)cls.push('region-right');}
    }
    if(sq===focus)cls.push('f1','turn1');
    if(sq===selected)cls.push('selected-origin');
    if(targets.includes(sq))cls.push(p?'capture-target':'target');
    let icon=p?glyphSvg(GLYPHS[p.toLowerCase()],sideOf(p))+'<span class="piece-side">'+(sideOf(p)==='w'?'흰':'검')+'</span>':'';
    html+='<span class="'+cls.join(' ')+'" data-practice-sq="'+sq+'">'+icon+'</span>';
  }
  $('practiceBoard').innerHTML=html;
  const piece=board[focus],names={p:'폰',r:'룩',n:'나이트',b:'비숍',q:'퀸',k:'킹'};
  const position=sqName(focus)+' · '+(piece?(sideOf(piece)==='w'?'흰 ':'검은 ')+names[piece.toLowerCase()]:'빈칸');
  const regionName=size===8?'8×8 전체판':size+'×'+size+' 촉각 영역';
  $('practicePosition').textContent=position;
  $('practiceRegion').textContent=regionName;
  $('practiceBoard').setAttribute('aria-label','연습 체스판. 현재 '+position+'. '+regionName+'.');
  const stages=basic?['explore','select','cancel','selectAgain','move']:['pick','target',...(active.lesson.id==='promo'?['promo']:[])];
  const step=active.stage==='done'?stages.length:stages.indexOf(active.stage);
  $('practiceProgress').innerHTML=stages.map((_,i)=>'<span class="'+(i<step?'done':i===step?'current':'')+'"></span>').join('');
}
function listMove(step) { idx = (idx + step + items.length) % items.length; playSound('tick'); refresh(true); }
// Vertical digital input follows the visible grid. Panning / left-right still
// visits every item in reading order, including on a single-line Braille display.
function menuMove(cmd) {
  const step=previous(cmd)?-1:1;
  const cols=typeof getComputedStyle==='function' ? Number(getComputedStyle($('list')).getPropertyValue('--menu-cols'))||1 : 1;
  if(cols<=1||!['UP','DOWN'].includes(cmd)) {listMove(step);return;}
  const column=Array.from({length:items.length},(_,i)=>i).filter(i=>i%cols===idx%cols);
  idx=column[(column.indexOf(idx)+step+column.length)%column.length];
  playSound('tick');refresh(true);
}

function renderSetup() {
  const el = $('setup');
  el.hidden = screen !== 'tsetup';
  if (el.hidden) return;
  while (setup.names.length < 8) setup.names.push(`선수 ${setup.names.length + 1}`);
  if (el.children.length !== setup.count) {
    el.innerHTML = Array.from({ length: setup.count }, (_, i) => `<label>선수 ${i + 1}<input type="text" id="name${i}" maxlength="8" autocomplete="off" value="${esc(setup.names[i])}"></label>`).join('');
  }
}
function renderStandings() {
  $('standingsWrap').hidden = screen !== 'tboard';
  if (screen !== 'tboard') return;
  $('standings').innerHTML = '<caption>순위표 (이기면 1점, 비기면 0.5점)</caption><tr><th>순위</th><th>이름</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>점수</th></tr>'
    + standings(tournament).map((r) => `<tr><td>${r.rank}</td><th scope="row">${esc(r.name)}</th><td>${r.played}</td><td>${r.win}</td><td>${r.draw}</td><td>${r.loss}</td><td>${r.points}</td></tr>`).join('');
}
function startTournament() {
  const names = [];
  for (let i = 0; i < setup.count; i++) {
    let name = (setup.names[i] || '').trim() || `선수 ${i + 1}`;
    while (names.includes(name)) name += '2';          // 같은 이름이 있으면 구별되게
    names.push(name);
  }
  const created=createTournament(names,setup.limit);
  created.id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  if(!store.set('dotchess-tournament',created)){const msg='대회를 저장하지 못했어요. 저장 공간을 확인해 주세요.';$('menuTitle').textContent=msg;announceNotice(msg);return;}
  tournament=created;removeSave({tgame:0});
  open('tboard');
}

// ---------- 게임 화면 ----------
$('rowLabels').innerHTML = [8, 7, 6, 5, 4, 3, 2, 1].map((n) => `<span>${n}</span>`).join('');
$('colLabels').innerHTML = [...'abcdefgh'].map((c) => `<span>${c}</span>`).join('');

function setStatus(text, doSpeak) {
  if($('statusText').textContent!==text)$('statusText').textContent = text;
  if (doSpeak !== false) speak(text);
}

function startGame(cfg, snap) {
  if(cfg.tgame!==undefined){
    const latest=readTournament();
    if(latest?.id!==cfg.tid||latest.games?.[cfg.tgame]?.result!==null){open(latest?'tboard':'menu');announceNotice('다른 탭에서 대회가 바뀌었어요. 최신 대진표를 확인해 주세요.');return;}
    tournament=latest;
  }
  // 둘이 하는 판: 닷패드가 2대 이상 붙어 있는데 아직 배정하지 않았으면 먼저 배정 창
  if (cfg.kind !== 'pvp') assigned=[];
  if (cfg.kind === 'pvp') {
    const devs=pads.devices();
    if(assigned.length && !assigned.every(a=>devs.some(d=>d.address===a.address))) assigned=[];
    if(!assigned.length && devs.length>=2) { openAssign(cfg,snap); return; }
  }
  actionOwner=null; $('actions').hidden=true; tagUntil=0;
  lastSavedSnap=snap||null; braillePages={}; game = cfg; screen = 'play'; prevBoard = null; notice = {}; resultDone = false; quitArmed = 0;
  $('scene-menu').hidden = true; $('scene-play').hidden = false; $('result').hidden = true;syncModal();
  $('arenaBackdrop').hidden=false;drawCastle($('arenaBackdrop'));
  for (const id of ['help', 'read', 'pinToggle', 'menuBtn']) $(id).hidden = false;
  $('undo').hidden = cfg.allowUndo === false;
  $('primary').hidden = true; // Restart belongs in the game menu, behind confirmation.
  $('promotion').hidden = true;
  session = snap ? Session.restore(snap, { onOutput }) : new Session({ ...cfg, onOutput });
  buildPins();
  showPins(false); // The visual board is primary. The tactile panel is on demand.
  if(!snap)showIntro(cfg);
  saveCurrent();
  const announce=()=>{if(snap){restoredMessage=true;session.handle((session.currentMover()||session.seats[0]).id,'STATUS');}else session.start();focusBoard();};
  if (cfg.kind === 'pvp' && assigned.length) {
    // 자리 확인: 각 닷패드 점자 줄에 1P / 2P 만 2초
    tagUntil = Date.now() + 2200;
    renderBoard(); renderHud(); pushPads();
    setStatus(`흰 말 ${topic(cfg.names[0])} 1P 닷패드, 검은 말 ${topic(cfg.names[1])} 2P 닷패드. 점자 줄에서 확인하세요.`);
    const started=session;setTimeout(() => { if (session===started&&game===cfg){tagUntil=0;announce();} }, 2300);
  } else {
    if (cfg.kind === 'pvp' && !assigned.length) speak(pads.connected?'닷패드 한 대를 번갈아 사용해요. 차례마다 판 방향이 바뀌어요.':'닷패드 2대가 없어서 화면의 핀 미리보기 두 개로 해요.');
    announce();
  }
}

function onOutput(out) {
  const saveOK=session.status().over||saveCurrent();
  if (out.say) setStatus((restoredMessage?'저장된 판을 불러왔어요. ':'')+out.say+(saveOK?'':' 저장하지 못했어요. 다른 탭이나 저장 공간을 확인해 주세요.'));
  restoredMessage=false;
  if (out.sound) { playSound(out.sound); notice = {}; }
  if (out.notice) { notice[out.notice] = Date.now() + 1800; setTimeout(pushPads, 1850); }
  renderBoard(); renderHud(); renderPromotion(); pushPads();
  const st = session.status();
  if (st.over && !resultDone) finish(st);
}

function focusBoard(){
  const seat=session?.currentMover()||session?.seats[0];
  if(!seat||!$('actions').hidden||!$('assign').hidden||!$('result').hidden)return;
  if(seat.phase==='promo'&&!$('promotion').hidden)$('promotion').querySelector?.('[data-promo="'+seat.promoIdx+'"]')?.focus({preventScroll:true});
  else $('board').querySelector?.('[data-sq="'+seat.focus+'"]')?.focus({preventScroll:true});
}
const PROMOTION_PIECES=['q','r','b','n'],PROMOTION_NAMES=['퀸','룩','비숍','나이트'];
function renderPromotion(){
  const seat=session?.currentMover(),el=$('promotion');
  if(!seat||seat.phase!=='promo'){
    const hadFocus=!!document.activeElement?.closest?.('#promotion');
    el.hidden=true;if(hadFocus)focusBoard();return;
  }
  const wasHidden=el.hidden,hadFocus=!!document.activeElement?.closest?.('#promotion');
  if(wasHidden)el.innerHTML='<h2>폰 승급</h2><p>바꿀 말을 선택하세요.</p><div class="promotion-options">'+PROMOTION_PIECES.map((p,i)=>'<button type="button" data-promo="'+i+'" aria-label="'+PROMOTION_NAMES[i]+'으로 승급">'+glyphSvg(GLYPHS[p],seat.side)+'<span>'+PROMOTION_NAMES[i]+'</span></button>').join('')+'</div><button type="button" class="btn promotion-cancel">취소 · F2</button>';
  el.hidden=false;
  for(const b of el.querySelectorAll?.('[data-promo]')||[]){
    const selected=Number(b.dataset.promo)===seat.promoIdx;
    b.classList.toggle('promo-selected',selected);b.setAttribute('aria-current',String(selected));b.tabIndex=selected?0:-1;
  }
  if(wasHidden||hadFocus)focusBoard();
}
function renderBoard() {
  const hadFocus=!!document.activeElement?.closest?.('#board');
  const board = session.state.board, last = session.lastMove;
  const mover = session.currentMover(), s1 = session.seat('P1'), s2 = session.seat('P2');
  const targets = mover && mover.phase !== 'pick' ? mover.targets : [];
  const picks=mover?.phase==='pick'?new Set(legalMoves(session.state).map(m=>m.from)):new Set();
  const epTarget=mover?.phase==='target'&&session.state.board[mover.from]?.toLowerCase()==='p'?session.state.ep:-1;
  let html = ''; const existing=$('board').children, stable=existing.length===64;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq], cls = ['cell'];
    if (((sq >> 3) + (sq & 7)) % 2 === 0) cls.push('light');
    if (last && (last.from === sq || last.to === sq)) cls.push('last');
    if (s1.focus === sq) cls.push('f1', mover === s1 ? 'turn1' : '');
    if (s2 && s2.focus === sq) cls.push('f2', mover === s2 ? 'turn2' : '');
    if (targets.includes(sq)) cls.push(p||sq===epTarget?'capture-target':'target');
    if(mover?.phase!=='pick' && mover?.from===sq) cls.push('selected-origin');
    if (prevBoard && last && last.to === sq && prevBoard[sq] !== p) { cls.push('arrive'); if (prevBoard[sq]) cls.push('burst'); }
    let inner = '';
    if(p)cls.push(sideOf(p)==='w'?'own-white':'own-black');
    if (p) inner = session.collect && sideOf(p) === 'b' ? glyphSvg(GLYPHS.star, 'star') : glyphSvg(GLYPHS[p.toLowerCase()], sideOf(p));
    const active=(mover||s1).focus===sq;
    const state=[session._describe(sq),mover?.phase!=='pick'&&mover?.from===sq?'선택한 말':'',targets.includes(sq)?(p||sq===epTarget?'잡기 가능':'이동 가능'):'',picks.has(sq)?'선택 가능':'',mover?.phase==='target'&&!targets.includes(sq)&&mover.from!==sq?'이동 불가':'',active?'현재 커서':''].filter(Boolean).join(', ');
    if(p&&!(session.collect&&sideOf(p)==='b'))inner+='<span class="piece-side" aria-hidden="true">'+(sideOf(p)==='w'?'흰':'검')+'</span>';
    if(stable){const b=existing[sq];b.className=cls.join(' ');b.tabIndex=active?0:-1;if(b.getAttribute('aria-current')!==String(active))b.setAttribute('aria-current',String(active));if(b.getAttribute('aria-label')!==state)b.setAttribute('aria-label',state);if(b.innerHTML!==inner)b.innerHTML=inner;}
    else html += '<button type="button" class="'+cls.join(' ')+'" data-sq="'+sq+'" tabindex="'+(active?0:-1)+'" aria-current="'+active+'" aria-label="'+esc(state)+'">'+inner+'</button>';
  }
  if(!stable)$('board').innerHTML = html;
  if(hadFocus)focusBoard();
  prevBoard = board.slice();
}

function gameTitle() {
  if (game.kind === 'lesson') return `${session.lesson.title} 배우기`;
  if (game.kind === 'cpu') return `컴퓨터 · ${LEVELS[session.level]}`;
  return `${session.names[0]} 대 ${session.names[1]}`;
}
function renderHud() {
  const st = session.status(), parts = [`<span class="chapter ${game.kind === 'pvp' ? 'plain' : ''}">${esc(gameTitle())}</span>`];
  if (session.collect) {
    const total = (session.lesson.fen.split(' ')[0].match(/p/g) || []).length, left = session.state.board.filter((p) => p === 'p').length;
    parts.push(`<span class="chip goal">별 ${'●'.repeat(total - left)}${'○'.repeat(left)}</span>`);
  } else if (session.state.variant === 'standard') {
    const m = session.material();
    parts.push(`<span class="chip goal">점수 ${m.w} : ${m.b}</span>`);
  }
  const n = session.movesBy('w');
  parts.push(`<span class="chip">${session.moveLimit ? `${n} / ${session.moveLimit}수` : `${n}수`}</span>`);
  if (st.check && !st.over) parts.push('<span class="chip check">체크!</span>');
  $('hud').innerHTML = parts.join('<span class="hud-sep">·</span>');
  const mover = session.currentMover();
  $('status').dataset.turn = mover ? 'p' + mover.no : 'none';
  $('status').dataset.over = st.over ? '1' : '0';
}

// 장 소개: 영화의 여는 자막처럼 잠깐 떴다가 사라진다. 조작과 음성은 막지 않는다.
let introTimer = 0;
function showIntro(cfg) {
  if(motionOff())return;
  const lesson = cfg.kind === 'lesson' ? lessonById(cfg.lesson) : null;
  const en = lesson ? 'LESSON ' + ROMAN[LESSONS.indexOf(lesson)] : cfg.tgame !== undefined ? `GAME ${cfg.tgame + 1} / ${tournament.games.length}` : cfg.kind === 'cpu' ? 'VS COMPUTER' : 'MATCH';
  const ko = lesson ? lesson.title : cfg.kind === 'cpu' ? LEVELS[cfg.level] : `${cfg.names[0]} 대 ${cfg.names[1]}`;
  const body = lesson ? lesson.goal : cfg.kind === 'cpu' ? '내가 흰 말이에요.' : `흰 말 ${cfg.names[0]} · 검은 말 ${cfg.names[1]}`;
  const el = $('intro');
  el.innerHTML = `<div class="lantern">${glyphSvg(lesson ? GLYPHS[lesson.piece] : cfg.tgame !== undefined ? GLYPHS.cup : GLYPHS.k)}</div><div class="intro-en">${en}</div><p class="intro-ko ${cfg.kind === 'pvp' ? 'plain' : ''}">${esc(ko)}</p><p class="intro-body">${esc(body)}</p>`;
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(introTimer);
  introTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
const hideIntro = () => { clearTimeout(introTimer); $('intro').hidden = true; };

// 자리마다 핀 화면·점자 줄을 만들어 미리보기와 닷패드에 낸다
function menuFrame() {
  if(screen==='tutorial'&&tutorial) return tutorial.render(prefs.braille);
  if(screen==='specialPractice'&&specialTutorial)return specialTutorial.render(prefs.braille);
  if(!items.length) return {hex:toDtmsHex(new Uint8Array(PAD_W*PAD_H)),textHex:toHex([]),line:''};
  const it=items[idx], l=lessonById(studyLesson);
  const label=screen==='lessons'?PIECE_EN[LESSONS[idx].piece]:screen==='shape'||screen==='pattern'?PIECE_EN[l.piece]+(screen==='shape'?' shape':' moves'):
    screen==='tsetup'?(idx===0?'players '+setup.count:idx===1?'moves '+(setup.limit||'none'):'start'):it.en;
  const frame=screen==='pattern'?renderLessonPattern(l.piece):renderGlyphFrame(it.glyph);
  const b=menuCells(idx+1,it.short||it.title,label,prefs.braille);return {hex:toDtmsHex(frame),textHex:toHex(b.cells),line:TITLES[screen]+' · '+it.title,code:b.code};
}
function actionFrame() {
  const it=actionItems[actionIdx];
  const b=menuCells(actionIdx+1,it.short||it.title,it.en,prefs.braille);return {hex:toDtmsHex(it.frame||renderGlyphFrame(it.glyph||GLYPHS.lamp)),textHex:toHex(b.cells),line:actionTitle+' · '+it.title,code:b.code};
}
function pushPads() {
  if (!$('assign').hidden) {showAssignment();return;}
  if (!session) {const r=menuFrame();drawPin(1,r);pads.showAll(r.hex,r.textHex);return;}
  const now = Date.now(), shared=session.seats.length===2&&!assigned.length, active=session.currentMover()||session.seats[0];
  for (const seat of session.seats) {
    const r = actionOwner===seat.id?actionFrame():!$('result').hidden?resultFrame(seat):session.render(seat, { tagOnly: now < tagUntil, notice: (notice[seat.id] || 0) > now,brailleMode:prefs.braille,braillePage:braillePages[seat.id]||0 });
    drawPin(seat.no, r);
    const a = assigned.find((x) => x.no === seat.no);
    if (session.seats.length === 2 && a) pads.showTo(a.address, r.hex, r.textHex);
    else if (shared?seat===active:seat.no===1) pads.showAll(r.hex, r.textHex);
  }
}
let pinSignature='';
function buildPins() {
  const seats=session?session.seats:[{no:1}],two=seats.length===2;
  const zoom=!!(session||screen==='tutorial'||screen==='specialPractice'),signature=seats.length+':'+zoom;
  if(signature===pinSignature&&$('pinwrap').innerHTML)return;
  pinSignature=signature;
  const keys = [['BACK','취소 F2','','취소 또는 메뉴'],['UP','↑ F3','','위'],['SELECT','선택 F1','main','선택'],['LEFT','←','','왼쪽'],['DOWN','↓ F4','','아래'],['RIGHT','→','','오른쪽'],['STATUS','현황','','현황'],['GAME_MENU','메뉴','','게임 메뉴'],['BOARD','판 읽기','','판 전체 듣기'],...(zoom?[['ZOOM','판 보기','','4×4, 8×8, 2×2 보기 전환']]:[])];
  const keyButton=(no,[cmd,label,cls,name])=>'<button type="button" class="'+cls+'" data-seat="P'+no+'" data-cmd="'+cmd+'" aria-label="'+(two?no+'P ':'')+'닷패드 '+name+' 키">'+label+'</button>';
  $('pinwrap').innerHTML = seats.map(({no})=>'<div class="pinpad" data-no="'+no+'" role="group" aria-label="'+(two?no+'P ':'')+'닷패드 조작 패널">'+
    '<div class="pin-header"><span class="pin-seat '+(no===1?'seat-white':'seat-black')+'">'+(two?no+'P · '+(no===1?'흰 말':'검은 말'):'닷패드 화면')+'</span><span class="pin-format">60×40</span></div>'+
    '<div class="pin-preview"><canvas id="pin'+no+'" width="'+PAD_W*6+'" height="'+PAD_H*6+'" aria-hidden="true"></canvas></div>'+
    '<div class="pin-info"><div class="line" id="pinLine'+no+'"></div><div class="braille-code" id="pinCode'+no+'" aria-label="20셀 점자 줄의 원문"></div></div>'+
    '<div class="padkeys"><div class="padkeys-main">'+keys.slice(0,6).map(k=>keyButton(no,k)).join('')+'</div><div class="padkeys-extra">'+keys.slice(6).map(k=>keyButton(no,k)).join('')+'</div></div></div>').join('');
}
function drawFrame(cv,hex) {
  const g=cv.getContext('2d'),frame=fromDtmsHex(hex),gap=cv.width/PAD_W;
  g.clearRect(0,0,cv.width,cv.height);
  for(let y=0;y<PAD_H;y++) for(let x=0;x<PAD_W;x++){
    const up=frame[y*PAD_W+x];g.fillStyle=up?'#211d16':'#d9d3c6';
    g.beginPath();g.arc(x*gap+gap/2,y*gap+gap/2,up?gap*.36:gap*.13,0,7);g.fill();
  }
}
function drawPin(no,r) {
  const cv=$('pin'+no);if(!cv||!$('pinwrap').classList.contains('show')) return;
  drawFrame(cv,r.hex);$('pinLine'+no).textContent=(r.line||' ').replace(/^\s*[12]P\s+/,'');$('pinCode'+no).textContent=r.code?'20셀: '+r.code:'';
}
function setPinVisibility(on){
  $('pinwrap').classList.toggle('show', on);
  $('pinToggle').setAttribute('aria-pressed',String(on));
  $('pinToggle').setAttribute('aria-expanded',String(on));
  $('pinToggleLabel').textContent=on?'패널 닫기':'닷패드 화면';
}
function showPins(on) {
  setPinVisibility(on);
  if (on) pushPads();
}

// 판이 끝났을 때: 기록하고 결과 창을 띄운다
function finish(st) {
  resultDone = true;
  let recordOK=true;
  const won = session.won(st);
  if (game.kind === 'lesson' && won) cleared.add(game.lesson);
  if (game.kind === 'cpu' && won) cleared.add('cpu');
  const latestCleared=store.get('dotchess-cleared',[]);
  if(Array.isArray(latestCleared))for(const key of latestCleared)cleared.add(key);
  store.set('dotchess-cleared', [...cleared]);
  if (game.tgame !== undefined) {
    // Never replace a tournament created or finished in a second tab.
    const latest=store.get('dotchess-tournament',null),saved=readSaves().tournament;
    const m = session.material();
    if(latest?.id===game.tid&&latest.games?.[game.tgame]?.result===null&&(saved?.snap??null)===lastSavedSnap){
      record(latest,game.tgame,st.winner||'d',st.reason==='limit'?`${m.w}:${m.b}`:st.reason);
      recordOK=store.set('dotchess-tournament',latest);
      if(recordOK){tournament=latest;removeSave(game,true);}
    }else recordOK=false;
  }else recordOK=removeSave(game,true);
  const solo = session.solo;
  $('resultIcon').innerHTML = glyphSvg(game.tgame !== undefined ? GLYPHS.cup : game.kind === 'lesson' ? GLYPHS[session.lesson.piece] : GLYPHS.k);
  $('resultEn').textContent = !st.winner ? 'DRAW' : solo ? (won ? (game.kind === 'lesson' ? 'CLEAR' : 'VICTORY') : 'TRY AGAIN') : 'VICTORY';
  $('resultTitle').textContent = !st.winner ? '비겼어요' : solo ? (won ? (game.kind === 'lesson' ? '성공!' : '내가 이겼어요!') : (game.kind === 'lesson' ? '막혔어요' : '컴퓨터가 이겼어요')) : `${session.names[st.winner === 'w' ? 0 : 1]} 승리!`;
  const m = session.material();
  $('resultText').textContent = (game.kind === 'lesson' ? `${session.movesBy('w')}수` : st.reason === 'checkmate' ? '체크메이트' : st.reason==='stalemate'?'스테일메이트 · 합법적인 수가 없어요':st.reason==='material'?'무승부 · 체크메이트 불가능':st.reason==='fifty'?'무승부 · 50수 규칙':st.reason==='repetition'?'무승부 · 같은 국면 3회':st.reason === 'limit' ? `수를 다 뒀어요 · 점수 ${m.w} : ${m.b}` : `점수 ${m.w} : ${m.b}`)+(recordOK?'':' · 저장 충돌 또는 저장 공간 오류. 기존 기록을 보존했어요.');
  if(!recordOK)announceNotice('결과를 저장하지 못했어요. 다른 탭이나 저장 공간을 확인해 주세요. 기존 기록은 유지했어요.');
  $('resultTitle').classList.toggle('plain', game.kind === 'pvp');
  $('resultAgain').hidden = game.tgame !== undefined;
  $('resultNext').textContent = game.tgame !== undefined ? '대진표로' : game.kind === 'lesson' && won ? '다음' : game.kind === 'pvp' ? '색 바꿔 한 판 더' : '한 판 더';
  $('result').hidden = false;syncModal();
  resultIdx=resultOptions().length-1;refreshResult(true);
}
// 판이 끝난 뒤 F1·Enter
function resultOptions(){return ['resultMenu','resultAgain','resultNext'].filter(id=>!$(id).hidden);}
function resultFrame(seat){
  const r=session.render(seat),id=resultOptions()[resultIdx],st=session.status();
  const outcome=!st.winner?'draw':st.winner===seat.side?'win':'lose';
  const verb=id==='resultMenu'?'menu':id==='resultAgain'?'retry':'next',ko=id==='resultMenu'?'메뉴':id==='resultAgain'?'다시':'다음';
  const cells=[...BR[outcome],0,...latin(String(resultIdx+1)),0,...(prefs.braille==='korean'?korean(ko):latin(verb))];
  return {...r,textHex:toHex(cells),code:({win:'이김',lose:'짐',draw:'비김'}[outcome])+' '+(resultIdx+1)+' '+(prefs.braille==='korean'?ko:verb),line:r.line+' · '+$(id).textContent};
}
function refreshResult(focus=false){
  const ids=resultOptions(),id=ids[resultIdx];
  for(const opt of ids){$(opt).setAttribute('aria-current',String(opt===id));$(opt).classList.toggle('result-selected',opt===id);}
  const t='결과 메뉴. '+(resultIdx+1)+'번 '+$(id).textContent+'. F1 선택, F2 메뉴.';
  $('resultHelp').textContent=t;if(focus)$(id).focus();pushPads();
}
function chooseResult(){const id=resultOptions()[resultIdx];if(id==='resultMenu')leaveGame();else if(id==='resultAgain')startGame(game);else advance();}
function advance() {
  if (game.tgame !== undefined) { open('tboard'); return; }
  if (game.kind === 'lesson') {
    const i = LESSONS.findIndex((l) => l.id === game.lesson);
    if (!session.won()) startGame(game);
    else if (LESSONS[i + 1]) openStudy(LESSONS[i + 1].id);
    else open('menu');
    return;
  }
  startGame(game.kind === 'pvp' ? { ...game, names: [game.names[1], game.names[0]] } : game);
}
function leaveGame() {
  const target=game?.tgame!==undefined?'tboard':game?.kind==='lesson'?'lessons':'menu';
  if(game&&!resultDone&&!saveCurrent()&&Date.now()>quitArmed){
    quitArmed=Date.now()+4000;setStatus('저장하지 못했어요. 다시 메뉴를 누르면 저장 없이 나가요.');return;
  }
  const kept=game&&!resultDone&&lastSavedSnap===session?.snapshot();
  open(target,kept);
  if(kept){focusMenu();speak('현재 대국을 저장했어요. '+TITLES[target]+'. 패닝으로 고르고 F1. '+itemLabel(items[idx]));}
}

// ---------- 명령 (키보드 · 화면 단추 · 닷패드 키가 모두 여기로) ----------
const previous = cmd => ['LEFT','UP','PREV'].includes(cmd);
const next = cmd => ['RIGHT','DOWN','NEXT'].includes(cmd);
const select = cmd => cmd==='SELECT'||cmd==='MAIN';
function closeActions() { actionOwner=null;actionBack=null; $('actions').hidden=true;syncModal();focusBoard();pushPads(); }
function backAction(){if(actionBack)actionBack();else closeActions();}
function showActions(id) {
  actionOwner=id; actionSeat=id; actionIdx=0; actionTitle='게임 메뉴';actionBack=null;
  actionItems=[
    {en:'resume',title:'계속하기',act:closeActions},
    {en:'view',title:viewLabel(nextView(session.seat(id).view))+'으로',act:()=>{closeActions();session.handle(id,'ZOOM');}},
    {en:'status',title:'현황 듣기',act:()=>{closeActions();session.handle(id,'STATUS');}},
    {en:'board',title:'판 전체 듣기',act:()=>{closeActions();session.handle(id,'BOARD');}},
    {en:'help',title:'게임 방법',act:()=>{closeActions();session.handle(id,'HELP');}},
    ...(session.allowUndo?[{en:'undo',title:'무르기',act:()=>{closeActions();session.handle(id,'UNDO');}}]:[]),
    ...(game.tgame===undefined?[{en:'restart',title:'다시 하기',act:showRestartConfirm}]:[]),
    ...(game.kind==='pvp'&&pads.devices().length>=2?[{en:'assign',title:'촉각 기기 다시 배정',act:()=>{closeActions();openAssign(game,null,true);}}]:[]),
    ...(session.paused&&pads.devices().length>=1?[{en:'share',title:'한 대로 이어하기',act:()=>{closeActions();assigned=[];session.paused=false;setStatus('한 대로 번갈아 이어서 해요.');showPins(true);pushPads();}}]:[]),
    {en:'review',title:'말 모양 다시 보기',act:()=>showReview()},
    {en:'settings',title:'접근성 설정',act:()=>showSettingsAction()},
    {en:'save exit',title:'저장하고 메뉴로',act:()=>{closeActions();leaveGame();}},
  ];
  $('actions').hidden=false;syncModal();refreshActions();
}
function showSubActions(title,list,back,index=0){
  actionTitle=title;actionItems=list;actionBack=back;actionIdx=index;refreshActions();
}
function showRestartConfirm(){
  if(!session||game.tgame!==undefined)return;
  if(!actionOwner)showActions((session.currentMover()||session.seats[0]).id);
  showSubActions('새 판을 시작할까요?',[
    {en:'continue',title:'현재 대국 계속하기',desc:'현재 판을 유지합니다.',act:closeActions},
    {en:'restart',title:'새 판 시작',desc:'현재 대국과 자동 저장을 지우고 처음부터 시작합니다.',act:()=>{
      if(!saveCurrent()){closeActions();setStatus('다른 탭의 저장 내용 또는 저장 공간을 확인해 주세요. 현재 판은 유지했어요.');return;}
      const cfg=game;closeActions();startGame(cfg);
    }}
  ],()=>showActions(actionSeat));
}
function showSettingsAction(){showSubActions('접근성 설정',settingsItems(true),()=>showActions(actionSeat));}
function showGuideAction(){showSubActions('점자 읽는 법',[{en:'guide',title:'설정으로 돌아가기',desc:BRAILLE_GUIDE,act:showSettingsAction}],showSettingsAction);}
function showReview(){
  const seat=session.seat(actionSeat),piece=session.state.board[seat.phase==='pick'?seat.focus:seat.from]?.toLowerCase();
  const index=Math.max(0,LESSONS.findIndex(l=>l.piece===piece));
  showSubActions('말 모양 복습',LESSONS.map(l=>({en:PIECE_EN[l.piece],title:l.title,desc:SHAPE_DESC[l.piece]+'. F1 이동 방향 보기.',frame:renderGlyphFrame(PIECE_SHAPES[l.piece]),act:()=>showReviewMoves(l)})),()=>showActions(actionSeat),index);
}
function showReviewMoves(l){
  showSubActions(l.title+' 이동 방향',[
    {en:'moves',title:'이동 방향 익히기',desc:l.rule+' F1로 모양 목록.',frame:renderLessonPattern(l.piece),act:showReview},
    {en:'resume',title:'대국으로 돌아가기',act:closeActions},
  ],showReview);
}
function refreshActions(rebuild=true,focus=true) {
  $('actionTitle').textContent=actionTitle;
  if(rebuild)$('actionList').innerHTML=actionItems.map((it,i)=>'<button class="btn '+(i===actionIdx?'btn-primary':'')+'" type="button" data-action="'+i+'" aria-current="'+(i===actionIdx)+'">'+esc(it.title)+'</button>').join('');
  for(const el of $('actionList').querySelectorAll?.('[data-action]')||[]){const active=Number(el.dataset.action)===actionIdx;el.classList.toggle('btn-primary',active);el.setAttribute('aria-current',String(active));}
  const it=actionItems[actionIdx];
  const t=actionTitle+'. '+(actionIdx+1)+'번 '+it.title+'. '+(it.desc||'')+' F1 선택, F2 '+(actionBack?'뒤로':'계속하기')+'.';
  $('actionHelp').textContent=t;
  $('actionVisual').hidden=!it.frame;if(it.frame)drawFrame($('actionVisual'),toDtmsHex(it.frame));
  if(focus){const b=$('actionList').querySelector?.('[data-action="'+actionIdx+'"]');b?.focus({preventScroll:true});b?.scrollIntoView({block:'nearest'});}
  setStatus(t,false);speak(t);pushPads();
}
function tutorialCommand(cmd) {
  const special=screen==='specialPractice',active=special?specialTutorial:tutorial;
  const previousStage=active.stage;
  const result=active.handle(cmd==='MAIN'?'SELECT':cmd);
  if(special&&active.stage==='done'){cleared.add('special:'+active.lesson.id);store.set('dotchess-cleared',[...cleared]);}
  if(result==='special-next'){
    const next=SPECIAL_LESSONS[SPECIAL_LESSONS.findIndex(l=>l.id===active.lesson.id)+1];
    if(next)openSpecial(next.id);else open('special');return;
  }
  if(result==='menu'||result==='lessons'||result==='special'){open(result);return;}
  refresh();
  if(['LEFT','RIGHT','UP','DOWN'].includes(cmd)&&previousStage===active.stage&&active.note)speak(active.note);
  else speak((active.note?active.note+' ':'')+active.info.desc);
}
function command(cmd, seatId) {
  wakeAudio(); hideIntro();
  if (!$('assign').hidden) { assignCommand(cmd); return; }
  if(screen==='tutorial'||screen==='specialPractice'){tutorialCommand(cmd==='GAME_MENU'?'BACK':cmd);return;}
  if (screen !== 'play') {
    if (previous(cmd)||next(cmd)) menuMove(cmd);
    else if (select(cmd)) items[idx].act();
    else if (cmd==='BACK'||cmd==='GAME_MENU') { if(PARENT[screen]) open(parentScreen()); else speak('메뉴예요. 패닝으로 고르고 F1.'); }
    else if (cmd==='BOARD'&&screen==='tboard') speak(rankingText());
    else if (['STATUS','HELP','BOARD'].includes(cmd)) {announceNotice(`${TITLES[screen]}. ${items.length}개 가운데 ${idx+1}번. ${itemLabel(items[idx])} 패닝으로 고르고 F1, F2는 뒤로.`); pushPads();}
    return;
  }
  if (Date.now()<tagUntil) return;
  const id=seatId||(session.currentMover()||session.seats[0]).id;
  if(actionOwner){
    if(id!==actionOwner && seatId) return;
    if(previous(cmd)||next(cmd)){actionIdx=(actionIdx+(previous(cmd)?-1:1)+actionItems.length)%actionItems.length;refreshActions();}
    else if(select(cmd)) actionItems[actionIdx].act();
    else if(cmd==='BACK'||cmd==='GAME_MENU') backAction();
    else if(cmd==='STATUS') refreshActions();
    return;
  }
  if(session.status().over) {
    if(previous(cmd)||next(cmd)){resultIdx=(resultIdx+(previous(cmd)?-1:1)+resultOptions().length)%resultOptions().length;refreshResult(true);speak($('resultHelp').textContent);}
    else if(select(cmd)) chooseResult();
    else if(cmd==='BACK'||cmd==='GAME_MENU') leaveGame();
    else {refreshResult();speak($('resultHelp').textContent);}
    return;
  }
  const seat=session.seat(id);
  if((cmd==='GAME_MENU'||(cmd==='BACK'&&seat?.phase==='pick')) && (seat===session.currentMover()||session.paused)) {showActions(id);return;}
  if(cmd==='NEW') { if(game.tgame!==undefined) speak('대회 경기는 다시 시작할 수 없어요.'); else showRestartConfirm(); return; }
  if(prefs.voice==='reader'&&['STATUS','HELP','BOARD'].includes(cmd))$('statusText').textContent='';
  if(prefs.braille==='korean'&&cmd==='STATUS')braillePages[id]=((braillePages[id]||0)+1)%3;else if(cmd!=='HELP'&&cmd!=='BOARD')braillePages[id]=0;
  session.handle(id,cmd==='MAIN'?'SELECT':cmd);
}

const pads = createPads({
  isActive:pageActive,
  onCommand(cmd, address) {
    document.body.classList.add('kbd');
    if (!$('assign').hidden) {command(cmd);return;}
    if (screen === 'play' && session.seats.length === 2 && assigned.length) {
      const a = assigned.find((x) => x.address === address);
      if (a) command(cmd, 'P' + a.no);       // 배정되지 않은 닷패드의 키는 받지 않는다
    } else command(cmd, screen==='play' ? (session.currentMover()||session.seats[0]).id : null);
  },
  onState(state) {
    const on = state === 'connected' || state === 'ready';
    $('dpBtn').dataset.on = on ? '1' : '0';
    $('dpLbl').textContent = on ? '닷패드 연결됨' : state === 'waiting' ? '닷패드 기다리는 중' : '닷패드 연결';
    if (state === 'connected') announceNotice('닷패드가 연결됐어요. 패닝으로 고르고 F1.');
    if (state === 'waiting') announceNotice('Dot Tunes에서 닷패드를 기다리는 중이에요.');
    if (state === 'ready') pushPads();
  },
  onDevices(devs) {
    const signature=devs.map(d=>d.address+':'+d.model).sort().join('|');
    if(signature===deviceSignature)return;deviceSignature=signature;
    if(!$('assign').hidden){
      if(devs.length<2){closeAssign();speak('기기가 빠졌어요. 두 대를 다시 연결해 주세요.');}
      else updateAssignOptions(devs,$('asP1').value,$('asP2').value);
    }
    if (assigned.length && session && session.seats.length===2 && !session.status().over) {
      const allIn=assigned.every(a=>devs.some(d=>d.address===a.address));
      if(!allIn&&!session.paused){
        session.paused=true;
        const gone=assigned.filter(a=>!devs.some(d=>d.address===a.address)).map(a=>a.no+'P').join(', ');
        if(actionOwner)closeActions();
        setStatus('잠깐 멈췄어요. '+gone+' 기기를 기다리는 중이에요. F2로 게임 메뉴.');
      }else if(allIn&&session.paused){
        session.paused=false;
        if(actionOwner)closeActions();
        setStatus('기기가 다시 연결됐어요. 이어서 해요.');
      }
    }
    pushPads();
  },
});

// ---------- 닷패드 배정 창 (틱택토·배틀십과 같은 흐름) ----------
const devLabel = d => (d.alias||d.name||d.address)+(d.model==='monarch'?' (모나크)':'');
let assignBack = null, assignThen = null, assignSnap=null, assignExisting=false;
function updateAssignOptions(devs,p1,p2){
  const opts=devs.map(d=>'<option value="'+esc(d.address)+'">'+esc(devLabel(d))+'</option>').join('');
  $('asP1').innerHTML=opts;$('asP2').innerHTML=opts;
  $('asP1').value=devs.some(d=>d.address===p1)?p1:devs[0].address;
  $('asP2').value=devs.some(d=>d.address===p2)&&p2!==$('asP1').value?p2:devs.find(d=>d.address!==$('asP1').value).address;
}
function openAssign(cfg,snap,existing=false) {
  const devs=pads.devices();
  if(devs.length<2)return;
  updateAssignOptions(devs,assigned[0]?.address,assigned[1]?.address);$('asErr').textContent='';
  assignBack=document.activeElement;assignThen=cfg;assignSnap=snap;assignExisting=existing;$('assign').hidden=false;syncModal();
  announceNotice(devs.length > 2 ? `닷패드가 ${devs.length}대예요. 1P와 2P를 맡을 닷패드를 골라 주세요.` : `1P는 ${devLabel(devs[0])}, 2P는 ${devLabel(devs[1])}. 바꾸려면 1P·2P 바꾸기를 누르세요.`);
  showAssignment();
  setTimeout(() => { try { $('asStart').focus(); } catch (e) {} }, 30);
}
function showAssignment() {
  for(const [no,id] of [[1,'asP1'],[2,'asP2']]){
    const address=$(id).value;
    pads.showTo(address,toDtmsHex(renderGlyphFrame(GLYPHS.two)),toHex(latin('player '+no+ ' f1 start')));
  }
}
function assignCommand(cmd) {
  if(select(cmd)){confirmAssign();return;}
  if(cmd==='BACK'||cmd==='GAME_MENU'){closeAssign();pushPads();return;}
  const a=$('asP1'),b=$('asP2'),devs=pads.devices();
  if(devs.length<2){closeAssign();pushPads();return;}
  if(previous(cmd)||next(cmd)){
    const active=cmd==='UP'||cmd==='DOWN'?b:a,other=active===a?b:a;
    const old=active.value,i=devs.findIndex(d=>d.address===old);
    active.value=devs[(i+(previous(cmd)?-1:1)+devs.length)%devs.length].address;
    if(active.value===other.value) other.value=old;
    announceNotice('1P '+a.selectedOptions[0].text+', 2P '+b.selectedOptions[0].text+'. F1 시작.');
  }
  showAssignment();
}
function closeAssign() { $('assign').hidden = true;syncModal(); try { if (assignBack) assignBack.focus(); } catch (e) {} }
function confirmAssign() {
  const a1 = $('asP1').value, a2 = $('asP2').value;
  if (!a1 || !a2 || a1 === a2 || ![a1,a2].every(a=>pads.devices().some(d=>d.address===a))) { $('asErr').textContent = '1P와 2P에 서로 다른 닷패드를 골라 주세요.'; speak($('asErr').textContent); return; }
  const lab = (a) => { const d = pads.devices().find((x) => x.address === a); return d ? devLabel(d) : a; };
  assigned = [{ no: 1, address: a1, label: lab(a1) }, { no: 2, address: a2, label: lab(a2) }];
  closeAssign();
  if(assignExisting){session.paused=false;setStatus('기기 배정을 바꿨어요. 이어서 해요.');pushPads();}
  else if (assignThen) startGame(assignThen,assignSnap);
}

function syncModal(){$('stage').inert=!$('assign').hidden||!$('actions').hidden||!$('result').hidden;}
function trapTab(e){
  if(e.key!=='Tab')return;
  const dialog=['assign','actions','result'].map($).find(el=>!el.hidden);
  if(!dialog)return;
  const focusable=[...(dialog.querySelectorAll?.('button:not([hidden]):not([disabled]), select:not([hidden]):not([disabled])')||[])];
  if(!focusable.length)return;
  const i=focusable.indexOf(document.activeElement);
  if(i<0||(!e.shiftKey&&i===focusable.length-1)||(e.shiftKey&&i===0)){e.preventDefault();focusable[e.shiftKey?focusable.length-1:0].focus();}
}
document.addEventListener('keydown',trapTab,true);

// ---------- 입력 ----------
$('list').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { wakeAudio(); idx = Number(b.dataset.i); items[idx].act(); } });
$('list').addEventListener('focusin',e=>{const b=e.target.closest('[data-i]');if(!b)return;idx=Number(b.dataset.i);
  for(const el of $('list').querySelectorAll?.('[data-i]')||[]){el.classList.toggle('cursor',el===b);el.setAttribute('aria-current',String(el===b));}
  $('menuTitle').textContent=menuCaption();pushPads();
});
$('setup').addEventListener('input', (e) => { const m = /^name(\d)$/.exec(e.target.id); if (m) setup.names[Number(m[1])] = e.target.value; });
$('primary').addEventListener('click', () => { wakeAudio(); showRestartConfirm(); });
$('menuBtn').addEventListener('click', () => { if (screen === 'play') showActions((session.currentMover()||session.seats[0]).id); else open(parentScreen()); });
$('board').addEventListener('click', (e) => { const b = e.target.closest('[data-sq]'); if (b && session && !actionOwner && $('assign').hidden && $('result').hidden && Date.now() >= tagUntil) { wakeAudio(); hideIntro(); session.point(Number(b.dataset.sq)); } });
$('promotion').addEventListener('click',e=>{
  const seat=session?.currentMover();if(!seat||seat.phase!=='promo'||actionOwner||session.paused)return;
  const b=e.target.closest('[data-promo]');
  if(b){seat.promoIdx=Number(b.dataset.promo);command('SELECT',seat.id);focusBoard();}
  else if(e.target.closest('.promotion-cancel')){command('BACK',seat.id);focusBoard();}
});
$('pinwrap').addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) command(b.dataset.cmd, b.dataset.seat); });
$('actionList').addEventListener('focusin',e=>{const b=e.target.closest('[data-action]');if(b&&Number(b.dataset.action)!==actionIdx){actionIdx=Number(b.dataset.action);refreshActions(false,false);}});
$('actionList').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b){actionIdx=Number(b.dataset.action);actionItems[actionIdx]?.act();}});
$('help').addEventListener('click', () => command('HELP'));
$('read').addEventListener('click', () => command('STATUS'));
$('undo').addEventListener('click', () => command('UNDO'));
$('pinToggle').addEventListener('click', () => showPins(!$('pinwrap').classList.contains('show')));
$('dpBtn').addEventListener('click', async () => { const msg = await pads.connect(); if (msg) { if (screen === 'play') setStatus(msg); else { $('menuTitle').textContent=msg; speak(msg); } } });
$('sound').innerHTML = SVG_VOL;
$('sound').addEventListener('click', () => {
  soundOn = !soundOn; wakeAudio();
  $('sound').setAttribute('aria-pressed', String(soundOn)); $('sound').innerHTML = soundOn ? SVG_VOL : SVG_VOL_OFF;
  $('sound').setAttribute('aria-label', soundOn ? '음성 켜짐, 누르면 끔' : '음성 꺼짐, 누르면 켬');
  if (soundOn) announceNotice('음성을 켰어요.'); else if (window.TW_TTS) window.TW_TTS.stop();
});
$('asSwap').addEventListener('click', () => { const a = $('asP1').value; $('asP1').value = $('asP2').value; $('asP2').value = a; $('asErr').textContent = ''; speak(`1P는 ${$('asP1').selectedOptions[0].text}, 2P는 ${$('asP2').selectedOptions[0].text}.`); showAssignment(); });
$('asCancel').addEventListener('click', ()=>{closeAssign();pushPads();});
$('asP1').addEventListener('change',showAssignment); $('asP2').addEventListener('change',showAssignment);
$('asStart').addEventListener('click', confirmAssign);
$('assign').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { closeAssign(); pushPads(); e.preventDefault(); } else if(/^F[1-4]$/.test(e.key)){e.preventDefault();assignCommand({F1:'SELECT',F2:'BACK',F3:'UP',F4:'DOWN'}[e.key]);} });
$('result').addEventListener('focusin',e=>{const i=resultOptions().indexOf(e.target.id);if(i>=0&&i!==resultIdx){resultIdx=i;refreshResult();}});
$('resultNext').addEventListener('click', advance);
$('resultAgain').addEventListener('click', () => startGame(game));
$('resultMenu').addEventListener('click', leaveGame);

// 키보드는 보조 입력이며 물리 닷패드 기본 6키만으로 진행 가능.
const KEYMAP = { ArrowLeft:'LEFT',ArrowUp:'UP',ArrowRight:'RIGHT',ArrowDown:'DOWN',Enter:'SELECT',' ':'SELECT',
  F1:'SELECT',F2:'BACK',F3:'UP',F4:'DOWN',Escape:'GAME_MENU',Backspace:'BACK',h:'HELP','?':'HELP',s:'STATUS',b:'BOARD',z:'ZOOM',u:'UNDO',n:'NEW',PageUp:'PREV',PageDown:'NEXT' };
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const cmd = KEYMAP[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!cmd) return;
  if(e.repeat && ['SELECT','BACK','GAME_MENU'].includes(cmd)) {e.preventDefault();return;}
  const fkey = /^F\d$/.test(e.key);
  if (e.target.matches && e.target.matches('input') && !fkey) return;       // 이름을 적는 중
  const onControl = e.target.closest && e.target.closest('select, .controls .btn, .assign .btn, .padkeys button, .promotion-cancel');
  if (onControl && !fkey && (e.key==='Enter'||e.key===' '||e.target.closest('select'))) return;   // 단추에 초점이 있으면 그 단추의 기본 동작 (F1~F4 는 언제나 게임 키)
  document.body.classList.add('kbd');
  e.preventDefault();
  command(cmd);
  if(screen==='play'&&['LEFT','RIGHT','UP','DOWN','SELECT','PREV','NEXT'].includes(cmd))focusBoard();
});
document.addEventListener('visibilitychange',()=>{if(pageActive())pushPads();else window.TW_TTS?.stop();});
document.addEventListener('pointerdown', () => document.body.classList.remove('kbd'));

// ---------- 시작 (새 판이 올라와도 하던 판을 이어 감) ----------
function boot(saved = {}) {
  applyPrefs();
  if (saved.setup) setup = saved.setup;
  if (saved.screen === 'play' && saved.snap && saved.game) startGame(saved.game, saved.snap);
  else open(TITLES[saved.screen] && (saved.screen !== 'tboard' || tournament) ? saved.screen : 'menu', true);
  pads.init();
}
const hot = window.claude?.hot;
hot?.snapshot(() => ({ screen, setup, game, snap: screen === 'play' ? session?.snapshot() : null }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
window.getDotpadFrame = () => (session ? (actionOwner?actionFrame().hex:session.render(session.seats[0],{brailleMode:prefs.braille}).hex) : menuFrame().hex); // 다른 닷 게임과 같은 점검용 함수
