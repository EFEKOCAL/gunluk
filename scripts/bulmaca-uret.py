"""Kod bulmacalarını (bulmaca.md) content/<ders>/bulmaca.json'a çevirir ve her birini gerçek Java ile sınar.

Kullanım:  python scripts/bulmaca-uret.py "<anlatimlar klasörü>" <ders kimliği>

bulmaca.md biçimi:
  ## 8 Konu adı             ch08'in bulmacaları
  H: ad                     hatayı bul · E: ad  eksiği tamamla
  I: ipucu / istenen davranış (isteğe bağlı), ardından ``` içinde kod, N: açıklama, Ç: doğru hâlinin çıktısı (birkaç satır olabilir)
  Y: ardından ``` ile görünmeyen yardımcı kod · Z: ardından ``` ile düzeltilmiş kodun tamamı (tek satır düzeltmesi yetmeyince)
Hatalı satırın altına:
  //=d düzeltme             d derlenmez, c çalışırken patlar, m çalışır ama sonucu yanlış, mx m'nin çıktıyla sınanamayanı; boşsa satır silinir
  //? neden
Başka bir satırın altına:
  //&1                      o satıra dokunmak da 1. hatayı bulmuş sayılır (derleyicinin gösterdiği başka satırlar burada yazılı olmalı)
Eksik:  ⟦cevap|başka doğru cevap⟧

Sınama: her hata, ötekiler düzeltilmişken tek başına denenir ve tam o satırda çıkmalıdır; doğru hâli derlenip Ç'yi yazmalıdır;
her boşluğun her cevabı ayrı ayrı derlenir.
"""
import concurrent.futures as cf
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('tekrar', Path(__file__).with_name('tekrar-uret.py'))
tekrar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tekrar)
md = tekrar.md

IMP = 'import java.util.*;\nimport java.io.*;\n'
IMPORT = {
    5: 'import javax.swing.*;\nimport java.awt.*;\nimport java.awt.event.*;\n',
    6: 'import javafx.application.*;\nimport javafx.stage.*;\nimport javafx.scene.*;\nimport javafx.scene.control.*;\nimport javafx.scene.layout.*;\nimport javafx.scene.media.*;\n',
}
# JavaFX kurulu değil: yalnız derleme sınaması için, kullanılan sınıfların boş hâlleri
SAHTE = {
    'javafx.application': ['public abstract class Application { public abstract void start(javafx.stage.Stage s) throws Exception; public static void launch(String... a) { } }'],
    'javafx.stage': ['public class Stage { public void setScene(javafx.scene.Scene s) { } public void setTitle(String s) { } public void show() { } }'],
    'javafx.event': ['public class ActionEvent { }', 'public interface EventHandler<T> { void handle(T t); }'],
    'javafx.beans': ['public class Sayi { public void bind(Sayi s) { } public Sayi divide(double d) { return this; } }'],
    'javafx.scene': ['public class Node { }', 'public class Parent extends Node { }', 'public class Scene { public Scene(Parent p, double a, double b) { } }'],
    'javafx.scene.layout': ['public class VBox extends javafx.scene.Parent { public VBox(double d, javafx.scene.Node... n) { } }'],
    'javafx.scene.control': [
        'public class Control extends javafx.scene.Parent { public void setText(String s) { } public String getText() { return ""; } }',
        'public class Button extends Control { public Button(String s) { } public void setOnAction(javafx.event.EventHandler<javafx.event.ActionEvent> e) { } }',
        'public class Label extends Control { public Label() { } public Label(String s) { } }', 'public class TextField extends Control { }',
        'public class ToggleGroup { }', 'public class RadioButton extends Control { public RadioButton(String s) { } public void setToggleGroup(ToggleGroup g) { } }',
        'public class Slider extends Control { public Slider(double a, double b, double c) { } public javafx.beans.Sayi valueProperty() { return null; } }'],
    'javafx.scene.media': ['public class Media { public Media(String s) { } }',
                           'public class MediaPlayer { public MediaPlayer(Media m) { } public void play() { } public javafx.beans.Sayi volumeProperty() { return null; } }'],
}
BOSLUK = re.compile(r'⟦(.+?)⟧')


def oku(metin):
    """bulmaca.md → [{no, ad, sorular: [ham bulmaca]}]"""
    konular, b, alan, kod = [], None, None, False
    for satir in metin.split('\n'):
        if satir.startswith('```'):
            kod = not kod
            if kod:
                alan = alan if alan in ('Y', 'Z') and alan not in b else 'kod'
                b[alan] = []
            else:
                alan = None
        elif kod:
            b[alan].append(satir)
        elif m := re.match(r'^## (\d+) (.+)$', satir):
            konular.append({'no': int(m[1]), 'ad': m[2], 'okuma': f'ch{int(m[1]):02}', 'sorular': []})
        elif m := re.match(r'^([HE]): (.+)$', satir):
            b, alan = {'t': m[1].lower(), 'ad': m[2], 'no': konular[-1]['no']}, None
            konular[-1]['sorular'].append(b)
        elif m := re.match(r'^([IN]): (.+)$', satir):
            b[m[1]] = m[2]
        elif m := re.match(r'^Ç: (.+)$', satir):
            alan, b['cikti'] = 'cikti', [m[1]]
        elif satir in ('Y:', 'Z:'):
            alan = satir[0]
        elif alan == 'cikti' and satir.strip():
            b['cikti'].append(satir)
        else:
            assert b is None or not satir.strip(), satir
    return konular


