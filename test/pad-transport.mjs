// Dot Tunes transport and device-size contract, without physical hardware.
import assert from 'node:assert/strict';
import {createPads} from '../src/pad.js';
import {renderFrame,toDtmsHex} from '../src/tactile.js';
import {parseFen} from '../src/chess.js';
import {toHex,latin} from '../src/braille.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dot={address:'dot',graphicCols:30,graphicLines:10,brailleCells:20};
const monarch={address:'mon',model:'monarch',graphicCols:48,graphicLines:10,brailleCells:0};
let devs=[dot,monarch],source,active=true,frames=[],received=[],fail=1;
globalThis.location={href:'https://mock.test/'};
globalThis.EventSource=class{constructor(){source=this;this.readyState=1;this.callbacks={};}addEventListener(t,f){this.callbacks[t]=f;}emit(t,d){this.callbacks[t]({data:JSON.stringify(d)});}close(){this.readyState=2;}};
globalThis.fetch=async(url,init)=>{
 if(url.endsWith('/send')){const body=JSON.parse(init.body);frames.push(body);if(body.TARGETS[0]==='dot'&&fail-- >0)return {ok:false};return {ok:true};}
 return {ok:true,json:async()=>({app:'dot-tunes',devices:devs})};
};
const p=createPads({isActive:()=>active,onCommand:(cmd,address)=>received.push([cmd,address]),onState(){},onDevices(){}});
try {
 await p.init();await wait(20);
 const hex=toDtmsHex(renderFrame({board:parseFen().board,side:'w',focus:48,myTurn:true})),line=toHex(latin('my a2 wp pick z'));
 p.showAll(hex,line);await wait(280);
 assert.equal(frames.filter(f=>f.TARGETS[0]==='dot').length,2);
 assert.ok(frames.filter(f=>f.TARGETS[0]==='dot').every(f=>f.GRAPHIC_HEX===hex&&f.TEXT_HEX===line));
 assert.ok(frames.filter(f=>f.TARGETS[0]==='mon').every(f=>f.GRAPHIC_HEX.length===960&&f.TEXT_HEX==='0'.repeat(40)));
 const m=frames.find(f=>f.TARGETS[0]==='mon').GRAPHIC_HEX;
 // Monarch rows are 48 cells wide; the initial 30 cells of each row match DotPad exactly.
 for(let i=0;i<10;i++)assert.equal(m.slice(i*96,i*96+60),hex.slice(i*60,i*60+60));
 assert.ok(Array.from({length:10},(_,i)=>m.slice(i*96+60,(i+1)*96)).join('').includes('1')||/[2-9a-f]/i.test(Array.from({length:10},(_,i)=>m.slice(i*96+60,(i+1)*96)).join('')));
 source.emit('key',{address:'dot',keyCode:'KeyRaw1'});
 source.emit('key',{address:'disconnected',keyCode:'KeyFunction1'});
 source.emit('key',{address:'mon',keyCode:'PanningLeft',monarchKey:'RIGHT_PAD_DOWN'});
 source.emit('key',{address:'mon',keyCode:'MonarchKey',detail:'SPACE'});
 source.emit('key',{address:'mon',keyCode:'MonarchKey',detail:'PLUS'});
 assert.deepEqual(received,[['DOWN','mon'],['SELECT','mon'],['ZOOM','mon']]);
 active=false;const count=frames.length;source.emit('key',{address:'dot',keyCode:'KeyFunction1'});p.showAll(hex,line);await wait(20);assert.equal(frames.length,count);assert.equal(received.length,3);active=true;
 devs=[dot];source.emit('devices',{devices:devs});await wait(10);
 devs=[dot,monarch];source.emit('devices',{devices:devs});await wait(20);
 assert.ok(frames.length>count);assert.equal(frames.at(-1).TARGETS[0],'mon');assert.equal(frames.at(-1).GRAPHIC_HEX.length,960);
 console.log('PASS: HTTP 전송 실패 재시도, Monarch 96×40 좌측 판/우측 점자, 키 필터, 숨은 탭, 재연결 재송신');process.exit(0);
}catch(e){console.error(e);process.exit(1);}
