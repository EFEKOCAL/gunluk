"""NYP kod kutularının satır satır açıklaması: scripts/nyp-satir.txt → public/kalici/content/nyp-java/satir.json

Kullanım:  python scripts/satir-uret.py
Kaynak biçimi: '@karma bölüm sıra' kutuyu seçer, '= ...' tek cümlelik özet, '5 ...' ya da '5-7 ...' satır açıklaması.
Yalnız ayraç kapatan ve yalnız yorum olan satırların açıklaması kendiliğinden yazılır.
Açıklaması eksik satır ya da kutu, çakışan ya da boşa düşen numara varsa dosya yazılmaz.
"""
import html
import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
DERS = KOK / 'public/kalici/content/nyp-java'


def karma(s):
    """java-hazirla.py ve js/satir.js'teki ile aynı."""
    h = 5381
    for b in map(ord, s):
        h = (h * 33 + b) & 0xFFFFFFFF
    return format(h, 'x')


def kapanislar(satirlar):
    """Satır no → o satırda kapanan en dıştaki süslü parantezin açıldığı satır."""
    yigin, out = [], {}
    for n, s in enumerate(satirlar, 1):
        for c in re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])\'|//.*|/\*.*?\*/', '', s):
            if c == '{':
                yigin.append(n)
            elif c == '}' and yigin:
                out[n] = yigin.pop()
    return out


def main():
    kutular = {}
    for f in sorted((DERS / 'okuma').glob('ch*.json')):
        s = ''.join(p['html'] for p in json.loads(f.read_text(encoding='utf-8'))['pages'])
        for i, m in enumerate(re.finditer(r'<pre><code>(.*?)</code></pre>', s, re.S), 1):
            kod = html.unescape(re.sub(r'<[^>]+>', '', m[1]))
            kutular[karma(kod)] = (f'{f.stem} {i}', kod)
    kaynak, k, hata = {}, None, []
    for no, x in enumerate((KOK / 'scripts/nyp-satir.txt').read_text(encoding='utf-8').splitlines(), 1):
        if x.startswith('@'):
            k = x[1:].split()[0]
            kaynak[k] = ['', []]
        elif x.startswith('= '):
            kaynak[k][0] = x[2:].strip()
        elif m := re.match(r'(\d+)(?:-(\d+))? (.+)', x):
            kaynak[k][1].append([int(m[1]), int(m[2] or m[1]), m[3].strip()])
        elif x.strip() and not x.startswith('#'):
            hata.append(f'kaynak satır {no} okunamadı: {x}')
    hata += [f'kaynakta var, derste yok: {k}' for k in kaynak if k not in kutular]
    out = {}
    for k, (ad, kod) in kutular.items():
        if k not in kaynak:
            hata.append(f'açıklaması yok: @{k} {ad}\n{kod}')
            continue
        ozet, acik = kaynak[k]
        satirlar, dolu = kod.rstrip('\n').split('\n'), set()
        if not ozet or ozet.count('`') % 2:
            hata.append(f'{ad}: özet eksik ya da bozuk')
        for a, b, t in acik:
            if not 1 <= a <= b <= len(satirlar) or dolu & set(range(a, b + 1)) or t.count('`') % 2:
                hata.append(f'{ad}: {a}-{b} hatalı: {t}')
            elif not satirlar[a - 1].strip() or not satirlar[b - 1].strip():
                hata.append(f'{ad}: {a}-{b} boş satıra düşüyor')
            dolu |= set(range(a, b + 1))
        kap = kapanislar(satirlar)
        for n, s in enumerate(satirlar, 1):
            if n in dolu or not s.strip():
                continue
            if re.fullmatch(r'\s*}[})\];\s]*', s) and n in kap:
                acik.append([n, n, f'{kap[n]}. satırda açılan `{{` burada kapanır.'])
            elif s.strip().startswith('//'):
                acik.append([n, n, 'Yorum satırı: Java bunu okumaz, bize nottur.'])
            else:
                hata.append(f'{ad}: {n}. satır açıklanmamış: {s}')
        out[k] = [ozet, sorted(acik)]
    if hata:
        sys.exit('\n'.join(hata))
    (DERS / 'satir.json').write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in out.items()) + '\n}\n',
                                     encoding='utf-8', newline='\n')
    print(len(out), 'kutu,', sum(len(v[1]) for v in out.values()), 'açıklama')


if __name__ == '__main__':
    main()
