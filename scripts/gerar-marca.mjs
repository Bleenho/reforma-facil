// Gera os arquivos da marca a partir da logo original (docs/marca/logo-original.jpg).
// Roda uma vez, quando a logo mudar:  node scripts/gerar-marca.mjs
//
// A logo vem com fundo preto. O fundo vira transparente (alfa pela cor mais
// forte do pixel) e saem duas versões: prata+ciano (tema escuro) e
// grafite+ciano escuro (tema claro). Também gera os ícones do app.
import sharp from "sharp";

const SRC = "docs/marca/logo-original.jpg";
const BG = [8, 8, 12]; // cor média do fundo
const LOW = 30; // abaixo disso é fundo
const HIGH = 90; // acima disso é logo opaca

const { data, info } = await sharp(SRC).raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;

function build(mapColor) {
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b);
    const a = Math.min(1, Math.max(0, (max - LOW) / (HIGH - LOW)));
    if (a === 0) continue;
    // Tira a mistura com o fundo da borda suavizada.
    const un = (c, bg) => Math.min(255, Math.max(0, Math.round((c - bg * (1 - a)) / a)));
    const [nr, ng, nb] = mapColor(un(r, BG[0]), un(g, BG[1]), un(b, BG[2]));
    out[o] = nr;
    out[o + 1] = ng;
    out[o + 2] = nb;
    out[o + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width, height, channels: 4 } });
}

const isCyan = (r, g, b) => b - r > 60 && g - r > 60;

// Tema escuro: cores originais.
const dark = build((r, g, b) => [r, g, b]);
// Tema claro: prata vira grafite; ciano fica mais escuro para ter contraste no branco.
const light = build((r, g, b) => {
  if (isCyan(r, g, b)) return [8, 145, 178]; // #0891b2
  const l = (r + g + b) / 3 / 255; // 0.7..0.95 no prata
  const v = Math.round(20 + (1 - l) * 60);
  return [v, v + 4, v + 14];
});

async function trimmed(img) {
  const buf = await img.png().toBuffer();
  return sharp(buf).trim({ threshold: 1 }).png({ compressionLevel: 9 });
}

const darkTrim = await trimmed(dark);
const lightTrim = await trimmed(light);
await darkTrim.clone().resize({ width: 256 }).toFile("public/marca/logo.png");
await lightTrim.clone().resize({ width: 256 }).toFile("public/marca/logo-claro.png");

// Ícones: marca sobre o fundo azul-noite da marca, com margem.
async function icon(size, file, radius) {
  const inner = Math.round(size * 0.72);
  const mark = await darkTrim
    .clone()
    .resize({ width: inner, height: inner, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();
  const bg = Buffer.from(
    `<svg width="${size}" height="${size}"><defs><radialGradient id="g" cx="30%" cy="20%" r="90%"><stop offset="0" stop-color="#12233a"/><stop offset="1" stop-color="#070b12"/></radialGradient></defs><rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/></svg>`,
  );
  await sharp(bg)
    .composite([{ input: mark, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(file);
}

await icon(512, "src/app/icon.png", 112);
await icon(180, "src/app/apple-icon.png", 0); // o iOS arredonda sozinho
await icon(192, "public/marca/icon-192.png", 40);
// Símbolo do serviço Reforma Rápida (só a casa com "RR", sem o texto, que some no tema escuro).
const REFORMA = "docs/marca/reforma-rapida-original.png";
const reformaMark = await sharp(REFORMA)
  .extract({ left: 0, top: 140, width: 420, height: 222 })
  .png()
  .toBuffer();
await sharp(reformaMark)
  .trim({ threshold: 1 })
  .resize({ width: 192 })
  .png({ compressionLevel: 9 })
  .toFile("public/marca/segmentos/reforma.png");

console.log("Marca gerada: public/marca/logo.png, logo-claro.png, src/app/icon.png, apple-icon.png");
