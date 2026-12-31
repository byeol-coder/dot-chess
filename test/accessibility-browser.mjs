// Chromium keyboard-only regression: no physical hardware or screen reader audio claimed.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const html=fs.readFileSync(new URL('../index.html',import.meta.url));
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1363,height:936}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/tts.js',r=>r.fulfill({contentType:'application/javascript',body:'window.speechLog=[];window.TW_TTS={speak(t){speechLog.push(t)},stop(){}}'}));
 await page.route('https://tactileworlds.com/**',r=>r.abort());
 await page.route('**/DotPadSDK-3.0.5.js',r=>r.abort());
 await page.route('http://127.0.0.1:8291/**',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);
 const key=async(key,n=1)=>{for(let i=0;i<n;i++)await page.keyboard.press(key);};
 const active=()=>page.evaluate(()=>({sq:document.activeElement?.dataset.sq,action:document.activeElement?.dataset.action,id:document.activeElement?.id,i:document.activeElement?.dataset.i}));
 const status=()=>page.locator('#statusText').textContent();
 const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dotchess-saves-v1')||'{}'));
 // Main menu must fit a short desktop window and a regular phone, without
 // reducing large-text mode or hiding entries. Test exact focus geometry.
 for(const viewport of [{width:1415,height:605},{width:1106,height:605},{width:1280,height:720},{width:390,height:844}]){
   await page.setViewportSize(viewport);
   await page.evaluate(()=>document.fonts.ready);
   const m=await page.evaluate(()=>{
     const menu=document.getElementById('scene-menu'),bounds=menu.getBoundingClientRect();
     const art=getComputedStyle(document.getElementById('castle'));
     const cards=[...document.querySelectorAll('#list .node')].map(el=>el.getBoundingClientRect());
     return {all:cards.every(r=>r.top>=bounds.top&&r.bottom<=bounds.bottom&&r.left>=bounds.left&&r.right<=bounds.right),count:cards.length,scroll:menu.scrollHeight-menu.clientHeight,artPosition:art.position,artPointer:art.pointerEvents};
   });
   assert.equal(m.count,7);assert.ok(m.all&&m.scroll<=1,JSON.stringify({viewport,...m}));assert.equal(m.artPosition,'absolute');assert.equal(m.artPointer,'none');
 }
 await page.setViewportSize({width:1363,height:936});
 await key('F4');assert.equal((await active()).i,'2');await key('F3');assert.equal((await active()).i,'0');
 await key('ArrowRight');assert.equal((await active()).i,'1');await key('F4');assert.equal((await active()).i,'3');await key('F3');assert.equal((await active()).i,'1');await key('ArrowLeft');
 await key('F1');assert.match(await page.locator('#menuTitle').textContent(),/기본 연습/);
 assert.equal(await page.locator('#pinwrap').isVisible(),true);
 assert.equal(await page.locator('#practiceBoard .practice-square').count(),64);
 assert.equal(await page.locator('#pin1').isVisible(),true);
 assert.match(await page.locator('#practicePosition').textContent(),/e4/);
 for(const viewport of [{width:1415,height:605},{width:1106,height:605},{width:390,height:844}]){
   await page.setViewportSize(viewport);
   assert.ok(await page.evaluate(()=>document.getElementById('stage').scrollWidth<=innerWidth));
   assert.equal(await page.locator('#practiceBoard').isVisible(),true);
 }
 await page.setViewportSize({width:1363,height:936});
 await page.locator('#pinToggle').click();assert.equal(await page.locator('#pinwrap').isVisible(),false);
 for(const k of ['F4','F4','F1','F2','F1','F3','F3','F1'])await key(k);
 assert.equal(await page.locator('#pinwrap').isVisible(),false);
 assert.match(await page.locator('#menuTitle').textContent(),/기본 연습 · 완료/);
 assert.match(await page.locator('#practicePosition').textContent(),/e4 · 흰 폰/);
 await key('F2');await key('ArrowRight',6);assert.equal((await active()).i,'6');await key('F1');
 assert.match(await page.locator('#menuTitle').textContent(),/접근성 설정/);
 for(let i=0;i<6;i++){await key('F1');if(i<5)await key('ArrowRight');}
 const settings=await page.evaluate(()=>JSON.parse(localStorage.getItem('dotchess-accessibility-v1')));
 assert.deepEqual(settings,{contrast:true,largeBoard:true,largeText:true,reduce:true,voice:'reader',braille:'korean'});
 assert.equal(await page.locator('#status').getAttribute('aria-live'),'polite');
 await key('F2');assert.equal(await page.locator('#castle').isVisible(),false);await key('ArrowRight',2);await key('F1');await key('F1');
 assert.equal(await page.locator('#pinwrap').isVisible(),false);
 assert.equal((await active()).sq,'48');
 assert.match(await page.locator('[data-sq="48"]').getAttribute('aria-label'),/현재 커서/);
 const size=await page.locator('#board').boundingBox();assert.ok(size.width>=700);
 await page.screenshot({path:'/tmp/dotchess-accessible-desktop.png',fullPage:true});
 await key('F2');assert.equal((await active()).action,'0');await key('ArrowRight');assert.equal((await active()).action,'1');await key('F1');assert.match(await status(),/8×8 전체판/);
 await key('F2');await key('ArrowRight');await key('F1');assert.match(await status(),/2×2 초확대판/);assert.equal((await active()).sq,'48');
 const old=(await snapshot()).cpu.snap;
 await key('F2');await key('ArrowLeft',3);await key('F1');assert.match(await page.locator('#actionTitle').textContent(),/말 모양 복습/);
 assert.equal(await page.locator('#actionVisual').isVisible(),true);await key('ArrowRight');await key('F1');assert.match(await page.locator('#actionTitle').textContent(),/이동 방향/);
 await key('F2');await key('F2');await key('F2');assert.equal((await snapshot()).cpu.snap,old);assert.equal((await active()).sq,'48');
 // Status page and move with no speech from game in screen-reader mode.
 await page.locator('#pinToggle').click();assert.equal(await page.locator('#pinwrap').isVisible(),true);
 const prior=await page.evaluate(()=>speechLog.length);await key('s');assert.match(await page.locator('#pinCode1').textContent(),/차례/);
 await key('ArrowRight',4);assert.equal((await active()).sq,'52');await key('F1');assert.match(await page.locator('[data-sq="52"]').getAttribute('aria-label'),/선택한 말/);
 await key('F3',2);assert.match(await page.locator('[data-sq="36"]').getAttribute('aria-label'),/이동 가능/);await key('F1');assert.match(await status(),/폰 e2에서 e4/);
 assert.equal(await page.evaluate(()=>speechLog.length),prior);
 const current=(await snapshot()).cpu.snap;
 await key('n');assert.match(await page.locator('#actionTitle').textContent(),/새 판/);
 await key('F1');assert.equal((await snapshot()).cpu.snap,current);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/dotchess-accessible-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('stage').scrollWidth<=innerWidth));
 await page.setViewportSize({width:1363,height:936});
 await key('F2');await key('ArrowLeft');await key('F1');await key('ArrowRight',3);await key('F1');
 // Two-player Fool's mate entirely via keyboard, using actual active square + side orientation.
 const sqIndex=n=> (8-Number(n[1]))*8+n.charCodeAt(0)-97;
 async function go(n,side){const sq=Number((await active()).sq),dst=sqIndex(n),dx=(dst%8-sq%8)*(side==='w'?1:-1),dy=((dst>>3)-(sq>>3))*(side==='w'?1:-1);await key(dx<0?'ArrowLeft':'ArrowRight',Math.abs(dx));await key(dy<0?'F3':'F4',Math.abs(dy));assert.equal(Number((await active()).sq),dst);}
 for(const [from,to,side] of [['f2','f3','w'],['e7','e5','b'],['g2','g4','w'],['d8','h4','b']]){await go(from,side);await key('F1');await go(to,side);await key('F1');}
 assert.equal(await page.locator('#result').isVisible(),true);assert.match(await page.locator('#resultTitle').textContent(),/2P 승리/);assert.equal((await active()).id,'resultNext');
 await key('ArrowLeft');assert.equal((await active()).id,'resultAgain');await key('ArrowLeft');assert.equal((await active()).id,'resultMenu');
 assert.match(await page.locator('#resultHelp').textContent(),/메뉴/);await key('F1');assert.equal(await page.locator('#scene-menu').isVisible(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS: 실제 Chromium 키보드 튜토리얼, 6개 설정 저장, 3가지 보기, 모달 포커스, 복습/국면 보존, 20셀 현황, 스크린리더 모드 TTS 차단, 390px 가로 넘침 없음, 2P 체크메이트 결과 메뉴 방향키/F1');
}finally{await browser?.close();server.close();}
