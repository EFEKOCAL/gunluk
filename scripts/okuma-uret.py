"""Bölüm anlatımlarını (markdown) Kalıcı'nın okuma sayfalarına (JSON + HTML) çevirir.

Kullanım:  python scripts/okuma-uret.py "<anlatimlar klasörü>"
Metne dokunmaz: yalnızca biçimi HTML'e çevirir ve kavram sayfalarına böler.
Yalnızca bu anlatımlarda geçen markdown yapıları desteklenir.
"""
import html
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public/kalici/content/isletim-sistemleri/okuma'
PDF = {4: 'ch04_TR.pdf', 6: 'ch06_TR.pdf', 7: 'ch07.pdf', 8: 'ch08_TR.pdf', 9: 'ch09_TR.pdf', 10: 'ch10_TR.pdf'}
NOTE = {4: "Yalnızca 4.27'den sonrası"}

# Bu başlıklar yeni sayfa açmaz, bir önceki kavramın sayfasına eklenir. Anahtar: "## başlık / ### başlık" içinde geçen parça.
SAME_PAGE = {
    4: ['3.5 Intel TBB'],
    6: ['count++', 'Kritik bölüm problemi nedir', '3. Peterson çözümü (Peterson\'s Solution) / Neden gerekli',
        'Paylaşılan değişkenler', '5. Mutex kilitleri (Mutex Locks) / Neden gerekli', 'Meşgul bekleme ve spinlock',
        'Temel tanım', 'Kullanım örnekleri', 'Meşgul bekleme olmadan', 'Koşul değişkeni kullanım', '/ Kilitlenme (deadlock)',
        'Öncelik tersinmesi'],
    7: ['4.2 Giriş kümesi', '5.3 Fonksiyonel'],
    8: ['Önceki bilgin', 'Kilitlenmeli graf (8.7)', 'Döngü kuralları', 'Tut ve bekleyi', 'Geri alınamazlığı', 'Kod örneği',
        '7. Güvenli durum', '9. Talep kenarlı', '11. Veri yapıları', '13. Kaynak istek', 'P1, (1,0,2)', 'P0, (0,2,0)',
        '16. Tek örnek', '18. Tespit algoritması', 'P2, C\'den', 'Alıştırma 2 (Tespit)', '22. Kurtarma',
        '/ Alıştırma 2', '/ Kendini yokla'],
    9: ['Mantıksal adres fikri', 'Dinamik bağlama', 'Sıkıştırma (9.29)', 'Sayfalama modeli', 'Donanım (9.33)',
        'TLB ile çeviri', 'Valid-invalid', '64 bitte sorun', 'E. Sayfa tablosu yapıları / Karşılaştırma',
        'TLB, TSB ve çekirdek', 'Bağlam değişimine', 'Sayfalamalı takas', 'Bellek yöntemlerini', 'PAE (9.71)',
        'Soru 1:'],
    10: ['Paylaşım (10.6', 'Boş çerçeve listesi', 'Alıştırma A1', 'Örnek: C sayfası', 'Kirli bit (10.25)',
         'Yığın algoritmaları', 'Sayfa tamponlama', 'Uygulamalar ve ham disk', 'Çalışma kümesini izlemek',
         'Çalışma kümesi ve hata oranı', 'Linux\'ta slab', 'Ön sayfalama', 'Solaris (10.75'],
}

# Başlığında slayt numarası olmayan (ya da aralığı eksik kalan) kısımlar; PDF'ten elle eşlendi.
SLIDES = {
    7: {'4.3 Sınırlı tampon': '7.30, 7.34–7.35'},
    8: {'P1, (1,0,2)': '8.28', 'P4, (3,3,0)': '8.28', 'P0, (0,2,0)': '8.28'},
    4: {'3. Örtük': '4.33', '3.1 Thread havuzu': '4.34–4.36', '4.1 `fork()`': '4.49–4.50',
        '4.2 Sinyal': '4.51–4.52', '4.3 Thread iptali': '4.53–4.55', '4.4 Thread-yerel': '4.56',
        '4.5 Zamanlayıcı': '4.57', '5. İşletim Sistemi Örnekleri': '4.58–4.62'},
    6: {'1. Arka plan': '6.3', 'count++': '6.3', 'Yarış durumu': '6.4', '/ Kritik bölüm nedir': '6.5',
        'Kritik bölüm problemi nedir': '6.5', 'genel yapısı': '6.6', 'sağlaması gereken üç şart': '6.7', 'Kesme tabanlı': '6.8',
        'sırayla girme': '6.9–6.10', '(Peterson\'s Solution) / Ne olduğu': '6.11',
        '(Peterson\'s Solution) / Neden gerekli': '6.11', 'Paylaşılan değişkenler': '6.11', 'Algoritma (Pi': '6.12',
        'Adım adım senaryo': '6.13', 'Doğruluğu: üç şart': '6.14', 'modern mimari': '6.15–6.18',
        'Bellek modeli': '6.19–6.21', '4. Senkronizasyon donanımı': '6.22', 'Kilit değişkeni fikri': '6.23',
        '`test_and_set` komutu': '6.24–6.26', 'CAS) komutu': '6.27–6.28', 'sınırlı bekleme (slayt': '6.29',
        'Atomik değişkenler': '6.30–6.31', '(Mutex Locks) / Ne olduğu': '6.32', '(Mutex Locks) / Neden': '6.32',
        'Nasıl çalışır': '6.33', 'spinlock': '6.33', '(Semaphores) / Ne olduğu': '6.34', 'Temel tanım': '6.35',
        'Sayan ve ikili': '6.36', 'Kullanım örnekleri': '6.37', 'Semaforun gerçekleştirilmesi': '6.38',
        'Meşgul bekleme olmadan': '6.39–6.41', 'Semaforlardaki sorunlar': '6.42', '(Monitors) / Ne olduğu': '6.43–6.44',
        'Semaforla gerçekleştirme (basit': '6.45', '/ Koşul değişkenleri': '6.46–6.47',
        'Koşul değişkeni kullanım': '6.48', 'Signal sonrası': '6.49–6.51', 'x.wait(c)': '6.52–6.56',
        '(Liveness) / Ne olduğu': '6.57', 'Kilitlenme (deadlock)': '6.58', 'Açlık (starvation)': '6.59',
        'Öncelik tersinmesi': '6.61'},
}

