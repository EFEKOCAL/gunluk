"""Bölüm anlatımlarını (markdown) Kalıcı'nın okuma sayfalarına (JSON + HTML) çevirir.

Kullanım:  python scripts/okuma-uret.py "<anlatimlar klasörü>" [ders kimliği] [bölüm no ...]
Bölüm numarası verilmezse dersin bütün bölümleri üretilir.
Metne dokunmaz: yalnızca biçimi HTML'e çevirir ve kavram sayfalarına böler.
Yalnızca bu anlatımlarda geçen markdown yapıları desteklenir.
"""
import html
import json
import re
import sys
from pathlib import Path

from PIL import Image

COURSE = sys.argv[2] if len(sys.argv) > 2 else 'isletim-sistemleri'
OUT = Path(__file__).resolve().parent.parent / 'public/kalici/content' / COURSE / 'okuma'
PDF = {str(n): f'ch{n:02}_TR.pdf' for n in range(1, 11)} | {'7': 'ch07.pdf', '11': 'ch11.pdf', 'R': 'RAID_Ch11_TR.pdf'}  # 12–14: kaynağı tek PDF olmayan bölümler
SAME = '<!-- ayni-sayfa -->'  # üst satırında bu olan başlık yeni sayfa açmaz
# "Yaz ve geç" işaretleri: <!-- yaz: ad --> … <!-- /yaz --> deftere yazılacak kutu, <!-- sonra: ad --> … <!-- /sonra --> vakit kalırsa,
# <!-- coz: ad --> … <!-- /coz --> yalnız deftere bakarak çözülecek soru (bölüm başına bir tane; cevabı kapalı <details>'te kalır).
# <!-- oku: ad --> … <!-- /oku --> okunup anlaşılacak, deftere geçirilmeyecek kod.
# Bir başlığın gövdesi içinde kalırlar (başlığı kapsamazlar); "Tüm kaynaklar" görünümünde görünmezler.
KATMAN = re.compile(r'^<!-- (yaz|oku|sonra|coz): (.+) -->$')
# Aslı veritabanında duran kişisel sayfalar: açık dosyadaki nötr hâllerinin üstüne yazılmaz. Dosya yoksa üretim durur.
OZEL = json.loads((Path(__file__).resolve().parent.parent / '.private/ozel-icerik.json').read_text(encoding='utf-8'))
# Bölümleri PDF'lerle bire bir olmayan dersler: başlık sonunda kaynak kısaltması yazar, (K s.3–6)
KAYNAK = {
    'algoritma-analizi': {
        'H': 'algoritma_analizi_H1_H2_.pdf', 'P': 'Algoritma Performansı.pdf',
        'Ö': 'Özyinelemeli Algoritmaların Matematiksel Analizi.pdf', 'K': 'Kaba Kuvvet Algoritmaları.pdf',
        'A': 'Azalt ve Fethet Algoritmaları.pdf', 'B': 'Böl Fethet Algoritmaları.pdf',
        'D': 'Dönüştür ve Fethet Algoritmaları.pdf', 'Z': 'Alan – Zaman Takası Algoritmaları.pdf',
        'G': 'ac_gozlu_algoritmalar.pdf', 'P2': 'dinamikprogramlama.pdf',
        'LP': 'DogrusalProgramlama.pdf (geçen yılın sınıfı)',
    },
    'nyp-java': {
        'S1': 'Slide01_BPII.pdf', 'S2': 'Slide02_BPII.pdf', 'S3': 'Slide03_BPII.pdf', 'S4': 'Slide04_BPII.pdf',
        'S5': 'Slide05_BPII.pdf', 'F': '16slide.pdf', 'R': '18slide_Recursive.pdf', 'T': 'Sunum.html (seminer)',
        'V': 'NYP_AraSinavTaslak_2025_2026.docx', 'L1': 'NYP-hafta1.pptx', 'L3': 'NYP_Hafta3.pptx',
        'L31': 'NYP_Hafta3.1.pptx', 'L4': 'NYP_4.pptx', 'LI': 'JavaInterface.pptx', 'LR': 'NYP.pptx (özyineleme labı)',
        'LF': 'NYP_JavaFx.pptx', 'G': '19slide_Generic', 'D': 'Design_patterns',
    },
    'sinyaller-ve-sistemler': {'N': 'Ömer Akgün ders notu'},
    'yapay-sinir-aglari': {
        'P1': '1_AI.pptx', 'P2': '2_YSA_Giris.pptx', 'P3': '3_Tek_katmanli_algilayicilar.pdf',
        'P4': '4_cokkatmanlialgilayicilar.pdf', 'X': 'ÇKA ile XOR Problemi.pptx',
        'P7': '7_ANN.pdf', 'U7': '7_1_ANNUygulama.pdf', 'P8': '8_CNN.pdf', 'U8': '8_1_BuildCNN.pdf',
        'P9': '9_RNN.pdf', 'U9': '9_1_BuildRNN.pdf',
    },
    'mikrodenetleyiciler': {
        'H1': 'Hafta 1–2', 'H3': 'Hafta 3', 'H4': 'Hafta 4–5', 'H6': 'Hafta 6', 'H7': 'Hafta 7 (4 Kasım, ADC)',
        'H7b': 'Hafta 7 (11 Kasım, 7 segment)', 'H10': 'Hafta 10', 'H11': 'Hafta 11', 'H12': 'Hafta 12',
        'H13': 'Hafta 13', 'D1': 'Deney 1 föyü', 'D2': 'Deney 2 föyü', 'D3': 'Deney 3 föyü', 'D4': 'Deney 4 föyü',
        'D5': 'Deney 5 föyü', 'D6': 'Deney 6 föyü', 'D7': 'Deney 7 föyü', 'D8': 'Deney 8 föyü',
    },
    'ataturk-ilkeleri': {
        'D1': 'ATA121_01 Türk Devrimi', 'D2': 'ATA121_02 Batı Uygarlığı', 'D3': 'ATA121_03 Osmanlı Devleti',
        'D4': 'ATA121_04 Tanzimat ve Meşrutiyet', 'D5': 'ATA121_05 II. Meşrutiyet ve sonrası',
        'D6': 'ATA121_06 I. Dünya Savaşı', 'D7': 'ATA121_07 Ermeni meselesi',
    },
}.get(COURSE, {})
BIR = r'(?:' + '|'.join(KAYNAK) + r') s\.\d+(?:(?:–|, )\d+)*'  # K s.3–6
SRC = re.compile(rf' \(({BIR}(?:, {BIR})*)\)$') if KAYNAK else None
# Başlık sonundaki slayt yeri: (9.30), (9.30–9.32), (6.59, 6.61), (R.5) RAID dosyası, (11.39, R.15–R.17)
SLIDES = re.compile(r' \(((?:\d+|R)\.\d+(?:(?:–|, )(?:\d+|R)\.\d+)*)\)$')

