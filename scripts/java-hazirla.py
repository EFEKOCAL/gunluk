"""NYP anlatımındaki Java kod kutularını tek başına çalışır hâle getirir: public/kalici/content/nyp-java/calistir.json

Kullanım:  python scripts/java-hazirla.py [--ayrinti]
Kutudaki kod değişmez; gerekiyorsa main içine alınır, eksik sınıflar scripts/java-destek.json'dan altına eklenir.
Her kutu javac + java ile denenir. Anahtar, kutu metninin karması (js/java.js aynı karmayı hesaplar).
"""
import concurrent.futures as cf
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
DERS = KOK / 'public/kalici/content/nyp-java'
DESTEK = json.loads((KOK / 'scripts/java-destek.json').read_text(encoding='utf-8'))
IMPORT = 'import java.util.*;\nimport java.util.function.*;\nimport java.io.*;\n'
TIP = re.compile(r'^(?:@\w+\s+)?(?:(?:public|abstract|final|sealed|static)\s+)*(class|interface|enum|record)\s+(\w+)', re.M)
METOT = re.compile(r'^(?:(?:public|private|protected|static|final)\s+)*(?:<[^>]+>\s+)?[\w<>\[\], ?]+\s+\w+\s*\([^;{]*\)\s*(?:throws [\w, ]+)?\s*\{')
GUI = re.compile(r'javafx|javax\.swing|\bJ[A-Z]\w+|Stage|FXML|ActionEvent|ActionListener|Label\b|TextField|Button|Timer|KeyEvent|MouseEvent|MediaPlayer|ScrollBar|Slider|CheckBox|ComboBox|ListView')


def karma(s):
    h = 5381
    for b in map(ord, s):
        h = (h * 33 + b) & 0xFFFFFFFF
    return format(h, 'x')


def parcala(kod):
    """Üst düzey parçalar: ('tip'|'metot'|'ifade'|'import', metin). Süslü parantez derinliğine göre böler."""
    out, buf, derin = [], [], 0
    for satir in kod.split('\n'):
        buf.append(satir)
        yalin = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])\'|//.*', '', satir)
        derin += yalin.count('{') + yalin.count('(') - yalin.count('}') - yalin.count(')')
        bos = not yalin.strip()
        if derin <= 0 and (bos or re.search(r'[;}]\s*$', yalin)):
            derin = 0
            out.append('\n'.join(buf))
            buf = []
    if buf:
        out.append('\n'.join(buf))
    sonuc = []
    for p in out:
        govde = '\n'.join(x for x in p.split('\n') if x.strip() and not x.strip().startswith(('//', '@'))).lstrip()
        tur = ('import' if govde.startswith(('import ', 'package ')) else 'tip' if TIP.match(govde) else
               'metot' if METOT.match(govde) and not re.match(r'(if|for|while|switch|try|do|else|new|return)\b', govde) else 'ifade' if govde else 'yorum')
        sonuc.append([tur, p])
    for i, x in enumerate(sonuc):   # yorum, ardından gelen parçaya katılır
        if x[0] == 'yorum':
            x[0] = sonuc[i + 1][0] if i + 1 < len(sonuc) and sonuc[i + 1][0] != 'yorum' else (sonuc[i - 1][0] if i else 'ifade')
    return sonuc


def girinti(s, n):
    return '\n'.join(' ' * n + x if x else x for x in s.split('\n'))