ALLOWED = r'</?(?:b|code|br|sub|sup|summary|details)>'
ITEM = re.compile(r'^([-*]|(\d+)\.) +(.*)$')


def inline(text):
    stash = []

    def keep(s):
        stash.append(s)
        return f'\0{len(stash) - 1}\0'

    text = re.sub(r'`([^`]+)`', lambda m: keep(f'<code>{html.escape(m[1].replace(chr(92) + "|", "|"), quote=False)}</code>'), text)
    text = re.sub(ALLOWED, lambda m: keep(m[0]), text)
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
    return bool(ITEM.match(line)) or line.startswith(('```', '>', '|', '#', '<details', '</details', '<summary')) or line == '---'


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
            code = html.escape('\n'.join(lines[i + 1:j]), quote=False)
            out.append(f'<pre><code>{code}</code></pre>')
            i = j + 1
        elif line == '---':
            out.append('<hr>')
            i += 1
        elif m := re.match(r'(#{1,4}) (.*)', line):
            level = max(2, len(m[1]))
            out.append(f'<h{level}>{inline(m[2])}</h{level}>')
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


def source_lines(md):
    """Baştaki oturum raporunu atar: içerik ilk "# Bölüm" başlığıyla başlar."""
    lines = md.replace('\r\n', '\n').split('\n')
    return lines[next(i for i, x in enumerate(lines) if x.startswith('# Bölüm')):]


def units(lines):
    """Metni başlıklardan kavramlara ayırır. Gövdesi olmayan başlık sonraki kavrama eklenir."""
    result, cur, key, h2, code = [], [], '', '', False
    for line in lines[1:]:
        if line.startswith('```'):
            code = not code
        sub = re.match(r'\*\*(\d\.\d .+?)\*\*(.*)$', line) if not code else None  # Bölüm 4'ün kalın alt başlıkları
        head = re.match(r'(#{1,3}) (.*)', line) if not code else None
        if head or sub:
            if any(x.strip() and x != '---' and not x.startswith('#') for x in cur):
                result.append((key, cur))
                cur = []
            title = head[2] if head else sub[1] + sub[2]
            if head and len(head[1]) < 3:
                h2 = title
                key = title
            else:
                key = f'{h2} / {title}'
            if sub:
                line = f'### {sub[1]}{sub[2]}'
        cur.append(line)
    result.append((key, cur))
    return result


def slide_label(ch, key, first_heading):
    own = key.split(' / ')[-1]
    for part, val in SLIDES.get(ch, {}).items():
        if part in (own if part[0].isdigit() else key):
            return val
    nums = re.findall(rf'(?<![\d.,]){ch}\.(\d+)(?![\d])', first_heading)
    if not nums:
        return ''
    return f'{ch}.{nums[0]}' if len(nums) == 1 else f'{ch}.{nums[0]}–{ch}.{nums[-1]}'


def build(path, ch):
    lines = source_lines(path.read_text(encoding='utf-8'))
    title = lines[0][2:]
    pages, used = [], set()
    for key, body in units(lines):
        heading = next((x for x in reversed(body) if re.match(r'#{1,3} ', x)), '') if key else ''
        slides = slide_label(ch, key, heading) if key else ''
        unit = {'slides': slides, 'html': blocks(body)}
        match = [p for p in SAME_PAGE.get(ch, []) if p in key]
        used.update(match)
        if match and pages:
            pages[-1].append(unit)
        else:
            pages.append([unit])
    unused = set(SAME_PAGE.get(ch, [])) - used
    assert not unused, f'bölüm {ch}: eşleşmeyen gruplama anahtarı {unused}'
    data = {'title': f'Bölüm {ch} ({PDF[ch]})', 'name': title, 'note': NOTE.get(ch, ''), 'source': PDF[ch], 'pages': pages}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'ch{ch:02}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    return data


if __name__ == '__main__':
    src = Path(sys.argv[1])
    for ch in PDF:
        data = build(src / f'ch{ch:02}.md', ch)
        print(ch, len(data['pages']), 'sayfa')
