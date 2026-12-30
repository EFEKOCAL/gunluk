"""Sınav testlerini (test.md) content/<ders>/test.json'a çevirir.

Kullanım:  python scripts/test-uret.py "<anlatimlar klasörü>" <ders kimliği>

test.md biçimi:
  ## vize Vize testi       test; ilk konudan önceki metin tanıtımıdır (markdown)
  ### 5 CPU zamanlama      Bölüm 5'in soruları
  T: soru, - yanlış, + doğru, N: açıklama      (tekrar.md ile aynı)
  A: {"alg": "srtf", "p": [[0, 8], [1, 4]]}    algoritma sorusu: yalnız sayılar, metni ve cevabı js/algo.js üretir
  ### 3 Süreçler @ch15     konunun anlatımı ch03 değil ch15'te: başlığında "Bölüm 3" geçen kısım
  H: B3-1                  sonraki T'ler hocanın bu sorusunu yoklar; metni ve cevabı üst klasördeki odev-sorulari.md'den gelir
"""
import hashlib
import importlib.util
import json
import re
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location('tekrar', Path(__file__).with_name('tekrar-uret.py'))
tekrar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tekrar)


def odev(kimlik):
    """odev-sorulari.md'deki soru: başlığı, metni ve cevabı."""
    metin = (Path(sys.argv[1]).parent / 'odev-sorulari.md').read_text(encoding='utf-8')
    m = re.search(rf'^### {kimlik}\n(.*?)(?=^##+ |\Z)', metin, re.S | re.M)
    konu = re.search(r'\*\*Konu:\*\* (.+)', m[1])[1]
    q, a = m[1].split('**Soru.** ')[1].split('**Cevap.**')
    no, sira = re.match(r'B(\d+)-(\d+)', kimlik).groups()
    ad = f'Bölüm {no} duyurusu · {konu}' if no == '7' else f'Bölüm {no} ödevi, {sira}. soru · {konu}'
    a = [x for x in a.strip().split('\n') if x != '---']
    return {'ad': ad, 'q': tekrar.md(q.strip().split('\n')), 'a': tekrar.md(a)}


def anlatim(ch, no):
    """Konunun anlatımının ilk sayfası."""
    d = json.loads((tekrar.okuma.OUT / f'{ch}.json').read_text(encoding='utf-8'))
    return next(i for i, p in enumerate(d['pages'], 1) for n, t in p['toc'] if n == 2 and f'(Bölüm {no} ' in t)


def main():
    testler, soru, code, hoca = [], None, False, None
    for line in (Path(sys.argv[1]) / 'test.md').read_text(encoding='utf-8').split('\n'):
        if line.startswith('```'):
            code = not code
        if not code and (m := re.match(r'^## (\w+) (.+)$', line)):
            soru = []
            testler.append({'id': m[1], 'ad': m[2], 'not': soru, 'konular': []})
        elif not code and (m := re.match(r'^### (\d+) (.+?)(?: @(ch\d+))?$', line)):
            konu = {'no': int(m[1]), 'ad': m[2], 'okuma': m[3] or f'ch{int(m[1]):02}'}
            if m[3]:
                konu['sayfa'] = anlatim(m[3], m[1])
            testler[-1]['konular'].append(konu | {'sorular': []})
            soru = hoca = None
        elif not code and (m := re.match(r'^H: (\S+)$', line)):
            hoca, soru = m[1], None
            testler[-1].setdefault('hoca', {})[hoca] = odev(hoca)
        elif not code and (m := re.match(r'^([TA]): (.*)$', line)):
            soru = [m[2]]
            testler[-1]['konular'][-1]['sorular'].append((m[1], soru, hoca))
        elif soru is not None:
            soru.append(line)
    ids = []
    for t in testler:
        t['not'] = tekrar.md(t['not'])
        for k in t['konular']:
            for i, (tur, body, h) in enumerate(k['sorular']):
                konu = f"{t['id']}/{k['no']}"
                if tur == 'T':
                    s = tekrar.kart('T', '', body, konu)
                    assert 'n' in s, body[0]
                    s = {x: s[x] for x in ('id', 'q', 'o', 'n')}
                else:
                    s = {'id': hashlib.md5(f'{konu}|{body[0]}'.encode()).hexdigest()[:8], 'alg': json.loads(body[0])}
                if h:
                    s['h'] = h
                k['sorular'][i] = s
                ids.append(s['id'])
    assert len(ids) == len(set(ids)), 'aynı soru iki kez yazılmış'
    out = tekrar.okuma.OUT.parent / 'test.json'
    out.write_text(json.dumps({'testler': testler}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    for t in testler:
        print(t['ad'], sum(len(k['sorular']) for k in t['konular']), 'soru ·', ' '.join(f"{k['no']}:{len(k['sorular'])}" for k in t['konular']))


main()