# Tanım kaynağı olarak canlı bağlantı verilebilen siteler
SITELER = '|'.join(re.escape(x) for x in (
    'docs.oracle.com', 'openjfx.io', 'refactoring.guru', 'microservices.io',
    'pages.cs.wisc.edu', 'www.os-book.com', 'man7.org', 'pubs.opengroup.org', 'docs.kernel.org', 'learn.microsoft.com',
    'algs4.cs.princeton.edu', 'xlinux.nist.gov', 'ocw.mit.edu', 'cp-algorithms.com', 'mitpress.mit.edu',
    'ccrma.stanford.edu', 'www.dspguide.com', 'mathworld.wolfram.com', 'lpsa.swarthmore.edu',
    'www.deeplearningbook.org', 'neuralnetworksanddeeplearning.com', 'cs231n.github.io', 'd2l.ai', 'keras.io', 'developers.google.com',
    'ww1.microchip.com', 'onlinedocs.microchip.com', 'www.microchip.com', 'developerhelp.microchip.com',
    'ataturkansiklopedisi.gov.tr', 'islamansiklopedisi.org.tr', 'www.ttk.gov.tr', 'ttk.gov.tr', 'www.atam.gov.tr', 'atam.gov.tr',
    'www.tbmm.gov.tr', 'www.mfa.gov.tr', 'www.britannica.com',
))

ALLOWED = r'</?(?:b|code|br|sub|sup|summary|details)>'
ITEM = re.compile(r'^([-*]|(\d+)\.) +(.*)$')


