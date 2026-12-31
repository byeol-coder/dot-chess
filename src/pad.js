// 닷 체스 — 닷패드 연결. dot-games-host 의 틱택토·배틀십과 같은 순서로 붙는다.
//   1) 페이지를 열면 Dot Tunes 에 먼저 묻는다(있으면 단추·기기 고르기 없이 그쪽으로).
//   2) 없으면 «닷패드 연결» 단추로 블루투스 직접 연결(DotPadSDK 3.0.5 — 개발 가이드의 공식 주소에서 불러온다).
//   두 방식은 섞지 않는다. 2인(닷패드 2대)은 Dot Tunes 로만 된다 — 닷패드마다 sendTo(주소)로 따로 보낸다.
//
// 기본 키 → 패닝 좌/우 LEFT/RIGHT · F1 SELECT · F2 BACK · F3 UP · F4 DOWN · 동시 패닝 STATUS. 길게 F1 BOARD / F2 GAME_MENU는 지원 시 보조 경로.

import * as dtLink from '../dotpad-sdk/dot-tunes-link.js';
import {fromDtmsHex,PAD_W,PAD_H} from './tactile.js';

// SDK 는 안에서 다른 파일을 불러오는 ES 모듈이라 index.html 에 넣지 않고 주소로 불러온다. 공식 주소가 안 되면 index.html 옆의 같은 이름 파일을 쓴다.
// 순수 매핑: 장비가 보고한 키에만 반응. LPF2 는 실제 지원될 때만 선택적으로 사용.
export function padCommand(keyCode, dir, KeyCodes = {}) {
  if (dir) return dir[0]<0?'UP':dir[0]>0?'DOWN':dir[1]<0?'LEFT':dir[1]>0?'RIGHT':null;
  const map={PanningLeft:'LEFT',PanningRight:'RIGHT',KeyFunction1:'SELECT',KeyFunction2:'BACK',KeyFunction3:'UP',KeyFunction4:'DOWN',PanningAll:'STATUS',LPF1:'BOARD',LPF2:'GAME_MENU',MonarchSpace:'SELECT'};
  if (keyCode == null) return null;
  for(const [key,cmd] of Object.entries(map)) if(keyCode===key || (KeyCodes[key]!=null && keyCode===KeyCodes[key])) return cmd;
  return null;
}

