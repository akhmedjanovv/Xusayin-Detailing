#!/usr/bin/env python3
"""Mashina rasmlari: Wikimedia Commons fotosi -> fonsiz WebP (public/cars/<slug>.webp)
va lib/shared/carPhotoIndex.ts + lib/shared/carPhotoCredits.ts.

Qaysi model qaysi fotodan olinishi photos.json da yozilgan (fayl, muallif, litsenziya,
ko'zgu aks ettirish `flip`, fonni olib tashlash modeli `matting`). Hamma mashina bir xil
tomonga (oldi chapga) qaragan bo'lishi kerak — yangi rasm qo'shganda `flip` ni tekshiring.

Kerak: Python 3.10+ va `pip install rembg pillow scipy` (onnxruntime bilan, modellar
birinchi ishga tushganda yuklanadi). Tarmoq: commons.wikimedia.org (rasmlar thumb.php orqali).

  python3 scripts/car-photos/build.py                 # yetishmayotgan rasmlar + TS fayllar
  python3 scripts/car-photos/build.py --force "Kia K5" # shu model rasmini qayta yaratish
  python3 scripts/car-photos/build.py --index-only    # faqat TS fayllar

Oraliq fayllar (yuklangan foto, kesilgan PNG) CAR_PHOTOS_CACHE papkasida saqlanadi
(standart: /tmp/car-photos-cache).
"""
import io, json, os, re, sys, time, tempfile, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'cars')
CACHE = os.environ.get('CAR_PHOTOS_CACHE', os.path.join(tempfile.gettempdir(), 'car-photos-cache'))
UA = 'CarPhotoCatalog/1.0 (offline image catalog builder)'
W, H = 480, 240  # 2:1 tuval, mashina pastki chetga tekislanadi


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


_last = [0.0]


def fetch(title, width=960, tries=8):
    """Commons faylining kichraytirilgan nusxasi (so'rovlar orasida pauza, 429 da kutadi)."""
    name = title[5:] if title.startswith('File:') else title
    url = 'https://commons.wikimedia.org/w/thumb.php?' + urllib.parse.urlencode({'f': name.replace(' ', '_'), 'w': width})
    for _ in range(tries):
        wait = 1.6 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                if not r.headers.get('content-type', '').startswith('image/'):
                    raise ValueError('rasm emas')
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                raise SystemExit(f'Topilmadi: {title} (HTTP {e.code})')
            ra = e.headers.get('retry-after') if e.headers else None
            time.sleep(int(ra) + 1 if ra and ra.isdigit() else 8)
        except Exception:
            time.sleep(4)
    raise SystemExit(f'Yuklab bo\'lmadi: {title}')


def cutout(src_bytes, matting, sessions):
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    from rembg import new_session, remove

    im = Image.open(io.BytesIO(src_bytes))
    if im.mode in ('P', 'LA', 'RGBA'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, (235, 235, 235))
        bg.paste(im, mask=im.getchannel('A'))
        im = bg
    im = im.convert('RGB')
    if matting not in sessions:
        sessions[matting] = new_session(matting)
    rgba = remove(im, session=sessions[matting], post_process_mask=True)

    # Faqat asosiy mashina qoladi: eng katta bo'lak + uning ichidagi mayda bo'laklar; oynalardagi teshiklar to'ldiriladi
    a = np.array(rgba.getchannel('A')).astype(np.float32)
    mask = a > 127
    lab, n = ndimage.label(mask)
    if n == 0:
        raise SystemExit('Mashina topilmadi')
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    big = int(np.argmax(sizes)) + 1
    ys, xs = np.where(lab == big)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    px, py = (x1 - x0) * 0.04, (y1 - y0) * 0.04
    keep = np.zeros_like(mask)
    for i in range(1, n + 1):
        if i != big and sizes[i - 1] < sizes[big - 1] * 0.01:
            continue
        cy, cx = ndimage.center_of_mass(mask, lab, i)
        if i == big or (x0 - px <= cx <= x1 + px and y0 - py <= cy <= y1 + py):
            keep |= lab == i
    filled = ndimage.binary_fill_holes(keep)
    near = ndimage.binary_dilation(filled, iterations=3)
    a = np.where(filled & ~keep, 255.0, np.where(near, a, 0.0))
    out = np.array(rgba)
    out[..., 3] = a.clip(0, 255).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    return img.crop(Image.fromarray((a > 8).astype(np.uint8) * 255).getbbox())


