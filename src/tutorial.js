// 닷패드로 체스가 처음인 사람을 위한 기본 조작 연습. 실제 대국 규칙 엔진과 분리.
import { sqIndex, sqName } from './chess.js';
import { viewPos, fromViewPos, renderBoardView, toDtmsHex, zoomRegionLabel } from './tactile.js';
import { coord, latin, toHex } from './braille.js';
const PAWN=sqIndex('e2'),DEST=sqIndex('e4');
const DIRECTIONS={LEFT:[-1,0],RIGHT:[1,0],UP:[0,-1],DOWN:[0,1]};
const STEPS={
  explore:{title:'1. 체스판 탐색',desc:'아래쪽 왼쪽이 a1, 위쪽 왼쪽이 a8이에요. 확대판은 4칸씩 보이고 커서는 네 모서리예요. 패닝 좌우, F3 위, F4 아래로 e2의 폰을 찾아요.',label:'find e2'},
  select:{title:'2. 말 선택하기',desc:'e2 폰에 커서를 놓고 F1로 선택해요.',label:'f1 pick'},
  cancel:{title:'3. 선택 취소하기',desc:'F2를 눌러 폰을 내려놓아요. 왼쪽에 떨어진 두 점이 사라지는 것을 만져 보세요.',label:'f2 cancel'},
  selectAgain:{title:'4. 다시 말 선택',desc:'e2로 돌아가 F1을 눌러요. 네 모서리는 커서, 왼쪽 두 점은 들고 있는 말이에요. 말과 모서리 사이가 비어 있어요.',label:'f1 pick'},
  move:{title:'5. 폰 움직이기',desc:'위쪽 F3을 두 번 눌러 e4로 이동하고 F1로 확정하세요. 네 점으로 표시된 칸이 이동 가능한 곳이에요.',label:'go e4 f1'},
  done:{title:'기본 연습 완료!',desc:'체스판 탐색, 말 선택, 취소, 이동을 익혔어요. F1로 말 모양 배우기, F2로 메뉴.',label:'done f1 learn'},
};
export class Tutorial {
  constructor(){this.stage='explore';this.focus=sqIndex('d4');this.selected=false;this.moved=false;this.note='';this.view='zoom';}
  get info(){return STEPS[this.stage];}
  handle(cmd){
    this.note='';
    if(cmd==='ZOOM'){this.view=this.view==='zoom'?'overview':'zoom';this.note=this.view==='zoom'?'확대판':'전체판';return null;}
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
  render(){
    const board=Array(64).fill(null);board[this.moved?DEST:PAWN]='P';
    const targets=this.stage==='move'?[sqIndex('e3'),DEST]:[];
    const frame=renderBoardView({view:this.view,board,side:'w',focus:this.focus,selected:this.selected?PAWN:-1,targets,myTurn:true});
    return {hex:toDtmsHex(frame),textHex:toHex([...coord(sqName(this.focus)),0,...latin(this.info.label)]),line:(this.view==='overview'?'전체판':'확대판 '+zoomRegionLabel('w',this.focus))+' · '+sqName(this.focus)+' · '+this.info.title};
  }
}
