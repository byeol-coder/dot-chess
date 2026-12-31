// DOM 최소 스텁 + Dot Tunes SSE/HTTP 가상 연결: 실제 장치 없이 앱의 키 이벤트 흐름 검증.
import assert from 'node:assert/strict';
class Element {
  constructor(){this.hidden=false;this.dataset={};this.children=[];this.value='';this.width=360;this.height=240;this.textContent='';this.selectedOptions=[{text:'Mock'}];this.attrs={};this.classes=new Set();this.classList={add:(v)=>this.classes.add(v),remove:v=>this.classes.delete(v),contains:v=>this.classes.has(v),toggle:(v,b)=>b?this.classes.add(v):this.classes.delete(v)};}
  set innerHTML(v){this.html=v;}get innerHTML(){return this.html||'';}
  setAttribute(k,v){this.attrs[k]=v;} getAttribute(k){return this.attrs[k];}
  getContext(){return new Proxy({}, {get:(o,k)=>o[k]||(()=>{})});}
  addEventListener(){} scrollIntoView(){} focus(){} matches(){return false;} closest(){return null;}
}
const elements=new Map();
const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
for(const id of ['assign','actions','result','intro'])get(id).hidden=true;
globalThis.document={getElementById:get,body:new Element(),addEventListener(){}};
globalThis.window={TW_TTS:{speak(){},stop(){}}};
globalThis.location={href:'https://mock.test/',search:''};
const disk=new Map();
globalThis.localStorage={getItem:k=>disk.get(k)??null,setItem(k,v){disk.set(k,v);}};
const saves=()=>JSON.parse(disk.get('dotchess-saves-v1')||'{}');
globalThis.matchMedia=()=>({matches:true});
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const mixed=process.env.MONARCH==='1';
let source,devices=[{address:'p1',name:'Mock 1',graphicCols:30,graphicLines:10,brailleCells:20}],frames=[];
globalThis.EventSource=class {constructor(){source=this;this.readyState=1;this.callbacks={};}addEventListener(t,fn){this.callbacks[t]=fn;}close(){this.readyState=2;}emit(t,data){this.callbacks[t]?.({data:JSON.stringify(data)});}};
globalThis.fetch=async(url,init)=>{
 if(url.endsWith('/send'))frames.push(JSON.parse(init.body));
 return {ok:true,json:async()=>url.endsWith('/connect')?{app:'dot-tunes',devices}:{} };
};
await import('../src/app.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 await wait(100);
 assert.equal(get('dpLbl').textContent,'닷패드 연결됨');
 const key=async(keyCode,address='p1')=>{const k={keyCode,address,detail:''};if(mixed&&address==='p2'){const dirs={KeyFunction3:'UP',KeyFunction4:'DOWN',PanningLeft:'LEFT',PanningRight:'RIGHT'};if(dirs[keyCode])k.monarchKey='LEFT_PAD_'+dirs[keyCode];if(keyCode==='KeyFunction1'){k.keyCode='MonarchKey';k.detail='SPACE';}}source.emit('key',k);await wait(5);};
 const title=()=>get('menuTitle').textContent;
 const status=()=>get('statusText').textContent;
 await key('KeyFunction1');assert.match(title(),/기본 연습/);
 assert.equal(get('practiceArena').hidden,false);assert.equal(get('lessonVisual').hidden,true);
 assert.equal((get('practiceBoard').innerHTML.match(/data-practice-sq=/g)||[]).length,64);
 assert.match(get('practicePosition').textContent,/e4 · 빈칸/);
 await key('KeyFunction4');assert.match(get('practicePosition').textContent,/e3 · 빈칸/);
 await key('KeyFunction4');assert.match(get('practicePosition').textContent,/e2 · 흰 폰/);
 for(const k of ['KeyFunction1','KeyFunction2','KeyFunction1','KeyFunction3','KeyFunction3','KeyFunction1'])await key(k);
 assert.match(get('practicePosition').textContent,/e4 · 흰 폰/);
 assert.equal((get('practiceProgress').innerHTML.match(/class="done"/g)||[]).length,5);
 assert.match(get('list').innerHTML,/기본 연습 완료/);
 await key('KeyFunction1');assert.match(title(),/말 배우기/);
 await key('PanningRight');await key('KeyFunction1');assert.match(title(),/말 모양 익히기/);
 const shape=window.getDotpadFrame();await key('KeyFunction1');assert.match(title(),/이동 방향 익히기/);
 assert.notEqual(window.getDotpadFrame(),shape);
 await key('KeyFunction1');assert.match(status(),/룩 배우기/);
 await key('KeyFunction1');for(let i=0;i<4;i++)await key('KeyFunction3');await key('KeyFunction1');assert.match(status(),/룩 a1에서 a5/);
 await key('KeyFunction2');assert.equal(get('actions').hidden,false);
 await key('PanningRight');await key('KeyFunction1');assert.match(status(),/전체판/);const overview=window.getDotpadFrame();
 await key('KeyFunction2');await key('PanningRight');await key('KeyFunction1');assert.match(status(),/초확대판/);assert.notEqual(window.getDotpadFrame(),overview);
 await key('KeyFunction2');await key('PanningRight');await key('KeyFunction1');assert.match(status(),/4×4 확대판/);
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');assert.match(title(),/말 배우기/);
 await key('KeyFunction2');await key('PanningRight');await key('PanningRight');await key('KeyFunction1');await key('KeyFunction1');
 assert.match(status(),/컴퓨터와 한 판/);
 for(let i=0;i<4;i++)await key('PanningRight');await key('KeyFunction1');
 await key('KeyFunction3');await key('KeyFunction3');await key('KeyFunction1');assert.match(status(),/폰 e2에서 e4/);
 console.log('PASS: 1대 가상 장치 키만으로 기본 연습 완료 → 룩 외형/이동판 → 룩 별 잡기 → F2 메뉴 → CPU e2~e4');
 const savedCPU=saves().cpu;assert.ok(savedCPU);assert.equal(savedCPU.moves,2);
 assert.equal(get('pinwrap').classList.contains('show'),false);
 await key('KeyFunction2');for(let i=0;i<6;i++)await key('PanningRight');await key('KeyFunction1');
 assert.match(get('actionTitle').textContent,/새 판을 시작/);assert.equal(saves().cpu.snap,savedCPU.snap);
 await key('KeyFunction1');assert.equal(get('actions').hidden,true);assert.equal(saves().cpu.snap,savedCPU.snap);
 console.log('PASS: 다시 하기 확인, 기본 닫힌 미리보기, 기존 저장 판 유지');
 await key('KeyFunction2');for(let i=0;i<3;i++)await key('PanningLeft');await key('KeyFunction1');assert.match(get('actionTitle').textContent,/말 모양 복습/);
 const reviewFrame=window.getDotpadFrame();await key('PanningRight');assert.notEqual(window.getDotpadFrame(),reviewFrame);
 await key('KeyFunction1');assert.match(get('actionTitle').textContent,/이동 방향/);
 await key('KeyFunction2');await key('KeyFunction2');await key('KeyFunction2');
 assert.equal(saves().cpu.snap,savedCPU.snap);
 await key('KeyFunction2');await key('PanningLeft');await key('PanningLeft');await key('KeyFunction1');assert.match(get('actionTitle').textContent,/접근성 설정/);
 await key('KeyFunction1');assert.ok(document.body.classList.contains('high-contrast'));
 for(let i=0;i<5;i++)await key('PanningRight');await key('KeyFunction1');assert.equal(JSON.parse(disk.get('dotchess-accessibility-v1')).braille,'korean');
 await key('KeyFunction2');await key('KeyFunction2');assert.equal(saves().cpu.snap,savedCPU.snap);
 console.log('PASS: 대국 중 말 모양 복습·이동 지도·설정 변경 후 동일 저장 국면');
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');
 assert.match(get('list').innerHTML,/저장된 대국 이어하기/);
 // 메뉴에서 가장 최근 저장판을 F1로 복구, 동일 FEN 및 핀 상태.
 await key('PanningLeft');await key('KeyFunction1');assert.match(title(),/저장된 대국/);
 await key('KeyFunction1');assert.match(status(),/저장된 판을 불러왔어요/);
 assert.equal(JSON.parse(saves().cpu.snap).fen,JSON.parse(savedCPU.snap).fen);
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');
 // 기존 CPU 판을 덮어쓰지 않고 새 판 확인 화면 취소
 await key('PanningRight');await key('PanningRight');await key('KeyFunction1');await key('KeyFunction1');
 assert.match(title(),/새 판 시작/);assert.match(get('list').innerHTML,/저장된 판 이어하기/);
 await key('KeyFunction2');await key('KeyFunction2');
 assert.equal(JSON.parse(saves().cpu.snap).fen,JSON.parse(savedCPU.snap).fen);
 // 특수 규칙은 독립적인 실습, 기존 CPU 저장을 건드리지 않는다
 for(let i=0;i<5;i++)await key('PanningRight');await key('KeyFunction1');
 assert.match(title(),/특수 규칙 배우기/);await key('KeyFunction1');assert.match(title(),/특수 규칙 연습/);
 for(const k of ['KeyFunction1','PanningRight','KeyFunction1'])await key(k);
 assert.match(get('list').innerHTML,/체크 피하기 완료/);
 await key('KeyFunction1');assert.match(get('list').innerHTML,/킹 쪽 캐슬링/);
 for(const k of ['KeyFunction1','PanningRight','PanningRight','KeyFunction1'])await key(k);
 assert.match(get('list').innerHTML,/킹 쪽 캐슬링 완료/);
 await key('KeyFunction2');await key('KeyFunction2');
 assert.equal(JSON.parse(saves().cpu.snap).fen,JSON.parse(savedCPU.snap).fen);
 console.log('PASS: 자동 저장, 이어하기, 기존 저장 덮어쓰기 방지, 특수 규칙 체크·캐슬링 키 실습');
 devices.push(mixed?{address:'p2',name:'Mock Monarch',model:'monarch',graphicCols:48,graphicLines:10,brailleCells:0}:{address:'p2',name:'Mock 2',graphicCols:30,graphicLines:10,brailleCells:20});
 source.emit('devices',{devices});await wait(10);
 for(let i=0;i<3;i++)await key('PanningRight');
 await key('KeyFunction1');assert.equal(get('assign').hidden,false);
 await key('KeyFunction1');await wait(2350);
 assert.match(status(),/1P 차례/);
 await key('KeyFunction1','p1');await key('KeyFunction3','p1');await key('KeyFunction1','p1');
 assert.match(status(),/1P, 폰 a2에서 a3.*2P 차례/);
 await key('KeyFunction1','p2');await key('KeyFunction3','p2');await key('KeyFunction1','p2');
 assert.match(status(),/2P, 폰 h7에서 h6.*1P 차례/);
 assert.ok(frames.some(f=>f.TARGETS?.includes('p1'))&&frames.some(f=>f.TARGETS?.includes('p2')));
 assert.ok(frames.every(f=>f.GRAPHIC_HEX.length===(mixed&&f.TARGETS?.includes('p2')?960:600)&&f.TEXT_HEX.length===40));
 assert.ok(frames.every(f=>f.TARGETS?.length===1));
 console.log('PASS: '+(mixed?'DotPad + Monarch 혼합 600/960 hex':'DotPad 2대 600 hex')+' · 독립 입력·개별 송신');
 const savedPVP=saves().pvp;assert.equal(savedPVP.moves,2);assert.equal(JSON.parse(savedPVP.snap).fen.split(' ')[1],'w');
 // 기기 연결 해제 중에는 수를 두거나 무를 수 없고 복귀 시 원래 판을 유지한다.
 const second=devices.pop();source.emit('devices',{devices});await wait(30);assert.match(status(),/잠깐 멈췄어요/);
 await key('KeyFunction1','p1');assert.equal(JSON.parse(saves().pvp.snap).fen,JSON.parse(savedPVP.snap).fen);
 devices.push(second);source.emit('devices',{devices});await wait(30);assert.match(status(),/다시 연결/);
 assert.equal(JSON.parse(saves().pvp.snap).fen,JSON.parse(savedPVP.snap).fen);
 document.visibilityState='hidden';const count=frames.length;await key('KeyFunction1','p1');assert.equal(frames.length,count);document.visibilityState='visible';
 console.log('PASS: 기기 이탈·멈춤·복귀, 숨은 탭의 키/출력 무시');
 // 새 모듈 인스턴스/DOM으로 페이지 재시작을 모사, 저장소는 그대로 유지
 elements.clear();for(const id of ['assign','actions','result','intro'])get(id).hidden=true;
 await import('../src/app.js?reload=1');await wait(120);
 assert.match(get('list').innerHTML,/저장된 대국 이어하기/);
 await key('PanningLeft');await key('KeyFunction1');await key('KeyFunction1');
 assert.equal(get('assign').hidden,false);await key('KeyFunction1');await wait(2350);
 assert.match(status(),/저장된 판을 불러왔어요/);
 assert.equal(JSON.parse(saves().pvp.snap).fen,JSON.parse(savedPVP.snap).fen);
 assert.equal(JSON.parse(saves().cpu.snap).fen,JSON.parse(savedCPU.snap).fen);
 console.log('PASS: 페이지 재시작 후 2대 재배정·대국 복구·CPU 판 별도 보존');
 // 대회는 일반 2인전과 다른 슬롯을 사용하고 중단 후 경기 그대로 이어간다.
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');
 for(let i=0;i<4;i++)await key('PanningRight');await key('KeyFunction1');
 assert.match(title(),/대회 준비/);
 await key('PanningRight');await key('PanningRight');await key('KeyFunction1');
 assert.match(title(),/대회/);await key('KeyFunction1');await wait(2350);
 await key('KeyFunction1','p1');await key('KeyFunction3','p1');await key('KeyFunction1','p1');
 const tour=saves().tournament;assert.equal(tour.moves,1);assert.ok(tour.cfg.tid);assert.equal(tour.cfg.allowUndo,false);
 await key('KeyFunction2','p2');await key('PanningLeft','p2');await key('KeyFunction1','p2');
 assert.match(title(),/대회/);assert.match(get('list').innerHTML,/이어서 두기/);
 await key('KeyFunction1');await wait(2350);assert.match(status(),/저장된 판을 불러왔어요/);
 assert.equal(JSON.parse(saves().tournament.snap).fen,JSON.parse(tour.snap).fen);
 assert.equal(JSON.parse(saves().pvp.snap).fen,JSON.parse(savedPVP.snap).fen);
 console.log('PASS: 대회 중단 후 같은 경기와 차례 복구, 일반 2인전 별도 저장');

 process.exit(0);
}catch(e){console.error(e);process.exit(1);}