def hatalar(b):
    """Kodu işaretlerinden ayırır: b['satir'] görünen satırlar, b['h'] hatalar."""
    b['satir'], b['h'], es = [], [], []
    for x in b['kod']:
        if m := re.match(r'^//=(d|c|mx|m)(?: (.*))?$', x):
            b['h'].append({'s': len(b['satir']) - 1, 'tur': m[1], 'fix': m[2], 'es': []})
        elif x.startswith('//? '):
            b['h'][-1]['neden'] = x[4:]
        elif m := re.match(r'^//&(\d)$', x):
            es.append((int(m[1]), len(b['satir']) - 1))
        else:
            b['satir'].append(x)
    for n, s in es:
        b['h'][n - 1]['es'].append(s)
    assert all('neden' in h for h in b['h']), b['ad']
    assert 'Z' not in b or len(b['h']) == 1, b['ad']


def duzelt(b, kalsin=None):
    if 'Z' in b and kalsin is None:
        return b['Z']
    l = list(b['satir'])
    for h in b['h']:
        if h is not kalsin:
            l[h['s']] = re.match(r'\s*', l[h['s']])[0] + h['fix'] if h['fix'] else ''
    return l


def doldur(satirlar, secim=()):
    """Boşlukları ilk cevapla, secim = (sıra, cevap) ise orayı o cevapla doldurur."""
    i = -1

    def koy(m):
        nonlocal i
        i += 1
        return secim[1] if secim and secim[0] == i else m[1].split('|')[0]
    return BOSLUK.sub(koy, '\n'.join(satirlar)).split('\n')


# Tek JVM'de bütün klasörlerdeki Main.java'yı derler (her biri için ayrı javac açmak dakikalar sürüyordu)
DERLE = '''import java.io.*;
import java.nio.file.*;
import java.util.stream.*;
public class Derle {
  public static void main(String[] a) throws Exception {
    var javac = javax.tools.ToolProvider.getSystemJavaCompiler();
    Files.readAllLines(Path.of(a[0])).parallelStream().forEach(d -> {
      var err = new ByteArrayOutputStream();
      int k = javac.run(null, null, err, "-encoding", "UTF-8", "-Xlint:none", "-cp", a[1], "-d", d, d + "/Main.java");
      try { Files.write(Path.of(d, "derleme.txt"), (k + "\\n" + err).getBytes("UTF-8")); } catch (IOException e) { throw new UncheckedIOException(e); }
    });
  }
}
'''


