# Power-up icons for the 15 Flash power-ups, in Curvytron's diamond style, made from Curvytron's
# own sprites (slots 0-17 of web/images/bonus.png): green = you, red = the others, grey = everyone.
# Recoloured where the Flash power-up needs a colour Curvytron doesn't have, plus a "?" for Random.
# Usage: python3 scripts/draw-flash-icons.py   (rewrites slots 18-32 of web/images/bonus.png)
from PIL import Image, ImageDraw, ImageFont

SHEET = 'web/images/bonus.png'
GREEN, RED, GREY = (44, 203, 58), (243, 65, 65), (204, 204, 204)

sheet = Image.open(SHEET).convert('RGBA')
cell = lambda i: sheet.crop(((i % 3) * 100, (i // 3) * 100, (i % 3) * 100 + 100, (i // 3) * 100 + 100))

def recolor(im, color):
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = color + (a,)
    return out

def question():
    im = cell(4).copy()  # grey diamond with a dashed square: keep the diamond, draw a "?"
    d = ImageDraw.Draw(im)
    d.polygon([(50, 10), (90, 50), (50, 90), (10, 50)], fill=(0, 0, 0, 0))
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 40)
    d.text((50, 52), '?', font=font, fill=GREY + (255,), anchor='mm')
    return im

icons = [
    cell(0),                 # BonusSelfFlashFast: green rocket
    cell(2),                 # BonusSelfFlashSlow: green turtle
    cell(9),                 # BonusSelfFlashThin: green arrows in
    cell(5),                 # BonusSelfFlashGhost: green crown (like Master)
    recolor(cell(4), GREEN), # BonusSelfFlashTunnel: green dashed square
    cell(3),                 # BonusEnemyFlashSlow: red turtle
    cell(6),                 # BonusEnemyFlashThick: red arrows out
    cell(8),                 # BonusEnemyFlashReverse: red swap
    cell(4),                 # BonusGameFlashBorderless: grey dashed square
    cell(10),                # BonusGameFlashClear: grey eraser
    recolor(cell(11), GREEN),# BonusSelfFlashSquare: green zigzag
    cell(11),                # BonusEnemyFlashSquare: red zigzag
    cell(1),                 # BonusEnemyFlashFast: red rocket
    question(),              # BonusSelfFlashRandom: grey "?"
    cell(17),                # BonusGameFlashMore: grey bubbles
]

for i, icon in enumerate(icons):
    k = 18 + i
    box = ((k % 3) * 100, (k // 3) * 100, (k % 3) * 100 + 100, (k // 3) * 100 + 100)
    sheet.paste(Image.new('RGBA', (100, 100), (0, 0, 0, 0)), box)
    sheet.paste(icon, box)

sheet.save(SHEET)
