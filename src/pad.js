// 닷 체스 — 닷패드 연결. dot-games-host 의 틱택토·배틀십과 같은 순서로 붙는다.
//   1) 페이지를 열면 Dot Tunes 에 먼저 묻는다(있으면 단추·기기 고르기 없이 그쪽으로).
//   2) 없으면 «닷패드 연결» 단추로 블루투스 직접 연결(DotPadSDK 3.0.5 — 개발 가이드의 공식 주소에서 불러온다).
//   두 방식은 섞지 않는다. 2인(닷패드 2대)은 Dot Tunes 로만 된다 — 닷패드마다 sendTo(주소)로 따로 보낸다.
//
// 기본 키 → 패닝 좌/우 LEFT/RIGHT · F1 SELECT · F2 BACK · F3 UP · F4 DOWN · 동시 패닝 STATUS. 길게 F1 BOARD / F2 GAME_MENU는 지원 시 보조 경로.

import * as dtLink from '../dotpad-sdk/dot-tunes-link.js';

// SDK 는 안에서 다른 파일을 불러오는 ES 모듈이라 index.html 에 넣지 않고 주소로 불러온다. 공식 주소가 안 되면 index.html 옆의 같은 이름 파일을 쓴다.
// 순수 매핑: 장비가 보고한 키에만 반응. LPF2 는 실제 지원될 때만 선택적으로 사용.
export function padCommand(keyCode, dir, KeyCodes = {}) {
  if (dir) return dir[0]<0?'UP':dir[0]>0?'DOWN':dir[1]<0?'LEFT':dir[1]>0?'RIGHT':null;
  const map={PanningLeft:'LEFT',PanningRight:'RIGHT',KeyFunction1:'SELECT',KeyFunction2:'BACK',KeyFunction3:'UP',KeyFunction4:'DOWN',PanningAll:'STATUS',LPF1:'BOARD',LPF2:'GAME_MENU',MonarchSpace:'SELECT'};
  if (keyCode == null) return null;
  for(const [key,cmd] of Object.entries(map)) if(keyCode===key || (KeyCodes[key]!=null && keyCode===KeyCodes[key])) return cmd;
  return null;
}