def topluca(isler, sahte, kok):
    """isler: {(no, kaynak): çalışsın mı} → {(no, kaynak): (derleme hata satırları, çalışma hata satırları, çıktı, mesaj)}; satırlar 0'dan."""
    yer = {}
    for i, (no, kaynak) in enumerate(isler):
        yer[no, kaynak] = d = Path(kok) / str(i)
        d.mkdir()
        (d / 'Main.java').write_text(IMPORT.get(no, IMP) + kaynak, encoding='utf-8')
    (Path(kok) / 'Derle.java').write_text(DERLE, encoding='utf-8')
    (Path(kok) / 'liste.txt').write_text('\n'.join(d.as_posix() for d in yer.values()), encoding='utf-8')
    subprocess.run(['java', '-Duser.language=en', '-Dstderr.encoding=UTF-8', 'Derle.java', 'liste.txt', sahte], cwd=kok, check=True)

    def bir(k):
        d, kay = yer[k], IMPORT.get(k[0], IMP).count('\n')
        kod, _, mesaj = (d / 'derleme.txt').read_text(encoding='utf-8', errors='replace').partition('\n')
        if kod != '0':
            return k, ([int(x) - 1 - kay for x in re.findall(r'Main\.java:(\d+): error', mesaj)], [], '', mesaj)
        if not isler[k]:
            return k, ([], [], '', '')
        r = subprocess.run(['java', '-Xshare:auto', '-XX:TieredStopAtLevel=1', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-cp', str(d), 'Main'],
                           timeout=20, capture_output=True, text=True, encoding='utf-8', errors='replace')
        return k, ([], [int(x) - 1 - kay for x in re.findall(r'\(Main\.java:(\d+)\)', r.stderr)] if r.returncode else [], r.stdout.strip(), r.stderr[:400])
    with cf.ThreadPoolExecutor(6) as havuz:
        return dict(havuz.map(bir, isler))


def sina(b, sonuc):
    """Bulmacanın sorunları (boşsa sağlam). sonuc(no, kaynak, çalışsın mı) → topluca()'nın verdiği."""
    def calistir(satirlar):
        return sonuc(b['no'], '\n'.join(satirlar + b.get('Y', [])) + '\n', kos)

    kos, cikti, sorun = b['no'] not in IMPORT, '\n'.join(b.get('cikti', [])), []
    if kos and not cikti:
        sorun.append('Ç yok')

    def dogru(satirlar, ad):
        d, c, o, m = calistir(satirlar)
        if d or c or o != cikti:
            sorun.append(f'{ad}: derleme {d} çalışma {c[:3]} çıktı {o!r}\n{m}')
    if b['t'] == 'e':
        dogru(doldur(b['satir']), 'ilk cevaplar')
        for i, m in enumerate(BOSLUK.finditer('\n'.join(b['satir']))):
            for a in m[1].split('|')[1:]:
                dogru(doldur(b['satir'], (i, a)), f'boşluk {i + 1} = {a}')
        return sorun
    dogru(duzelt(b), 'doğru hâli')
    for h in b['h']:
        d, c, o, m = calistir(duzelt(b, h))
        izin = {h['s'], *h['es']}
        d = [x for x in d if x in izin or not any(x == y['s'] for y in b['h'])]   # öteki hatalı satıra sıçrayan yankı sayılmaz
        ok = {'d': bool(d) and set(d) <= izin, 'c': not d and bool(c) and bool(izin & set(c)), 'm': not d and not c and o != cikti, 'mx': not d and not c}[h['tur']]
        if not ok:
            sorun.append(f"{b['satir'][h['s']].strip()} ({h['tur']}): derleme {[b['satir'][x] if x < len(b['satir']) else x for x in d]} çalışma {c[:3]} çıktı {o!r}\n{m[:600]}")
    return sorun


def yaz(b):
    """Ekrana giden hâl."""
    k = {'id': hashlib.md5(f"{b['no']}|{b['t']}|{b['ad']}".encode()).hexdigest()[:8], 't': b['t'], 'ad': b['ad'], 'kod': b['satir']}
    if 'I' in b:
        k['i'] = md([b['I']])
    if b['t'] == 'h':
        k['h'] = [{'s': h['s'], 'tur': h['tur'][0], 'neden': md([h['neden']])}
                  | ({'es': h['es']} if h['es'] else {}) | ({} if 'Z' in b else {'fix': h['fix'] or ''}) for h in b['h']]
        if 'Z' in b:
            k['z'] = b['Z']
    if 'N' in b:
        k['n'] = md([b['N']])
    if 'cikti' in b:
        k['cikti'] = '\n'.join(b['cikti'])
    if b['no'] not in IMPORT:
        k['kos'] = 1
        if 'Y' in b:
            k['y'] = '\n'.join(b['Y'])
    return k


def main():
    konular = oku((Path(sys.argv[1]) / 'bulmaca.md').read_text(encoding='utf-8'))
    hepsi = [b for k in konular for b in k['sorular']]
    for b in hepsi:
        hatalar(b)
    with tempfile.TemporaryDirectory() as sahte:
        dosya = []
        for paket, siniflar in SAHTE.items():
            (yer := Path(sahte) / paket.replace('.', '/')).mkdir(parents=True)
            for s in siniflar:
                f = yer / (re.search(r'(?:class|interface) (\w+)', s)[1] + '.java')
                f.write_text(f'package {paket};\n{s}\n', encoding='utf-8')
                dosya.append(str(f))
        subprocess.run(['javac', '-d', sahte, *dosya], check=True)
        isler = {}
        for b in hepsi:   # ilk tur: denenecek kodları topla
            sina(b, lambda no, kaynak, kos: (isler.setdefault((no, kaynak), kos), ([], [], '', ''))[1])
        with tempfile.TemporaryDirectory() as kok:
            sonuc = topluca(isler, sahte, kok)
    bozuk = [(b, s) for b in hepsi if (s := sina(b, lambda no, kaynak, kos: sonuc[no, kaynak]))]
    print(len(isler), 'program denendi')
    for b, s in bozuk:
        print(f"=== {b['no']} {b['ad']}\n" + '\n'.join(s))
    if bozuk:
        sys.exit(f'{len(bozuk)} bulmaca sınamadan geçmedi, dosya yazılmadı')
    for k in konular:
        k['sorular'] = [yaz(b) for b in k['sorular']]
    ids = [s['id'] for k in konular for s in k['sorular']]
    assert len(ids) == len(set(ids)), 'aynı ad iki kez'
    out = tekrar.okuma.OUT.parent / 'bulmaca.json'
    out.write_text(json.dumps({'imp': IMP, 'konular': konular}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(len(ids), 'bulmaca ·', sum(b['t'] == 'h' for b in hepsi), 'hata,', sum(b['t'] == 'e' for b in hepsi), 'eksik ·', ' '.join(f"{k['no']}:{len(k['sorular'])}" for k in konular))


main()