def inline(text):
    stash = []

    def keep(s):
        stash.append(s)
        return f'\0{len(stash) - 1}\0'

    text = re.sub(r'`([^`]+)`', lambda m: keep(f'<code>{html.escape(m[1].replace(chr(92) + "|", "|"), quote=False)}</code>'), text)
    text = re.sub(ALLOWED, lambda m: keep(m[0]), text)
    text = re.sub(r'\[([^\]]+)\]\((https://(?:www\.youtube\.com/watch\?v=[\w-]+|(?:' + SITELER + r')/[\w./~#%?=-]*))\)',  # yalnız izleme önerisi ve tanım kaynağı canlı bağlantı olur
                  lambda m: keep(f'<a href="{m[2]}" target="_blank" rel="noopener">') + m[1] + keep('</a>'), text)
    text = re.sub(r'\[([^\]]+)\]\([^)\s]+\)', r'\1', text)  # yerel dosya bağlantısı: yalnız yazısı
    text = html.escape(text.replace('\\|', '|'), quote=False)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])', r'<em>\1</em>', text)
    while '\0' in text:
        text = re.sub(r'\0(\d+)\0', lambda m: stash[int(m[1])], text)
    return text


def cells(row):
    return [c.strip() for c in re.split(r'(?<!\\)\|', row.strip().strip('|'))]


def starts_block(line):
    return bool(ITEM.match(line)) or line.startswith(('```', '>', '|', '#', '<!--', '<details', '</details', '<summary')) or line == '---'


def node(text):
    """Harita düğümü: ilk parça ana yazı, iki boşluktan sonrası soluk not. 2^n üst simge olur."""
    text = re.sub(r'\^\(([^)]*)\)|\^(\w+)', lambda m: f'<sup>{m[1] or m[2]}</sup>', html.escape(text, quote=False))
    main, *note = re.split(r' {2,}', text.strip())
    note = ' · '.join(note)
    return main + (f' <span class="rd-note">{note if note[0] == "→" else "· " + note}</span>' if note else '')


def tree(lines):
    """```harita bloğu: ├─ └─ ile çizilmiş ağacı iç içe listeye çevirir (telefonda satır kırılabilsin)."""
    out, cols = [], []  # cols: açık listelerin dal sütunları

    def close(col):
        while cols and cols[-1] > col:
            out.append('</li></ul>')
            cols.pop()

    for line in lines:
        text = line.strip(' │')
        if not text:
            continue
        if m := re.search('[├└]─ ?', line):
            close(m.start())
            if cols and cols[-1] == m.start():
                out.append('</li>')
            else:
                out.append('<ul>')
                cols.append(m.start())
            out.append(f'<li>{node(line[m.end():])}')
        elif cols and len(line) - len(line.lstrip(' │')) > 1:
            out.append(f' <span class="rd-note">· {node(text)}</span>')  # önceki düğümün devamı
        else:
            close(-1)
            out.append(f'<p>{node(text)}</p>')
    close(-1)
    return f'<div class="rd-tree">{"".join(out)}</div>'


def resim(ad):
    """Ders klasörünün gorsel/ altındaki dosya: (adres, en, boy). Dosyaları gorsel-kes.py üretir."""
    with Image.open(OUT.parent / 'gorsel' / ad) as im:
        return f'content/{COURSE}/gorsel/{ad}', *im.size


def resimler(lines):
    """```resim bloğu, satır başına `dosya.webp | alt yazı`. Birden çok satır yan yana durur."""
    out = []
    for line in lines:
        ad, _, yazi = line.partition('|')
        src, w, h = resim(ad.strip())
        duz = html.escape(re.sub(r'[*`]|<[^>]+>', '', yazi.strip()))
        out.append(f'<div class="rd-resim"><img src="{src}" width="{w}" height="{h}" alt="{duz}" loading="lazy"><p>{inline(yazi.strip())}</p></div>')
    return f'<div class="rd-resimler">{"".join(out)}</div>'