def compose(car, flip, dest):
    from PIL import Image

    if flip:
        car = car.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    k = min(W * 0.98 / car.width, H * 0.97 / car.height)
    car = car.resize((max(1, round(car.width * k)), max(1, round(car.height * k))), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.paste(car, ((W - car.width) // 2, H - car.height - 2), car)
    canvas.save(dest, 'WEBP', quality=80, method=6)


def ts(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"


def write_index(data):
    photos = data['photos']
    lines = [
        '// Avtomatik yaratiladi: scripts/car-photos/build.py (qo\'lda o\'zgartirmang, photos.json ni tahrirlang).',
        '// Model nomi -> public/cars/<fayl>.webp. Rasmlar Wikimedia Commons\'dan (erkin litsenziya), fonlari olib tashlangan;',
        '// mualliflar va litsenziyalar: carPhotoCredits.ts',
        "import type { CarClassKey } from './types';",
        '',
        'export const CAR_PHOTO: Record<string, string> = {',
    ]
    for p in photos:
        for m in p['models']:
            lines.append(f'  {ts(m)}: {ts(slug(p["models"][0]))},')
    lines += ['};', '', "/** Model topilmasa — mashina turi bo'yicha umumiy rasm */", 'export const CLASS_PHOTO: Record<CarClassKey, string> = {']
    for k, m in data['classDefault'].items():
        lines.append(f'  {k}: {ts(slug(m))},')
    lines += ['};', '']
    open(os.path.join(ROOT, 'lib', 'shared', 'carPhotoIndex.ts'), 'w').write('\n'.join(lines))

    lines = [
        '// Avtomatik yaratiladi: scripts/car-photos/build.py — mashina rasmlarining mualliflari va litsenziyalari (Wikimedia Commons).',
        'export interface CarPhotoCredit {',
        '  /** public/cars/<file>.webp */',
        '  file: string;',
        "  /** Shu rasm ko'rsatiladigan modellar */",
        '  models: string[];',
        '  author: string;',
        '  license: string;',
        '  licenseUrl: string;',
        '  /** Asl fayl sahifasi */',
        '  source: string;',
        '}',
        '',
        'export const CAR_PHOTO_CREDITS: CarPhotoCredit[] = [',
    ]
    for p in photos:
        models = ', '.join(ts(m) for m in p['models'])
        lines.append(
            f'  {{ file: {ts(slug(p["models"][0]))}, models: [{models}], author: {ts(p["author"])}, license: {ts(p["license"])}, '
            f'licenseUrl: {ts(p["licenseUrl"])}, source: {ts(p["source"])} }},'
        )
    lines += ['];', '']
    open(os.path.join(ROOT, 'lib', 'shared', 'carPhotoCredits.ts'), 'w').write('\n'.join(lines))


def main():
    args = sys.argv[1:]
    data = json.load(open(os.path.join(HERE, 'photos.json')))
    if '--index-only' not in args:
        force = set(a for a in args if not a.startswith('--'))
        os.makedirs(OUT, exist_ok=True)
        os.makedirs(os.path.join(CACHE, 'src'), exist_ok=True)
        os.makedirs(os.path.join(CACHE, 'cut'), exist_ok=True)
        sessions = {}
        from PIL import Image

        for p in data['photos']:
            s = slug(p['models'][0])
            dest = os.path.join(OUT, s + '.webp')
            again = bool(force & set(p['models']))
            if os.path.exists(dest) and not again:
                continue
            cut_fp = os.path.join(CACHE, 'cut', f'{s}.{p["matting"]}.png')
            if again or not os.path.exists(cut_fp):
                src_fp = os.path.join(CACHE, 'src', s + '.img')
                if again or not os.path.exists(src_fp):
                    open(src_fp, 'wb').write(fetch(p['file']))
                cutout(open(src_fp, 'rb').read(), p['matting'], sessions).save(cut_fp)
            compose(Image.open(cut_fp).convert('RGBA'), p['flip'], dest)
            print('ok', s, flush=True)
    write_index(data)
    print('TS fayllar yangilandi')


if __name__ == '__main__':
    main()