export function createPads({ onCommand, onState, onDevices }) {
  const SDK_URLS = ['https://tactileworlds.com/DotPadSDK-3.0.5.js', new URL('./DotPadSDK-3.0.5.js', location.href).href];
  let sdk = null, directSdk = null, dtMod = null, scanner = null, KeyCodes = null, DataCodes = null;
  let connected = false, offDevices = null;

  const keyToCommand = (device, keyCode, detail) => {
    if (!KeyCodes) return null;
    const mk = dtMod && dtMod.monarchKey ? dtMod.monarchKey(device, keyCode, detail, KeyCodes) : { keyCode, dir: null };
    return padCommand(mk.keyCode, mk.dir, KeyCodes);
  };

  const padMsg = (device, code) => {
    if (code === DataCodes.Connected) {
      connected = true; onState('connected');
      if (sdk?.isDotTunes) onState('ready');
      else setTimeout(() => { if (!connected) return; try { sdk.displayAllDown(); } catch (e) {} setTimeout(() => {if(connected)onState('ready');}, 300); }, 200);
    } else if (code === DataCodes.Disconnected) { connected = false; onState(sdk && sdk.isDotTunes ? 'waiting' : 'off'); }
  };
  const padKey = (device, keyCode, detail) => {
    const cmd = keyToCommand(device, keyCode, detail);
    if (cmd) onCommand(cmd, (device && device.address) || '');
  };

  async function useDotTunes() { // 직접 연결이 있으면 Dot Tunes 를 쓰지 않는다
    if (!dtMod || (sdk && sdk.isDotTunes) || (directSdk && directSdk.getConnectedDevices().length)) return false;
    const a = await dtMod.openDotTunesSdk({ DataCodes });
    if (!a) return false;
    if (directSdk && directSdk.getConnectedDevices().length) { a.close(); return false; }
    sdk = a; sdk.setCallBack(padMsg, padKey);
    offDevices = sdk.onDevices((devs) => onDevices(devs));
    if (!sdk.connected) onState('waiting'); // 0대여도 Dot Tunes 모드 — «기다리는 중», 직접 연결은 하지 않는다
    return true;
  }

  return {
    get connected() { return connected; },
    get isDotTunes() { return !!(sdk && sdk.isDotTunes); },
    /** Dot Tunes 에 붙어 있는 닷패드들 (address · name · alias) */
    devices() { return sdk && sdk.isDotTunes ? sdk.devices : []; },

    async init() {
      try {
        dtMod = dtLink;
        let m = null;
        for (const url of SDK_URLS) { try { m = await import(/* @vite-ignore */ url); break; } catch (e) {} }
        if (m) {
          KeyCodes = m.KeyCodes; DataCodes = m.DataCodes;
          directSdk = new m.DotPadSDK(); sdk = directSdk; scanner = new m.DotPadScanner();
          sdk.setCallBack(padMsg, padKey);
        } else { // SDK 를 못 불러와도 Dot Tunes 로는 쓸 수 있게: Dot Tunes 는 키를 SDK 값(이름 그대로의 문자열)으로 넘긴다
          KeyCodes = Object.fromEntries(['PanningLeft', 'PanningRight', 'PanningAll', 'KeyFunction1', 'KeyFunction2', 'KeyFunction3', 'KeyFunction4', 'LPF1','LPF2'].map((k) => [k, k]));
          DataCodes = { Connected: 'Connected', Disconnected: 'Disconnected' };
        }
        useDotTunes();
        return !!m;
      } catch (e) { return false; }
    },

    /** «닷패드 연결» 단추. 화면에 띄우고 읽어 줄 문구를 돌려준다(없으면 ''). */
    async connect() {
      if (sdk && sdk.isDotTunes) {
        if (connected) return 'Dot Tunes로 닷패드가 연결되어 있어요.';
        const state = await sdk.refreshDevices();
        if (state === 'ok') return 'Dot Tunes로 닷패드가 연결되어 있어요.';
        if (state !== 'gone') return '닷패드를 기다리는 중이에요. Dot Tunes에서 닷패드를 연결해 주세요.';
        if (offDevices) { offDevices(); offDevices = null; }
        sdk.close(); sdk = directSdk; onState('off'); onDevices([]); // Dot Tunes 가 꺼졌으면 직접 연결로 돌아간다
      }
      if (await useDotTunes()) return '';
      if (!navigator.bluetooth) return '이 브라우저는 블루투스를 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.';
      if (!directSdk) return '닷패드 연결 프로그램(SDK)을 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고쳐 주세요.';
      try {
        let dev = null;
        try {
          dev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'DotPad' }, { namePrefix: 'KM2-' }, { namePrefix: 'KM3-' }, { namePrefix: 'DPK' }, { namePrefix: 'DMI' }], optionalServices: [scanner.DOTPAD_SERVICE] });
        } catch (e) {
          if (e.name === 'NotFoundError') dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [scanner.DOTPAD_SERVICE] });
          else throw e;
        }
        if (dev) { await directSdk.connectBleDevice(dev); return '닷패드에 연결 중…'; }
      } catch (e) {
        if (e.name === 'SecurityError') return '한 번 더 눌러 주세요.';
        if (e.name !== 'NotFoundError') return '닷패드 연결 실패: ' + (e.message || e.name);
      }
      return '';
    },

    /** 연결된 닷패드 전부에 같은 화면 (혼자 하기) */
    showAll(hex, textHex) {
      if (!connected || !sdk) return;
      try { sdk.displayGraphicData(hex); sdk.displayTextData(textHex); } catch (e) {}
    },
    /** 한 닷패드에만 (2인). 빠진 닷패드에는 보내지 않는다 — 다시 붙으면 Dot Tunes 쪽이 마지막 화면을 다시 낸다. */
    showTo(address, hex, textHex) {
      if (!sdk || !sdk.isDotTunes || !sdk.devices.some((d) => d.address === address)) return;
      try { sdk.sendTo(address, hex, textHex); } catch (e) {}
    },
  };
}
