// Rasmlarni saqlash va ko'rsatish.
// Portfolio va xizmat rasmlari bazada saqlanadi (CDN orqali keshlanadi).
// Cheklar va foto-hisobotlar Telegram'ga yuborilgach, bazadan tozalanadi va Telegram orqali ko'rsatiladi.
import crypto from 'node:crypto';
import { one, q } from './db';
import { bad, notFound } from './http';
import { downloadFile, sign, verifySig } from './telegram';

export type ImageKind = 'public' | 'receipt' | 'report' | 'broadcast';
const PRIVATE: ImageKind[] = ['receipt', 'report'];
export const MAX_IMAGE_BYTES = 3_500_000;

export function sniffMime(buf: Uint8Array): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50)
    return 'image/webp';
  return null;
}

export async function readImageBody(req: Request): Promise<{ bytes: Buffer; mime: string }> {
  const ab = await req.arrayBuffer();
  if (!ab.byteLength) throw bad('Rasm yuborilmadi');
  if (ab.byteLength > MAX_IMAGE_BYTES) throw bad('Rasm hajmi juda katta');
  const bytes = Buffer.from(ab);
  const mime = sniffMime(bytes);
  if (!mime) throw bad('Faqat rasm (JPG, PNG yoki WEBP) yuklash mumkin');
  return { bytes, mime };
}

export async function saveImage(bytes: Buffer, mime: string, kind: ImageKind): Promise<string> {
  const id = crypto.randomBytes(12).toString('base64url');
  await q(`INSERT INTO images (id, kind, mime, data, size) VALUES ($1, $2, $3, $4, $5)`, [
    id,
    kind,
    mime,
    bytes.toString('base64'),
    bytes.length,
  ]);
  return id;
}

export function imageUrl(id: string | null | undefined, kind: ImageKind = 'public'): string | null {
  if (!id) return null;
  return PRIVATE.includes(kind) ? `/api/img/${id}?s=${sign(`img:${id}`)}` : `/api/img/${id}`;
}

export async function imageBlob(id: string): Promise<Blob | null> {
  const r = await one<{ data: string | null; mime: string }>(`SELECT data, mime FROM images WHERE id = $1`, [id]);
  if (!r?.data) return null;
  return new Blob([Buffer.from(r.data, 'base64')], { type: r.mime });
}

export async function setImageFileId(id: string, fileId: string) {
  await q(`UPDATE images SET file_id = $2 WHERE id = $1 AND file_id IS NULL`, [id, fileId]);
}

export async function deleteImage(id: string | null | undefined) {
  if (id) await q(`DELETE FROM images WHERE id = $1`, [id]);
}

export async function serveImage(id: string, sig: string | null): Promise<Response> {
  const r = await one<{ kind: ImageKind; mime: string; data: string | null; file_id: string | null }>(
    `SELECT kind, mime, data, file_id FROM images WHERE id = $1`,
    [id],
  );
  if (!r) throw notFound('Rasm topilmadi');
  const isPrivate = PRIVATE.includes(r.kind);
  if (isPrivate && !verifySig(`img:${id}`, sig)) throw notFound('Rasm topilmadi');
  const cache = isPrivate ? 'private, max-age=86400' : 'public, max-age=31536000, s-maxage=31536000, immutable';
  if (r.data) {
    return new Response(Buffer.from(r.data, 'base64'), {
      headers: { 'Content-Type': r.mime, 'Cache-Control': cache },
    });
  }
  if (r.file_id) {
    const res = await downloadFile(r.file_id);
    if (!res.ok || !res.body) throw notFound('Rasm topilmadi');
    return new Response(res.body, {
      headers: { 'Content-Type': res.headers.get('content-type') || 'image/jpeg', 'Cache-Control': cache },
    });
  }
  throw notFound('Rasm topilmadi');
}
