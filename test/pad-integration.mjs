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
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.matchMedia=()=>({matches:true});
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
let source,devices=[{address:'p1',name:'Mock 1',graphicCols:30,graphicLines:10,brailleCells:20}],frames=[];
globalThis.EventSource=class {constructor(){source=this;this.readyState=1;this.callbacks={};}addEventListener(t,fn){this.callbacks[t]=fn;}close(){this.readyState=2;}emit(t,data){this.callbacks[t]?.({data:JSON.stringify(data)});}};
globalThis.fetch=async(url,init)=>({ok:true,json:async()=>{
 if(url.endsWith('/connect'))return {app:'dot-tunes',devices};
 if(url.endsWith('/send')){frames.push(JSON.parse(init.body));return {};}
 return {};
}});
await import('../src/app.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 await wait(100);
 assert.equal(get('dpLbl').textContent,'닷패드 연결됨');
 const key=async(keyCode,address='p1')=>{source.emit('key',{keyCode,address,detail:''});await wait(5);};
 const title=()=>get('menuTitle').textContent;
 const status=()=>get('statusText').textContent;
 await key('KeyFunction1');assert.match(title(),/기본 연습/);
 for(const k of ['PanningRight','KeyFunction4','KeyFunction4','KeyFunction1','KeyFunction2','KeyFunction1','KeyFunction3','KeyFunction3','KeyFunction1'])await key(k);
 assert.match(get('list').innerHTML,/기본 연습 완료/);
 await key('KeyFunction1');assert.match(title(),/말 배우기/);
 await key('PanningRight');await key('KeyFunction1');assert.match(title(),/말 모양 익히기/);
 const shape=window.getDotpadFrame();await key('KeyFunction1');assert.match(title(),/이동 방향 익히기/);
 assert.notEqual(window.getDotpadFrame(),shape);
 await key('KeyFunction1');assert.match(status(),/룩 배우기/);
 await key('KeyFunction1');for(let i=0;i<4;i++)await key('KeyFunction3');await key('KeyFunction1');assert.match(status(),/룩 a1에서 a5/);
 await key('KeyFunction2');assert.equal(get('actions').hidden,false);
 await key('PanningRight');await key('KeyFunction1');assert.match(status(),/전체판/);const overview=window.getDotpadFrame();
 await key('KeyFunction2');await key('PanningRight');await key('KeyFunction1');assert.match(status(),/확대판/);assert.notEqual(window.getDotpadFrame(),overview);
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');assert.match(title(),/말 배우기/);
 await key('KeyFunction2');await key('PanningRight');await key('PanningRight');await key('KeyFunction1');await key('KeyFunction1');
 assert.match(status(),/컴퓨터와 한 판/);
 for(let i=0;i<4;i++)await key('PanningRight');await key('KeyFunction1');
 await key('KeyFunction3');await key('KeyFunction3');await key('KeyFunction1');assert.match(status(),/폰 e2에서 e4/);
 console.log('PASS: 1대 가상 장치 키만으로 기본 연습 완료 → 룩 외형/이동판 → 룩 별 잡기 → F2 메뉴 → CPU e2~e4');
 await key('KeyFunction2');await key('PanningLeft');await key('KeyFunction1');
 devices.push({address:'p2',name:'Mock 2',graphicCols:30,graphicLines:10,brailleCells:20});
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
 assert.ok(frames.every(f=>f.GRAPHIC_HEX.length===600&&f.TEXT_HEX.length===40));
 console.log('PASS: 2대 가상 장치 F1 배정·흑백 독립 입력·개별 600/40 hex 송신');
 process.exit(0);
}catch(e){console.error(e);process.exit(1);}
