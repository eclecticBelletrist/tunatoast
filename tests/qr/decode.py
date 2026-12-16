# decode the frames of frames.mjs with ZXing-C++ (an encoder of another make: ours is not trusted with itself): the text must come back exactly,
# from the 1080p frame and from the same frame brought down to 720p (as OBS does for a 1280 x 720 output).
# python3 decode.py DIR   (zxing-cpp, pillow: nix-shell -p "python3.withPackages (ps: [ps.zxing-cpp ps.pillow])")
import json, sys, zxingcpp
from PIL import Image
d = sys.argv[1]
cases = json.load(open(f'{d}/cases.json'))
rows, bad = [], 0
for c in cases:
    img = Image.open(f"{d}/{c['id']}.png").convert('RGB')
    out = {}
    for name, im in (('1080', img), ('720', img.resize((1280, 720), Image.LANCZOS))):
        r = [b for b in zxingcpp.read_barcodes(im, formats=zxingcpp.BarcodeFormat.QRCode)]
        out[name] = bool(r) and r[0].text == c['link']
    side = c['qrbox'][0]
    per = side / (c['modules'] + 4)
    rows.append((c['id'], side, out['1080'], out['720'], per, c))
    print(f"{'ok  ' if out['1080'] and out['720'] else 'MISS'} {c['id']:48s} {c['bytes']:3d} B {c['modules']:2d} mod side={side:5.0f}px {per:4.1f} px/mod 1080:{'yes' if out['1080'] else 'NO '} 720:{'yes' if out['720'] else 'NO '}")
tot = len(rows)
print(f"1080p: {sum(r[2] for r in rows)}/{tot}  720p: {sum(r[3] for r in rows)}/{tot}")
for lo, hi in ((0, 1.5), (1.5, 2), (2, 2.5), (2.5, 3.5), (3.5, 99)):
    g = [r for r in rows if lo <= r[4] < hi]
    if g: print(f"px/module {lo}-{hi}: {len(g)} cases, 1080p {sum(r[2] for r in g)}, 720p {sum(r[3] for r in g)}")
for style in ('square', 'dots'):
    g = [r for r in rows if f'-{style}-' in r[0]]
    print(f"{style}: {len(g)} cases, 1080p {sum(r[2] for r in g)}, 720p {sum(r[3] for r in g)}")
