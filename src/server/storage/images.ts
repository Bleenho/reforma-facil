import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // antes de reduzir
export const MAX_SIDE = 1600;

const ACCEPTED = new Set(["jpeg", "png", "webp", "heif", "avif"]);
// Até ~24 megapixels (foto de celular comum); evita imagem "bomba" que ocupa muita memória.
const MAX_PIXELS = 24_000_000;
// Uma imagem por vez por processo: a VPS é compartilhada com outros serviços.
sharp.concurrency(1);

export type ProcessedImage = { body: Buffer; contentType: "image/jpeg"; size: number };

/**
 * Confere que é mesmo uma imagem (pelo conteúdo, não pelo nome), corrige a
 * rotação, reduz para no máximo 1600px e regrava em JPEG sem metadados
 * (tira a localização GPS que o celular grava na foto).
 */
export async function processImage(input: Buffer): Promise<ProcessedImage | null> {
  if (input.length === 0 || input.length > MAX_UPLOAD_BYTES) return null;
  try {
    const meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) return null;
    const body = await sharp(input, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return { body, contentType: "image/jpeg", size: body.length };
  } catch {
    return null;
  }
}
