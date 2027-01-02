"""Memeriksa rekaman pembukaan aplikasi, frame demi frame.

Pemakaian: periksa-splash.py <folder frame> <warna heksadesimal>
Sejak warna tema pertama kali memenuhi layar sampai layar pembuka selesai: latarnya tidak boleh berganti,
logonya tidak boleh hilang atau meredup, dan letaknya tidak boleh melompat ke atas atau ke bawah.
"""
import glob
import sys

from PIL import Image

folder, wanted = sys.argv[1], sys.argv[2].lstrip('#')
target = tuple(int(wanted[i : i + 2], 16) for i in (0, 2, 4))
near = lambda a, b, room: all(abs(x - y) <= room for x, y in zip(a, b))

rows = []
for path in sorted(glob.glob(f'{folder}/*.png')):
    image = Image.open(path).convert('RGB')
    w, h = image.size
    # Status bar dan navbar tidak ikut dihitung.
    spots = [(x * w // 10, y * h // 20) for x in (1, 5, 9) for y in (3, 5, 15, 17)]
    filled = sum(near(image.getpixel(p), target, 14) for p in spots) / len(spots)
    middle = image.crop((w // 10, h * 2 // 5, w * 9 // 10, h * 3 // 5))
    mw, mh = middle.size
    white = [
        i for i, p in enumerate(middle.getdata()) if min(p) > 225
    ]
    tall = [i // mw for i in white]
    center = (min(tall) + max(tall)) / 2 / h if tall else None
    # Halaman yang belum tergambar hanya satu warna dari atas ke bawah.
    body = image.crop((0, h // 10, w, h * 9 // 10))
    plain = max(high - low for low, high in body.getextrema()) < 16
    wide = [i % mw for i in white]
    span = (max(wide) - min(wide)) / w if wide else 0
    rows.append((path.rsplit('/', 1)[-1], filled, len(white) / (w * w), center, plain, span))

for row in rows:
    print('%s latar %.2f logo %.5f tengah %s polos %s lebar %.2f' % row)
start = next((i for i, r in enumerate(rows) if r[1] >= 0.99), None)
if start is None:
    sys.exit('Layar pembuka berwarna tema tidak pernah tampil.')
end = max(i for i, r in enumerate(rows) if r[1] >= 0.99)
shown = rows[start : end + 1]
logo = next((i for i, r in enumerate(shown) if r[2] > 0.0005), None)
if logo is None:
    sys.exit('Logo tidak pernah tampil.')
first = shown[logo]
problems = []
for r in shown:
    if r[1] < 0.99:
        problems.append(f'{r[0]}: latar berganti di tengah layar pembuka')
for r in shown[logo:]:
    if r[2] < first[2] * 0.75:
        problems.append(f'{r[0]}: logo meredup atau hilang')
    elif r[3] is None or abs(r[3] - first[3]) > 0.012:
        problems.append(f'{r[0]}: logo melompat')
blank = [r[0] for r in rows[end + 1 :] if r[4]]
if blank:
    problems.append(f'layar kosong setelah layar pembuka: {blank}')
if max(r[5] for r in shown) < first[5] * 2:
    problems.append('tulisan "moora" tidak muncul utuh')
if problems:
    sys.exit('\n'.join(problems))
print(f'Splash stabil di {len(shown)} frame, warna #{wanted}.')
