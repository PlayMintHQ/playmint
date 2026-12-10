"""Animate the library's original tracked robot chassis for side-view encounters."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[2] / 'public/assets'
tank = Image.open(root/'bosses/robot.png').convert('RGBA')
sheet = Image.new('RGBA', (78*6, 78*4))
for i in range(22):
    attacking = 12 <= i <= 15
    recoil = [0, -6, -2, 1][i-12] if attacking else 0
    lift = [0, 1, 2, 1][i%4]
    cell = Image.new('RGBA', tank.size)
    cell.paste(tank.crop((0, 0, 78, 60)), (recoil, lift))
    cell.paste(tank.crop((0, 60, 78, 78)), (0, 60))
    d = ImageDraw.Draw(cell)
    for x in range(15+i%4, 66, 6):
        d.line((x, 66, x-2, 70), fill='#768fa4', width=2)
    if i == 13:
        d.polygon([(65,32),(77,28),(73,35),(77,40),(65,37)], fill='#ffe6a1')
    sheet.paste(cell, ((i%6)*78, (i//6)*78))
sheet.save(root/'advanced/robot-side.png', optimize=True)
