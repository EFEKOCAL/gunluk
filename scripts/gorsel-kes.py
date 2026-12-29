"""Ders PDF'lerinden görsel keser, uygulamanın kullandığı webp dosyalarını üretir.

Kullanım:  python scripts/gorsel-kes.py "<anlatimlar klasörü>" <ders kimliği> [ad ...]   (ad verilirse yalnız onlar kesilir)
Plan: <anlatimlar>/gorseller.txt, satır başına bir görsel ya da görsel dizisi:
    ad | pdf yolu (anlatimlar klasörüne göre) | sayfalar | sol üst sağ alt (sayfanın yüzdesi, isteğe bağlı)
    hata-yuzeyi | ../4_x.pdf | 9 | 20 22 80 95      → hata-yuzeyi.webp
    evrisim | ../8_CNN.pdf | 26-28,33               → evrisim-1.webp … evrisim-4.webp (hepsi aynı kesimle)
Kenardaki boşluk kendiliğinden atılır. # ile başlayan satır yorumdur.
"""
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageChops

EN, KALITE = 1000, 82  # en geniş kenar (px), webp kalitesi


def sayfalar(s):
    for p in s.split(','):
        a, _, b = p.strip().partition('-')
        yield from range(int(a), int(b or a) + 1)


def sinir(im):
    """Zeminden (sol üst köşe rengi) farklı olan bölge."""
    fark = ImageChops.difference(im, Image.new('RGB', im.size, im.getpixel((0, 0)))).convert('L')
    return fark.point(lambda v: 255 if v > 14 else 0).getbbox()


if __name__ == '__main__':
    src = Path(sys.argv[1])
    out = Path(__file__).resolve().parent.parent / 'public/kalici/content' / sys.argv[2] / 'gorsel'
    out.mkdir(parents=True, exist_ok=True)
    pdfler, toplam = {}, 0
    for satir in (src / 'gorseller.txt').read_text(encoding='utf-8').splitlines():
        if not satir.strip() or satir.startswith('#'):
            continue
        ad, pdf, sayfa, *kutu = [x.strip() for x in satir.split('|')]
        if sys.argv[3:] and ad not in sys.argv[3:]:
            continue
        d = pdfler.get(pdf) or pdfler.setdefault(pdf, pymupdf.open(src / pdf))
        x0, y0, x1, y1 = map(float, kutu[0].split()) if kutu and kutu[0] else (0, 0, 100, 100)
        ims = []
        for n in sayfalar(sayfa):
            pg = d[n - 1]
            w, h = pg.rect.width, pg.rect.height
            px = pg.get_pixmap(matrix=pymupdf.Matrix(1800 / w, 1800 / w), clip=pymupdf.Rect(w * x0 / 100, h * y0 / 100, w * x1 / 100, h * y1 / 100))
            ims.append(Image.frombytes('RGB', (px.width, px.height), px.samples))
        en, boy = min(i.width for i in ims), min(i.height for i in ims)
        ims = [i.crop((0, 0, en, boy)) for i in ims]
        s = [b for b in map(sinir, ims) if b]
        assert s, f'{ad}: boş görsel'
        k = (max(min(b[0] for b in s) - 12, 0), max(min(b[1] for b in s) - 12, 0), min(max(b[2] for b in s) + 12, en), min(max(b[3] for b in s) + 12, boy))
        for i, im in enumerate(ims, 1):
            im = im.crop(k)
            im.thumbnail((EN, EN))
            f = out / (f'{ad}.webp' if len(ims) == 1 else f'{ad}-{i}.webp')
            im.save(f, quality=KALITE, method=6)
            toplam += f.stat().st_size
    print(f'{len(list(out.glob("*.webp")))} gorsel, bu kosu {toplam // 1024} KB')
