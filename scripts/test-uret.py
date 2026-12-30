"""Sınav testlerini (test.md) content/<ders>/test.json'a çevirir.

Kullanım:  python scripts/test-uret.py "<anlatimlar klasörü>" <ders kimliği>

test.md biçimi:
  ## vize Vize testi       test; ilk konudan önceki metin tanıtımıdır (markdown)
  ### 5 CPU zamanlama      Bölüm 5'in soruları
  T: soru, - yanlış, + doğru, N: açıklama      (tekrar.md ile aynı)
  A: {"alg": "srtf", "p": [[0, 8], [1, 4]]}    algoritma sorusu: yalnız sayılar, metni ve cevabı js/algo.js üretir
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


def main():
    testler, soru, code = [], None, False
    for line in (Path(sys.argv[1]) / 'test.md').read_text(encoding='utf-8').split('\n'):
        if line.startswith('```'):
            code = not code
        if not code and (m := re.match(r'^## (\w+) (.+)$', line)):
            soru = []
            testler.append({'id': m[1], 'ad': m[2], 'not': soru, 'konular': []})
        elif not code and (m := re.match(r'^### (\d+) (.+)$', line)):
            testler[-1]['konular'].append({'no': int(m[1]), 'ad': m[2], 'okuma': f'ch{int(m[1]):02}', 'sorular': []})
            soru = None
        elif not code and (m := re.match(r'^([TA]): (.*)$', line)):
            soru = [m[2]]
            testler[-1]['konular'][-1]['sorular'].append((m[1], soru))
        elif soru is not None:
            soru.append(line)
    ids = []
    for t in testler:
        t['not'] = tekrar.md(t['not'])
        for k in t['konular']:
            for i, (tur, body) in enumerate(k['sorular']):
                konu = f"{t['id']}/{k['no']}"
                if tur == 'T':
                    s = tekrar.kart('T', '', body, konu)
                    assert 'n' in s, body[0]
                    s = {x: s[x] for x in ('id', 'q', 'o', 'n')}
                else:
                    s = {'id': hashlib.md5(f'{konu}|{body[0]}'.encode()).hexdigest()[:8], 'alg': json.loads(body[0])}
                k['sorular'][i] = s
                ids.append(s['id'])
    assert len(ids) == len(set(ids)), 'aynı soru iki kez yazılmış'
    out = tekrar.okuma.OUT.parent / 'test.json'
    out.write_text(json.dumps({'testler': testler}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    for t in testler:
        print(t['ad'], sum(len(k['sorular']) for k in t['konular']), 'soru ·', ' '.join(f"{k['no']}:{len(k['sorular'])}" for k in t['konular']))


main()