def hazirla(kod, d):
    """d: java-destek.json kaydı. on/son: main'in başına/sonuna satır, ic: Main'in içine üye, ek: alta sınıf, imp: import,
    kod: baştan yazılmış program ({KUTU} yerine kutunun kendisi), beklenen: bilerek hata veren kutu, atla: düğmesiz."""
    if 'kod' in d:
        return d['kod'].replace('{KUTU}', girinti(kod, 2)) + '\n'
    ek = d.get('ek', '')
    if re.match(r'\s*1\.\s', kod):
        kod = re.sub(r'^\s*\d+\. {0,2}', '', kod, flags=re.M)
    p = parcala(kod)
    al = lambda *t: '\n'.join(x for k, x in p if k in t)
    tipler = re.sub(r'^public (?=(?:abstract |final )*(?:class|interface|enum|record) )', '', al('tip'), flags=re.M)
    metot, ifade = al('metot'), al('ifade')
    ana = re.search(r'static void main\s*\(', tipler)
    if ana:
        ad = ([m[2] for m in TIP.finditer(tipler) if m.start() < ana.start()] or ['Main'])[-1]
        if ad != 'Main' and not ifade.strip():
            ifade = f'{ad}.main(args);'
    metot = re.sub(r'^(?!.*\bstatic\b)(?=(?:(?:public|private|protected|final) )*(?:<[^>]+> )?[\w<>\[\]]+ \w+\s*\([^;]*\{)', 'static ', metot, flags=re.M)
    if not ifade.strip():
        ifade = d.get('son') or 'System.out.println("Derlendi. Buraya kendi denemeni yaz.");'
    elif 'son' in d:
        ifade = ifade.rstrip() + '\n' + d['son']
    if 'on' in d:
        ifade = d['on'] + '\n\n' + ifade.lstrip('\n')
    metot = '\n\n'.join(x for x in (d.get('ic', ''), metot) if x.strip())
    govde = (girinti(metot, 2) + '\n\n' if metot else '') + '  public static void main(String[] args) throws Exception {\n' + girinti(ifade, 4) + '\n  }'
    imp = IMPORT + d.get('imp', '') + '\n' + al('import')
    return f'{imp.rstrip()}\n\npublic class Main {{\n{govde}\n}}\n' + (f'\n{tipler.strip()}\n' if tipler.strip() else '') + (f'\n// --- Yardımcı kod: üstteki parça tek başına çalışsın diye eklendi ---\n{ek.strip()}\n' if ek else '')


def dene(is_):
    k, kod = is_
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / 'Main.java').write_text(kod, encoding='utf-8')
        ayar = dict(cwd=d, capture_output=True, text=True, encoding='utf-8', errors='replace')
        c = subprocess.run(['javac', '-J-Xshare:auto', '-J-XX:TieredStopAtLevel=1', '-encoding', 'UTF-8', '-Xlint:none', 'Main.java'], **ayar)
        if c.returncode:
            return k, 'derlenmedi', c.stderr
        try:
            r = subprocess.run(['java', '-XX:TieredStopAtLevel=1', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-cp', d, 'Main'], input='', timeout=8, **ayar)
        except subprocess.TimeoutExpired:
            return k, 'bitmedi', ''
        return k, 'tamam' if r.returncode == 0 else 'calisma-hatasi', (r.stdout + r.stderr)[:600]


def main():
    isler, bilgi = {}, {}
    for f in sorted((DERS / 'okuma').glob('ch*.json')):
        for n, s in enumerate(json.loads(f.read_text(encoding='utf-8'))['pages'], 1):
            for m in re.finditer(r'<pre><code>(.*?)</code></pre>', s['html'], re.S):
                kod = html.unescape(re.sub(r'<[^>]+>', '', m[1]))
                k = karma(kod)
                d = DESTEK.get(k, {})
                if d.get('atla') or ('kod' not in d and (GUI.search(kod) or not re.search(r'[;{]', kod))):
                    continue
                isler[k] = hazirla(kod, d)
                bilgi[k] = (f.stem, n, kod, d)
    with cf.ThreadPoolExecutor(6) as havuz:
        sonuc = {k: (a, b) for k, a, b in havuz.map(dene, isler.items())}
    ozet = {}
    for k, (durum, cikti) in sonuc.items():
        ch, n, kod, d = bilgi[k]
        ozet[durum] = ozet.get(durum, 0) + 1
        beklenen = d.get('beklenen', 'tamam')
        if durum != beklenen or '--ayrinti' in sys.argv:
            print(f'=== {k} {ch} s.{n} {durum} (beklenen {beklenen})\n{kod}\n--\n{cikti[:700]}\n')
    print(ozet)
    (DERS / 'calistir.json').write_text(json.dumps(isler, ensure_ascii=False, indent=0) + '\n', encoding='utf-8', newline='\n')


main()