export function createPads({onCommand,onState,onDevices,isActive=()=>true}) {
  const SDK_URLS=['https://tactileworlds.com/DotPadSDK-3.0.5.js',new URL('./DotPadSDK-3.0.5.js',location.href).href];
  const fallbackKeys=Object.fromEntries(['PanningLeft','PanningRight','PanningAll','KeyFunction1','KeyFunction2','KeyFunction3','KeyFunction4','LPF1','LPF2'].map(k=>[k,k]));
  let sdk=null,directSdk=null,scanner=null,directKeyCodes=fallbackKeys,KeyCodes=fallbackKeys,DataCodes={Connected:'Connected',Disconnected:'Disconnected'};
  let connected=false,offDevices=null,tunesAttempt=null,initTask=null,initializing=false,loadingDirect=null,connecting=false,readyTimer=0;
  const directHasDevices=()=>{try{return !!directSdk?.getConnectedDevices()?.length;}catch(e){return false;}};
  const keyToCommand=(device,keyCode,detail)=>{
    if(keyCode==='MonarchKey'){
      if(detail==='PLUS'||detail==='MINUS')return 'ZOOM';
      if(detail==='BACK'||detail==='ESCAPE')return 'BACK';
      if(detail==='ENTER'||detail==='SELECT')return 'SELECT';
    }
    const mk=dtLink.monarchKey(device,keyCode,detail,KeyCodes);
    return padCommand(mk.keyCode,mk.dir,KeyCodes);
  };
  function padMsg(device,code,source,codes){
    if(source!==sdk)return;
    if(code===codes.Connected){
      clearTimeout(readyTimer);onState('connected');
      if(source.isDotTunes){connected=true;onState('ready');}
      else{connected=false;readyTimer=setTimeout(()=>{if(sdk!==source)return;try{source.displayAllDown();}catch(e){}
        readyTimer=setTimeout(()=>{if(sdk===source){connected=true;onState('ready');}},300);
      },200);}
    }else if(code===codes.Disconnected){
      clearTimeout(readyTimer);connected=false;onState(source.isDotTunes?'waiting':'off');
    }
  }
  function padKey(device,keyCode,detail,source){
    if(source!==sdk||!connected||!isActive())return;
    const cmd=keyToCommand(device,keyCode,detail);
    if(cmd)onCommand(cmd,device?.address||'');
  }
  function attach(source,codes){
    source.setCallBack((d,c)=>padMsg(d,c,source,codes),(d,k,v)=>padKey(d,k,v,source));
  }
  async function useDotTunes(){
    if(sdk?.isDotTunes)return true;
    if(directHasDevices()||connecting)return false;
    if(tunesAttempt)return tunesAttempt;
    tunesAttempt=(async()=>{
      try{
        // Dot Tunes key codes are name strings; it doesn't require the direct SDK module.
        const codes={Connected:'Connected',Disconnected:'Disconnected'};
        const a=await dtLink.openDotTunesSdk({DataCodes:codes,isActive});
        if(!a)return false;
        if(directHasDevices()||sdk?.isDotTunes){a.close();return !!sdk?.isDotTunes;}
        sdk=a;KeyCodes=fallbackKeys;connected=false;attach(a,codes);
        offDevices=a.onDevices(devs=>onDevices(devs));
        if(!a.connected)onState('waiting');
        return true;
      }catch(e){return false;}
    })();
    try{return await tunesAttempt;}finally{tunesAttempt=null;}
  }
  async function loadDirect(){
    if(directSdk)return true;
    if(loadingDirect)return loadingDirect;
    loadingDirect=(async()=>{
      let m=null;
      for(const url of SDK_URLS){try{m=await import(/* @vite-ignore */ url);break;}catch(e){}}
      if(!m)return false;
      try{directSdk=new m.DotPadSDK();scanner=new m.DotPadScanner();DataCodes=m.DataCodes;
        if(!sdk?.isDotTunes){sdk=directSdk;KeyCodes=m.KeyCodes;attach(directSdk,DataCodes);}
        directKeyCodes=m.KeyCodes;return true;
      }catch(e){directSdk=null;return false;}
    })();
    try{return await loadingDirect;}finally{loadingDirect=null;}
  }
  function sendDevice(d,hex,textHex){
    if(!d||!sdk?.isDotTunes||!isActive())return;
    try{
      if(dtLink.isMonarch(d)){
        const pins=fromDtmsHex(hex),grid=Array.from({length:PAD_H},(_,y)=>pins.slice(y*PAD_W,(y+1)*PAD_W));
        const bytes=(textHex.match(/../g)||[]).map(v=>parseInt(v,16));
        let split=11;for(let i=10;i>=5;i--)if(bytes[i]===0&&bytes.slice(i+1).findLastIndex(v=>v!==0)<11){split=i;break;}
        const rest=bytes.slice(split);if(rest[0]===0)rest.shift();
        sdk.sendTo(d.address,dtLink.monarchPanel(grid,[bytes.slice(0,split),rest]),'');
      }else{
        const w=(d.graphicCols||30)*2,h=(d.graphicLines||10)*4;
        if(w>=PAD_W&&h>=PAD_H&&(w!==PAD_W||h!==PAD_H)&&w<=192&&h<=128){
          const pins=fromDtmsHex(hex),grid=dtLink.newGrid(w,h),x0=Math.floor((w-PAD_W)/2),y0=Math.floor((h-PAD_H)/2);
          for(let y=0;y<PAD_H;y++)grid[y+y0].set(pins.slice(y*PAD_W,(y+1)*PAD_W),x0);
          sdk.sendTo(d.address,dtLink.encodeGrid(grid),textHex);
        }else if(w===PAD_W&&h===PAD_H)sdk.sendTo(d.address,hex,textHex);
      }
    }catch(e){}
  }
  return {
    get connected(){return connected;},
    get isDotTunes(){return !!sdk?.isDotTunes;},
    devices(){return sdk?.isDotTunes?sdk.devices:[];},
    init(){
      if(initTask)return initTask;
      initializing=true;initTask=(async()=>{if(await useDotTunes())return true;return loadDirect();})().finally(()=>{initializing=false;});return initTask;
    },
    async connect(){
      if(initializing)return '닷패드 연결을 준비 중이에요. 잠시 후 다시 눌러 주세요.';
      if(connecting)return '이미 닷패드 연결을 시도하고 있어요.';
      if(sdk?.isDotTunes){
        if(connected)return 'Dot Tunes로 닷패드가 연결되어 있어요.';
        const state=await sdk.refreshDevices();
        if(state==='ok')return 'Dot Tunes로 닷패드가 연결되어 있어요.';
        if(state!=='gone')return '닷패드를 기다리는 중이에요. Dot Tunes에서 닷패드를 연결해 주세요.';
        if(offDevices){offDevices();offDevices=null;}
        sdk.close();sdk=null;connected=false;onState('off');onDevices([]);
        if(!directSdk){const ok=await loadDirect();return ok?'블루투스 연결 준비가 끝났어요. 연결 버튼을 한 번 더 눌러 주세요.':'닷패드 연결 프로그램(SDK)을 불러오지 못했어요.';}
        sdk=directSdk;KeyCodes=directKeyCodes;attach(directSdk,DataCodes);
      }
      if(directHasDevices())return '닷패드가 이미 연결되어 있어요.';
      // requestDevice must run within the user's activation. Avoid awaiting a
      // second localhost probe when the direct SDK is already ready.
      if(!directSdk){
        if(await useDotTunes())return '';
        if(await loadDirect())return '블루투스 연결 준비가 끝났어요. 연결 버튼을 한 번 더 눌러 주세요.';
      }
      if(!navigator.bluetooth)return '이 브라우저는 블루투스를 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.';
      if(!directSdk)return '닷패드 연결 프로그램(SDK)을 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고쳐 주세요.';
      if(connecting)return '이미 닷패드 연결을 시도하고 있어요.';
      connecting=true;
      try{
        const dev=await navigator.bluetooth.requestDevice({filters:[{namePrefix:'DotPad'},{namePrefix:'KM2-'},{namePrefix:'KM3-'},{namePrefix:'DPK'},{namePrefix:'DMI'}],optionalServices:[scanner.DOTPAD_SERVICE]});
        if(dev){await directSdk.connectBleDevice(dev);return '닷패드에 연결 중…';}
      }catch(e){
        if(e.name==='SecurityError')return '한 번 더 눌러 주세요.';
        if(e.name==='NotFoundError')return '닷패드 선택을 취소했어요. 연결 버튼으로 다시 시도할 수 있어요.';
        return '닷패드 연결 실패: '+(e.message||e.name);
      }finally{connecting=false;}
      return '';
    },
    showAll(hex,textHex){
      if(!connected||!sdk||!isActive())return;
      if(sdk.isDotTunes){for(const d of sdk.devices)sendDevice(d,hex,textHex);}
      else try{sdk.displayGraphicData(hex);sdk.displayTextData(textHex);}catch(e){}
    },
    showTo(address,hex,textHex){
      if(!sdk?.isDotTunes||!isActive())return;
      sendDevice(sdk.devices.find(d=>d.address===address),hex,textHex);
    },
  };
}
