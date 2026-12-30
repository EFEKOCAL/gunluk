"""Tekrar yolu kartlarını (tekrar.md) content/<ders>/tekrar.json'a çevirir.

Kullanım:  python scripts/tekrar-uret.py "<anlatimlar klasörü>" <ders kimliği>

tekrar.md biçimi:
  # Yöntemin adı            ardından yöntemin açıklaması (markdown)
  ## 3 Konu adı             ch03'ün kartları; ilk karttan önceki metin "kısa oku" sayfasıdır.
                            Başına ch03.md'deki defter haritası kendiliğinden eklenir.
  S: soru / C: cevap        kendini değerlendirme · H: aynısı, "kâğıtta çöz" · N: ek not (isteğe bağlı)
  T: soru, - yanlış, + doğru, N: açıklama
  D: soru, 1. 2. 3. doğru sıra, N: açıklama
  Hocanın sorusu ünlemle yazılır: S!: H!: T!: D!:
"""
import hashlib
import importlib.util
import json
import re
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location('okuma', Path(__file__).with_name('okuma-uret.py'))
okuma = importlib.util.module_from_spec(spec)
spec.loader.exec_module(okuma)

KART = re.compile(r'^([SHTD])(!?): (.*)$')


def md(lines):
    while lines and not lines[-1].strip():
        lines = lines[:-1]
    if len(lines) == 1 and not lines[0].startswith(('- ', '|', '>', '```')):
        return okuma.inline(lines[0])  # "15. yüzyılda..." numaralı liste sanılmasın
    return okuma.blocks(lines, tight=True)


def harita(path):
    """Bölümün "defter haritası" başlığının altındaki ilk ağaç; yoksa boş."""
    if not path.exists():
        return ''
    m = re.search(r'^#+ .*[Dd]efter harita.*?^```harita\n(.*?)^```', path.read_text(encoding='utf-8'), re.S | re.M)
    return okuma.tree(m[1].split('\n')) if m else ''


def kart(tur, hoca, body, konu):
    bolum, code = {'q': []}, False
    ad = 'q'
    for line in body:
        if line.startswith('```'):
            code = not code
        m = None if code else re.match(r'^([CN]): ?(.*)$', line)
        if m:
            ad = m[1]
            assert ad not in bolum, f'iki kez {ad}: {body[0]}'
            bolum[ad] = [m[2]]
        else:
            bolum[ad].append(line)
    soru = bolum['q']
    k = {'id': hashlib.md5(f'{konu}|{tur}|{chr(10).join(soru).strip()}'.encode()).hexdigest()[:8], 'konu': konu, 't': tur.lower()}
    if hoca:
        k['hoca'] = 1
    if tur in 'SH':
        k['q'], k['a'] = md(soru), md(bolum['C'])
    elif tur == 'T':
        i = next(n for n, x in enumerate(soru) if re.match(r'^[-+] ', x))
        opts = [x for x in soru[i:] if x.strip()]
        assert all(re.match(r'^[-+] ', x) for x in opts) and sum(x[0] == '+' for x in opts) == 1 and len(opts) >= 2, body[0]
        assert len({x[2:].strip() for x in opts}) == len(opts), f'aynı şık: {body[0]}'
        k['q'], k['o'] = md(soru[:i]), [[okuma.inline(x[2:].strip()), int(x[0] == '+')] for x in opts]
    else:
        i = next(n for n, x in enumerate(soru) if re.match(r'^1\. ', x))
        k['q'], k['d'] = md(soru[:i]), [okuma.inline(re.sub(r'^\d+\. ', '', x)) for x in soru[i:] if x.strip()]
        assert len(k['d']) >= 3, body[0]
    if 'N' in bolum:
        k['n'] = md(bolum['N'])
    return k


def main():
    src = Path(sys.argv[1])
    metin = re.sub(r'^([CN]): ```', r'\1:\n```', (src / 'tekrar.md').read_text(encoding='utf-8'), flags=re.M)
    lines = metin.split('\n')
    assert lines[0].startswith('# ')
    data = {'ad': lines[0][2:], 'yontem': '', 'konular': []}
    kume, code = [('yontem', [])], False
    for line in lines[1:]:
        if line.startswith('```'):
            code = not code
        if not code and (m := re.match(r'^## (\d+) (.+)$', line)):
            kume.append(('konu', [int(m[1]), m[2]], []))
        elif not code and (m := KART.match(line)):
            kume.append(('kart', m[1], m[2], [m[3]]))
        else:
            kume[-1][-1].append(line)
    for x in kume:
        if x[0] == 'yontem':
            data['yontem'] = md(x[1])
        elif x[0] == 'konu':
            no, ad = x[1]
            ch = f'ch{no:02}'
            data['konular'].append({'no': no, 'ad': ad, 'okuma': ch, 'oku': harita(src / f'{ch}.md') + md(x[2]), 'kartlar': []})
        else:
            konu = data['konular'][-1]
            konu['kartlar'].append(kart(x[1], x[2], x[3], konu['no']))
    ids = [c['id'] for k in data['konular'] for c in k['kartlar']]
    assert len(ids) == len(set(ids)), 'aynı soru iki kez yazılmış'
    out = okuma.OUT.parent / 'tekrar.json'
    out.parent.mkdir(parents=True, exist_ok=True)
    for yol, acik, *_ in okuma.OZEL.get(f'{okuma.COURSE}/tekrar', []):  # kişisel metnin aslı veritabanında: açık dosyaya nötr hâli yazılır
        hedef = data
        for k in yol[:-1]:
            hedef = hedef[k]
        assert yol[-1] in hedef, yol
        hedef[yol[-1]] = acik
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    for k in data['konular']:
        assert k['kartlar'] and k['oku'], k['ad']
    print(okuma.COURSE, len(data['konular']), 'konu', len(ids), 'kart ·', ' '.join(str(len(k['kartlar'])) for k in data['konular']))


if __name__ == '__main__':
    main()
