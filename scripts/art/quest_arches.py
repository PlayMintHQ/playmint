"""Small side-view entrances sharing a walk-through aperture and ground baseline."""
from random import Random
from PIL import Image, ImageDraw


def arch(material):
    im=Image.new('RGBA',(112,112))
    d=ImageDraw.Draw(im)
    rng=Random(311)
    for sign in (-1,1):
        def points(p):return [(55+sign*x,y) for x,y in p]
        def line(p,c,w=1):d.line(points(p),fill=c,width=w)
        def poly(p,c):d.polygon(points(p),fill=c)
        if material=='woodland':
            for j in range(7):
                path=[(47-j,108),(37-j,89),(38-j,69),(35-j,50),(24-j,33),(15-j,21),(1-j,17)]
                line(path,'#1c282b',6)
                line(path,['#544738','#826d4b','#63513b'][j%3],3)
                for k in (3,4,5):
                    x,y=path[k]
                    line([(x,y),(x+8,y-5),(x+10,y-13)],'#544b3c',2)
            for _ in range(45):
                y=rng.randrange(12,82);x=min(38,round((y-10)*.84))+rng.randrange(-7,10)
                poly([(x,y),(x+1,y-5),(x+6,y-8),(x+5,y-3)],rng.choice(('#325449','#668b67','#94aa70')))
            line([(39,103),(31,86),(37,68),(28,54),(26,41),(17,31)],'#90a878',2)
        elif material=='glacial':
            for x,y,w,h,lean in [(40,108,16,52,5),(30,105,14,61,-4),(30,68,17,39,-6),(18,43,14,26,-8),(8,29,12,17,-6)]:
                tip=(x+lean,y-h)
                poly([(x-w//2,y),(x-w//2-2,y-h//2),tip,(x+w//2+2,y-h//2),(x+w//2,y-2)],'#375987')
                poly([(x-2,y-1),tip,(x+w//2,y-h//2),(x+4,y-3)],'#79b3cf')
                line([(x-w//2-1,y-h//2),tip,(x-1,y-h//3)],'#d9f7f3',2)
                line([(x+2,y-h//2),(x-2,y-h//3),(x+1,y-h//3+8)],'#b9dbed')
            for x,y,length in [(12,30,15),(21,42,19),(28,55,14)]:
                poly([(x-4,y),(x,y+length),(x+3,y)],'#aad8df')
        else:
            for x,y,w,h in [(40,108,19,21),(37,90,17,20),(35,71,17,19),(30,54,18,18),(22,38,19,17),(10,28,18,17)]:
                poly([(x-w//2,y),(x-w//2-2,y-h+5),(x-2,y-h-2),(x+w//2,y-h),(x+w//2+2,y-2)],'#362a39')
                poly([(x-w//2,y-2),(x-w//2,y-h+5),(x-2,y-h),(x+2,y-h+2),(x+1,y-4)],'#79525b')
                line([(x-w//2,y-h+5),(x-2,y-h-1),(x+w//2,y-h+1)],'#ba7770')
                line([(x+2,y),(x-1,y-6),(x+4,y-11),(x+3,y-h)],'#ff905e')
                d.point(points([(x,y-6)])[0],fill='#ffd39a')
            for x,y in [(47,94),(42,71),(27,32)]:
                poly([(x-6,y),(x+5,y-22),(x+4,y+2)],'#493544')
                line([(x-5,y),(x+5,y-22)],'#ae6a67')
    return im
