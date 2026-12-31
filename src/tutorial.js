// 닷패드로 체스가 처음인 사람을 위한 기본 조작 연습. 실제 대국 규칙 엔진과 분리.
import { sqIndex, sqName, parseFen, legalMoves, makeMove, sideOf } from './chess.js';
import { viewPos, fromViewPos, renderBoardView, toDtmsHex, zoomRegionLabel, nextView, viewLabel, renderGlyphFrame, PIECE_SHAPES } from './tactile.js';
import { coord, latin, toHex, korean } from './braille.js';
const PAWN=sqIndex('e2'),DEST=sqIndex('e4');
const DIRECTIONS={LEFT:[-1,0],RIGHT:[1,0],UP:[0,-1],DOWN:[0,1]};
const STEPS={
  explore:{title:'1. 체스판 탐색',desc:'아래쪽 왼쪽이 a1, 위쪽 왼쪽이 a8이에요. 확대판은 가로 세로 4칸씩 보이고 커서는 네 모서리예요. 현재 e4에 있어요. 두 칸 아래에 있는 e2의 폰을 찾아요. 패닝 좌우, F3 위, F4 아래로 움직여요.',label:'find e2'},
  select:{title:'2. 말 선택하기',desc:'e2 폰에 커서를 놓고 F1로 선택해요.',label:'f1 pick'},
  cancel:{title:'3. 선택 취소하기',desc:'F2를 눌러 폰을 내려놓아요. 왼쪽에 떨어진 두 점이 사라지는 것을 만져 보세요.',label:'f2 cancel'},
  selectAgain:{title:'4. 다시 말 선택',desc:'e2로 돌아가 F1을 눌러요. 네 모서리는 커서, 왼쪽 두 점은 들고 있는 말이에요. 말과 모서리 사이가 비어 있어요.',label:'f1 pick'},
  move:{title:'5. 폰 움직이기',desc:'위쪽 F3을 두 번 눌러 e4로 이동하고 F1로 확정하세요. 네 점으로 표시된 칸이 이동 가능한 곳이에요.',label:'go e4 f1'},
  done:{title:'기본 연습 완료!',desc:'체스판 탐색, 말 선택, 취소, 이동을 익혔어요. F1로 말 모양 배우기, F2로 메뉴.',label:'done f1 learn'},
};
export class Tutorial {
  constructor(){this.stage='explore';this.focus=sqIndex('e4');this.selected=false;this.moved=false;this.note='';this.view='zoom';}
  get info(){return STEPS[this.stage];}
  handle(cmd){
    this.note='';
    if(cmd==='ZOOM'){this.view=nextView(this.view);this.note=viewLabel(this.view);return null;}
    if(this.stage==='done')return cmd==='BACK'?'menu':cmd==='SELECT'?'lessons':null;
    if(DIRECTIONS[cmd]){
      const [dx,dy]=DIRECTIONS[cmd],{col,row}=viewPos('w',this.focus),x=col+dx,y=row+dy;
      if(x<0||x>7||y<0||y>7){this.note='판 끝이에요.';return null;}
      this.focus=fromViewPos('w',x,y);
      this.note=sqName(this.focus)+(this.focus===PAWN?' 폰':' 빈칸');
      if(this.stage==='explore'&&this.focus===PAWN){this.stage='select';this.note='폰을 찾았어요!';}
    }else if(cmd==='SELECT'){
      if(this.stage==='select'||this.stage==='selectAgain'){
        if(this.focus!==PAWN){this.note='e2 폰을 찾아 주세요.';return null;}
        this.selected=true;this.stage=this.stage==='select'?'cancel':'move';this.note='폰을 들었어요.';
      }else if(this.stage==='move'){
        if(this.focus===DEST){this.moved=true;this.selected=false;this.stage='done';this.note='e2에서 e4로 이동했어요!';}
        else this.note='이번 연습은 e4로 이동해요.';
      }else if(this.stage==='cancel')this.note='먼저 F2로 취소해요.';
      else this.note='먼저 e2를 찾아요.';
    }else if(cmd==='BACK'){
      if(this.selected){this.selected=false;this.focus=PAWN;this.stage='selectAgain';this.note='폰을 내려놓았어요.';}
      else return 'menu';
    }
    return null;
  }
  get visual(){
    const board=Array(64).fill(null);board[this.moved?DEST:PAWN]='P';
    return {view:this.view,board,side:'w',focus:this.focus,selected:this.selected?PAWN:-1,targets:this.stage==='move'?[sqIndex('e3'),DEST]:[],myTurn:true};
  }
  render(mode='english'){
    const frame=renderBoardView(this.visual);
    const label=mode==='korean'?({explore:'폰 찾기',select:'선택',cancel:'취소',selectAgain:'다시 선택',move:'이동',done:'완료',pick:'선택',target:'이동',promo:NAMES[PROMOTIONS[this.promo]]}[this.stage]):this.info.label;
    return {hex:toDtmsHex(frame),textHex:toHex([...coord(sqName(this.focus)),0,...(mode==='korean'?korean(label):latin(label))]),line:viewLabel(this.view)+(this.view==='overview'?'':' '+zoomRegionLabel('w',this.focus,this.view))+' · '+sqName(this.focus),code:sqName(this.focus)+' '+label};
  }
}


