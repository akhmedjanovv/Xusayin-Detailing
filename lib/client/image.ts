'use client';
// Rasmni yuklashdan oldin siqish (tezroq yuklanadi, kamroq joy egallaydi)

async function loadBitmap(file: Blob): Promise<{ img: CanvasImageSource; w: number; h: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { img: bmp, w: bmp.width, h: bmp.height };
    } catch {
      /* pastdagi usul */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { img, w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function compressImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const { img, w, h } = await loadBitmap(file);
  if (!w || !h) throw new Error("Rasmni o'qib bo'lmadi");
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Rasmni qayta ishlab bo'lmadi");
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error("Rasmni qayta ishlab bo'lmadi");
  return blob;
}