def adimlar(lines):
    """```adimlar bloğu: ilk satır başlık, sonrakiler `dosya.webp | açıklama | soru`. Soru varsa adım, cevabı istenince açılır (adim.js)."""
    out = []
    for line in lines[1:]:
        ad, yazi, *soru = [x.strip() for x in line.split(' | ')]
        assert out or not soru, f'{lines[0]}: ilk adımda soru olmaz (gösterilecek önceki resim yok)'
        out.append([*resim(ad), inline(yazi), inline(soru[0]) if soru else ''])
    return f'<div data-gorsel="adimlar" data-ad="{html.escape(lines[0])}" data-adim="{html.escape(json.dumps(out, ensure_ascii=False))}"></div>'


def videolar(lines):
    """```video bloğu, satır başına `YouTube adresi | ad | kanal | ne için, hangi dakika`. Adresteki t= başlangıç saniyesidir."""
    out = []
    for line in lines:
        url, ad, kanal, *yazi = [x.strip() for x in line.split(' | ')]
        m = re.fullmatch(r'https://www\.youtube\.com/watch\?v=([\w-]{11})(?:&t=(\d+)s?)?', url)
        assert m, f'video adresi: {url}'
        a = {'yt': m[1], 'bas': m[2] or '', 'ad': ad, 'kanal': kanal, 'not': yazi[0] if yazi else ''}
        out.append('<div data-gorsel="video" ' + ' '.join(f'data-{k}="{html.escape(v)}"' for k, v in a.items()) + '></div>')
    return ''.join(out)


