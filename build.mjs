// node build.mjs  →  index.html 하나로 묶는다 (개발 가이드: «게임은 index.html 하나로 동작»).
// 스타일·글꼴·게임 코드·Dot Tunes 연결 모듈을 모두 index.html 안에 넣는다.
// 밖에서 불러오는 것은 두 가지뿐: 공용 음성 tts.js, 닷패드 SDK 3.0.5 (둘 다 개발 가이드가 정한 주소).
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const MODULES = [ // 의존 순서대로
  ['chess', './src/chess.js'], ['ai', './src/ai.js'], ['tactile', './src/tactile.js'], ['lessons', './src/lessons.js'], ['tournament', './src/tournament.js'],
  ['braille', './src/braille.js'], ['tutorial', './src/tutorial.js'], ['session', './src/session.js'], ['dot-tunes-link', './dotpad-sdk/dot-tunes-link.js'],
  ['pad', './src/pad.js'], ['app', './src/app.js'],
];
const key = (spec) => spec.split('/').pop().replace(/\.js$/, '');

let js = 'const __m = {};\n';
for (const [name, path] of MODULES) {
  const exported = [];
  let src = read(path)
    .replace(/^import \* as (\w+) from '([^']+)';?$/gm, (_, id, spec) => `const ${id} = __m['${key(spec)}'];`)
    .replace(/^import \{([^}]+)\} from '([^']+)';?$/gm, (_, ids, spec) => `const {${ids}} = __m['${key(spec)}'];`)
    // 한 줄에 값 여러 개를 내보내는 꼴 (export const A = 1, B = 2;) 은 이름을 모두 챙긴다
    .replace(/^export (const|let) ((?:\w+ = [\w.'"-]+(?:, )?){2,});$/gm, (_, kind, body) => { for (const m of body.matchAll(/(\w+) = /g)) exported.push(m[1]); return `${kind} ${body};`; })
    .replace(/^export (async function|function|class|const|let) (\w+)/gm, (_, kind, id) => { exported.push(id); return `${kind} ${id}`; });
  if (/^\s*(import|export)\s/m.test(src)) throw new Error(`${path}: 묶지 못한 import/export 가 남아 있어요`);
  js += `\n// ───── ${path} ─────\n__m['${name}'] = await (async () => {\n${src}\nreturn { ${exported.join(', ')} };\n})();\n`;
}

let fonts = 0;
const css = read('./game.css').replace(/url\("\.\/fonts\/([\w-]+\.woff2)"\)/g, (_, file) => {
  fonts++;
  return `url("data:font/woff2;base64,${readFileSync(new URL('./fonts/' + file, import.meta.url)).toString('base64')}")`;
});
if (fonts !== 6 || css.includes('./fonts/')) throw new Error('글꼴을 모두 넣지 못했어요');

const html = read('./src/index.template.html').replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
writeFileSync(new URL('./index.html', import.meta.url), html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