// 실제 규칙 엔진으로 검증하는 독립 실습. 각 과제는 지정된 합법 수를 직접 둔다.
export const SPECIAL_LESSONS=[
 {id:'check',title:'체크 피하기',en:'check',piece:'k',fen:'k3r3/8/8/8/8/8/8/4K3 w - - 0 1',from:'e1',to:'f1',rule:'상대 룩이 e1 킹을 공격해요. 위협받는 킹은 반드시 안전해져야 해요.',goal:'e1 킹을 f1으로 옮겨 보세요.',result:'체크에서 벗어났어요.'},
 {id:'castleK',title:'킹 쪽 캐슬링',en:'castle king',piece:'k',fen:'4k3/8/8/8/8/8/8/4K2R w K - 0 1',from:'e1',to:'g1',rule:'킹과 룩이 움직인 적 없고 사이가 비며 킹이 체크 상태가 아니며 지나거나 도착하는 칸이 공격받지 않을 때 캐슬링할 수 있어요.',goal:'e1 킹을 g1으로 옮겨 보세요.',result:'킹은 g1, 룩은 자동으로 f1에 왔어요.'},
 {id:'castleQ',title:'퀸 쪽 캐슬링',en:'castle queen',piece:'k',fen:'4k3/8/8/8/8/8/8/R3K3 w Q - 0 1',from:'e1',to:'c1',rule:'반대쪽 룩으로도 캐슬링할 수 있어요. 킹은 두 칸 움직이고 룩은 킹 바로 옆으로 넘어와요.',goal:'e1 킹을 c1으로 옮겨 보세요.',result:'킹은 c1, 룩은 자동으로 d1에 왔어요.'},
 {id:'ep',title:'앙파상',en:'en passant',piece:'p',fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',from:'e5',to:'d6',rule:'검은 폰이 방금 d7에서 d5로 두 칸 왔어요. 바로 다음 수에만 한 칸 온 것처럼 대각선으로 잡을 수 있어요.',goal:'e5 폰을 d6으로 옮겨 보세요. d5 폰을 잡아요.',result:'내 폰은 d6, 상대 d5 폰은 사라졌어요.'},
 {id:'promo',title:'폰 승급',en:'promotion',piece:'p',fen:'7k/P7/8/8/8/8/8/4K3 w - - 0 1',from:'a7',to:'a8',rule:'폰이 반대편 끝줄에 닿으면 퀸, 룩, 비숍, 나이트 중 하나로 바뀌어요.',goal:'a7 폰을 a8으로 옮기고 바꿀 말을 선택하세요.',result:'폰이 선택한 말로 바뀌었어요.'},
 {id:'mate',title:'체크메이트',en:'checkmate',piece:'q',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6',to:'g7',rule:'공격받는 킹이 합법적인 수로 위협에서 벗어날 수 없으면 체크메이트, 공격한 쪽이 이겨요.',goal:'g6 퀸을 g7으로 옮겨 보세요.',result:'상대 킹이 공격받고 피할 수 없어요. 체크메이트, 흰 말 승리!'},
 {id:'stalemate',title:'스테일메이트',en:'stalemate',piece:'q',fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6',to:'f7',rule:'차례인 쪽의 킹이 공격받지 않지만 가능한 수가 하나도 없으면 무승부예요.',goal:'g6 퀸을 f7으로 옮겨 보세요.',result:'상대 킹이 체크는 아니지만 갈 곳이 없어요. 스테일메이트, 무승부!'},
];
const NAMES={p:'폰',r:'룩',n:'나이트',b:'비숍',q:'퀸',k:'킹'};
const PROMOTIONS=['q','r','b','n'];
export class SpecialTutorial{
 constructor(id){
   this.lesson=SPECIAL_LESSONS.find(l=>l.id===id);
   if(!this.lesson)throw new Error('존재하지 않는 특수 규칙');
   this.state=parseFen(this.lesson.fen);
   this.from=sqIndex(this.lesson.from);this.to=sqIndex(this.lesson.to);this.focus=this.from;
   this.stage='pick';this.note='';this.view='zoom';this.promo=0;
 }
 get candidates(){return legalMoves(this.state).filter(m=>m.from===this.from);}
 get info(){
   const l=this.lesson;
   if(this.stage==='done')return {title:l.title+' 완료!',desc:l.result+' F1로 다음 연습, F2로 목록.',label:'done'};
   if(this.stage==='promo')return {title:'바꿀 말: '+NAMES[PROMOTIONS[this.promo]],desc:'패닝 또는 F3/F4로 퀸, 룩, 비숍, 나이트를 고르고 F1로 확정하세요. F2는 취소.',label:'choose '+PROMOTIONS[this.promo]};
   return {title:l.title,desc:(this.stage==='pick'?l.rule+' '+l.goal+' 현재 '+l.from+'을 탐색하고 F1로 들어요.':l.goal+' 지정한 칸까지 방향키로 이동하고 F1을 눌러요.'),label:this.stage==='pick'?'pick '+l.from:'go '+l.to};
 }
 handle(cmd){
   this.note='';
   if(cmd==='ZOOM'){this.view=nextView(this.view);this.note=viewLabel(this.view);return null;}
   if(this.stage==='done')return cmd==='BACK'?'special':cmd==='SELECT'?'special-next':null;
   if(this.stage==='promo'&&DIRECTIONS[cmd]){
     this.promo=(this.promo+(['LEFT','UP'].includes(cmd)?3:1))%4;
     this.note=NAMES[PROMOTIONS[this.promo]];return null;
   }
   if(DIRECTIONS[cmd]){
     const [dx,dy]=DIRECTIONS[cmd],{col,row}=viewPos('w',this.focus),x=col+dx,y=row+dy;
     if(x<0||x>7||y<0||y>7){this.note='판 끝이에요.';return null;}
     this.focus=fromViewPos('w',x,y);
     const p=this.state.board[this.focus];
     this.note=sqName(this.focus)+' '+(p?(sideOf(p)==='w'?'내 ':'상대 ')+NAMES[p.toLowerCase()]:'빈칸');
     if(this.stage==='target')this.note+=this.candidates.some(m=>m.to===this.focus)?', 이동 가능.':', 이동 불가.';
   }else if(cmd==='SELECT'){
     if(this.stage==='pick'){
       if(this.focus!==this.from){this.note=this.lesson.from+'의 말을 찾아 주세요.';return null;}
       this.stage='target';this.note='말을 들었어요.';
     }else if(this.stage==='target'){
       const options=this.candidates.filter(m=>m.to===this.focus);
       if(this.focus!==this.to||!options.length){this.note=this.lesson.to+'으로 이동하는 연습이에요.';return null;}
       if(options[0].promo){this.stage='promo';this.promo=0;return null;}
       this.apply(options[0]);
     }else if(this.stage==='promo'){
       const m=this.candidates.find(m=>m.to===this.to&&m.promo===PROMOTIONS[this.promo]);
       if(m)this.apply(m);
     }
   }else if(cmd==='BACK'){
     if(this.stage==='promo'){this.stage='target';this.note='승급 선택을 취소했어요.';}
     else if(this.stage==='target'){this.stage='pick';this.focus=this.from;this.note='말을 내려놓았어요.';}
     else return 'special';
   }
   return null;
 }
 apply(move){this.state=makeMove(this.state,move);this.stage='done';this.note=move.promo?NAMES[move.promo]+'으로 승급했어요.':this.lesson.result;}
 get visual(){
   const moving=this.stage==='target';
   return {view:this.view,board:this.state.board,side:'w',focus:this.focus,selected:moving?this.from:-1,targets:moving?[...new Set(this.candidates.map(m=>m.to))]:[],myTurn:this.stage!=='done'};
 }
 render(mode='english'){
   const frame=this.stage==='promo'?renderGlyphFrame(PIECE_SHAPES[PROMOTIONS[this.promo]]):renderBoardView(this.visual);
   const label=mode==='korean'?({explore:'폰 찾기',select:'선택',cancel:'취소',selectAgain:'다시 선택',move:'이동',done:'완료',pick:'선택',target:'이동',promo:NAMES[PROMOTIONS[this.promo]]}[this.stage]):this.info.label;
    return {hex:toDtmsHex(frame),textHex:toHex([...coord(sqName(this.focus)),0,...(mode==='korean'?korean(label):latin(label))]),line:viewLabel(this.view)+(this.view==='overview'?'':' '+zoomRegionLabel('w',this.focus,this.view))+' · '+sqName(this.focus),code:sqName(this.focus)+' '+label};
 }
}