def blocks(lines, tight=False):
    out, i, n = [], 0, len(lines)
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
        elif line.startswith('```'):
            j = i + 1
            while not lines[j].startswith('```'):
                j += 1
            if line == '```gorsel':  # etkileşimli görsel: içindeki satır gorsel.js'teki addır
                out.append(f'<div data-gorsel="{html.escape(lines[i + 1].strip())}"></div>')
                i = j + 1
                continue
            if yap := {'```resim': resimler, '```adimlar': adimlar, '```video': videolar}.get(line):
                out.append(yap([x for x in lines[i + 1:j] if x.strip()]))
                i = j + 1
                continue
            code = html.escape('\n'.join(lines[i + 1:j]), quote=False)
            out.append(tree(lines[i + 1:j]) if line == '```harita' else f'<pre><code>{code}</code></pre>')
            i = j + 1
        elif m := KATMAN.match(line):
            j = lines.index(f'<!-- /{m[1]} -->', i)
            out.append(f'<div class="rd-{m[1]}" data-ad="{html.escape(m[2])}">{blocks(lines[i + 1:j])}</div>')
            i = j + 1
        elif line == '---':
            out.append('<hr>')
            i += 1
        elif m := re.match(r'(#{1,4}) (.*)', line):
            level = max(2, len(m[1]))
            if SRC and (src := SRC.search(m[2])):
                yer = re.sub(r'(\S+) s\.', lambda k: KAYNAK[k[1]] + ' · slayt ', re.sub(rf', (?={BIR})', '; ', src[1]))
                out.append(f'<div class="rd-src">{yer}</div>')
                m = re.match(r'(#{1,4}) (.*)', SRC.sub('', line))
            if slides := SLIDES.search(m[2]):
                parts = {}  # aynı başlıkta iki dosya olabilir: her dosya kendi slaytlarıyla
                for x in slides[1].split(', '):
                    parts.setdefault(x.split('.')[0], []).append(x.replace('R.', ''))
                src = ' · '.join(f'{PDF[k]} · slayt {", ".join(v)}' for k, v in parts.items())
                out.append(f'<div class="rd-src">{src}</div>')
            hoca = ' class="rd-hoca"' if COURSE == 'isletim-sistemleri' and m[2].startswith('Hocanın sorusu') and 'sorumluluk dışı' not in m[2] else ''  # "Sınavda çıkabilir" işareti (gorunum.css)
            out.append(f'<h{level}{hoca}>{inline(SLIDES.sub("", m[2]))}</h{level}>')
            i += 1
        elif line.startswith('>'):
            j = i
            while j < n and lines[j].startswith('>'):
                j += 1
            out.append(f'<blockquote>{blocks([re.sub(r"^> ?", "", x) for x in lines[i:j]])}</blockquote>')
            i = j
        elif line.startswith('|') and i + 1 < n and re.match(r'^\|[\s:|-]+$', lines[i + 1]):
            head = cells(line)
            j = i + 2
            rows = []
            while j < n and lines[j].startswith('|'):
                row = cells(lines[j])
                assert len(row) == len(head), f'tablo sütun sayısı tutmuyor: {lines[j]}'
                rows.append('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in row) + '</tr>')
                j += 1
            th = ''.join(f'<th>{inline(c)}</th>' for c in head)
            out.append(f'<div class="rd-table"><table><thead><tr>{th}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>')
            i = j
        elif line.startswith(('<details', '</details', '<summary')):
            out.append(inline(line))
            i += 1
        elif m := ITEM.match(line):
            ordered = m[2] is not None
            items, number = [], int(m[2] or 0)
            while i < n and (m := ITEM.match(lines[i])) and (m[2] is not None) == ordered:
                assert not ordered or int(m[2]) == number + len(items), f'numara atlıyor: {lines[i]}'
                body = [m[3]]
                i += 1
                while i < n and (lines[i].startswith('  ') or (not lines[i].strip() and i + 1 < n and lines[i + 1].startswith('  '))):
                    body.append(lines[i])
                    i += 1
                rest = [x for x in body[1:] if x.strip()]
                cut = min((len(x) - len(x.lstrip()) for x in rest), default=0)
                items.append(f'<li>{blocks([body[0]] + [x[cut:] for x in body[1:]], tight=True)}</li>')
                k = i
                while k < n and not lines[k].strip():
                    k += 1
                if k < n and (nxt := ITEM.match(lines[k])) and (nxt[2] is not None) == ordered:
                    i = k
            tag = 'ol' if ordered else 'ul'
            start = f' start="{number}"' if ordered and number != 1 else ''
            out.append(f'<{tag}{start}>{"".join(items)}</{tag}>')
        else:
            j = i + 1
            while j < n and lines[j].strip() and not starts_block(lines[j]):
                j += 1
            text = inline(' '.join(x.strip() for x in lines[i:j]))
            out.append(text if tight and not out else f'<p>{text}</p>')
            i = j
    return ''.join(out)


def units(lines):
    """Metni başlıklardan kavramlara ayırır: (aynı sayfada mı, satırlar). Gövdesi olmayan başlık sonraki kavrama eklenir."""
    result, cur, cur_same, same, code = [], [], False, False, False
    for line in lines:
        if line.startswith('```'):
            code = not code
        if line == SAME:
            same = True
            continue
        if not code and re.match(r'#{1,3} ', line):
            if any(x.strip() and x != '---' and not x.startswith('#') for x in cur):
                result.append((cur_same, cur))
                cur = []
            if not cur:
                cur_same = same
            same = False
        cur.append(line)
    return result + [(cur_same, cur)]


def build(path, ch):
    lines = path.read_text(encoding='utf-8').split('\n')
    assert lines[0].startswith(f'# Bölüm {ch}: '), f'{path.name}: ilk satır bölüm başlığı değil'
    pages = []
    for same, body in units(lines[1:]):
        if not (same and pages):
            pages.append({'toc': [], 'html': ''})
        content = blocks(body)
        pages[-1]['toc'] += [[int(n), t] for n, t in re.findall(r'<h([23])[^>]*>(.*?)</h', content)]
        pages[-1]['html'] += f'<section class="rd-u">{content}</section>'
    data = {'title': f'Bölüm {ch} ({PDF[str(ch)]})' if COURSE == 'isletim-sistemleri' and str(ch) in PDF else f'Bölüm {ch}', 'name': lines[0][2:], 'pages': pages}
    hedef = OUT / f'ch{ch:02}.json'
    if hedef.exists():
        eski = json.loads(hedef.read_text(encoding='utf-8'))['pages']
        for yol, *_ in OZEL.get(f'{COURSE}/okuma/ch{ch:02}', []):
            k = yol[1]
            assert pages[k]['toc'] == eski[k]['toc'], f'{path.name}: kişisel sayfanın yeri değişmiş (sayfa {k + 1})'
            pages[k] = eski[k]
    hedef.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    return data


if __name__ == '__main__':
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for ch in map(int, sys.argv[3:]) if len(sys.argv) > 3 else range(1, 21):
        path = src / f'ch{ch:02}.md'
        if path.exists():
            print(ch, len(build(path, ch)['pages']), 'sayfa')
