# 글꼴을 이 게임에 쓰는 글자만 남겨 작게 만든다 (index.html 하나에 넣기 위해).  python3 tools/subset-fonts.py <글꼴 원본 폴더>
#   Cinzel 600·700          : 영문 제목 (DOT CHESS, CHAPTER, STAGE CLEAR)
#   Noto Serif KR 500·700·900: 한글 제목·메뉴 이름 (선수 이름처럼 사람이 적는 글자는 기기의 고딕 글꼴로 보인다)
#   Pretendard (가변 500~800): 단추·상태·안내 등 조작 화면 글자
# 세 글꼴 모두 SIL OFL 1.1. 소스의 문구를 바꾸면 다시 돌려야 새 글자가 들어간다.
import sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda p: open(os.path.join(root, p), encoding='utf-8').read()
ascii_ = ''.join(chr(c) for c in range(0x20, 0x7F))
story = read('src/lessons.js') + read('src/app.js') + read('src/index.template.html') + ' 0123456789 · , . ! ? : /'
ui = ''.join(read(p) for p in ['src/app.js', 'src/session.js', 'src/lessons.js', 'src/pad.js', 'src/index.template.html']) + '●○◀▶·…«»—×→'
find = lambda name: glob.glob(os.path.join(src, '**', name), recursive=True)[0]

def make(infile, outfile, text, wght=None, rename=None):
    font = TTFont(find(infile))
    if wght: font = instancer.instantiateVariableFont(font, {'wght': wght})
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['kern', 'liga', 'ccmp', 'locl']; opts.notdef_outline = True
    sub = subset.Subsetter(opts); sub.populate(text=ascii_ + text); sub.subset(font)
    if rename:  # OFL 의 «예약된 글꼴 이름»: 고친 판(글자를 덜어 낸 것도 해당)은 원래 이름을 쓰지 못하므로 파일 안의 이름을 바꾼다
        for rec in font['name'].names:
            if rec.nameID in (1, 3, 4, 6, 16, 17): rec.string = rename
    font.flavor = 'woff2'; out = os.path.join(root, 'fonts', outfile); font.save(out)
    print(f'{outfile:34s} {os.path.getsize(out)/1024:6.1f} KB  글자 {len(set(ascii_ + text))}')

make('Cinzel_600SemiBold.ttf', 'Cinzel-600.woff2', '')
make('Cinzel_700Bold.ttf', 'Cinzel-700.woff2', '')
make('NotoSerifKR_500Medium.ttf', 'NotoSerifKR-500.woff2', story)
make('NotoSerifKR_700Bold.ttf', 'NotoSerifKR-700.woff2', story)
make('NotoSerifKR_900Black.ttf', 'NotoSerifKR-900.woff2', '닷 체스')
make('PretendardVariable.ttf', 'DotChessSans-var.woff2', ui, wght=(500, 800), rename='DotChessSans')  # 원본: Pretendard
