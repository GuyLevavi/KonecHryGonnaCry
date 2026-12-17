import json, sys
from PIL import Image

def clip(rdir, out, t0, t1, extra=(), size=240, minside=230, pad=40, hold=900):
    L = [e for e in json.load(open(rdir + '/log.json')) if 'k' in e]
    F = [e for e in L if t0 <= e['t'] <= t1]
    sc = F[0]['w'] / F[0]['size']
    xs = [e['A']['x'] * sc for e in F] + [p[0] * sc for p in extra]
    ys = [e['A']['y'] * sc for e in F] + [p[1] * sc for p in extra]
    x0, x1, y0, y1 = min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad
    side = max(x1 - x0, y1 - y0, minside)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    W = F[0]['w']
    side = min(side, W)
    left = min(max(cx - side / 2, 0), W - side)
    top = min(max(cy - side / 2, 0), W - side)
    box = tuple(int(v) for v in (left, top, left + side, top + side))
    frames, durs = [], []
    for i, e in enumerate(F):
        im = Image.open('%s/f%04d.jpg' % (rdir, e['k'])).convert('RGB').crop(box).resize((size, size), Image.LANCZOS)
        frames.append(im.quantize(colors=64, dither=Image.Dither.NONE))
        nxt = F[i + 1]['t'] if i + 1 < len(F) else e['t'] + hold
        durs.append(max(20, int(round((nxt - e['t']) / 10.0)) * 10))
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=durs, loop=0, optimize=False, disposal=1)
    print(out, len(frames), box, sum(durs))

if __name__ == '__main__':
    kind, rdir, out, t0, t1 = sys.argv[1:6]
    extra = []
    if kind == 'bonus':
        L = [e for e in json.load(open(rdir + '/log.json')) if 'k' in e and e.get('target')]
        extra = [(L[0]['target']['x'], L[0]['target']['y'])]
    clip(rdir, out, float(t0), float(t1), extra)
