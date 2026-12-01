import sharp from "sharp";
import { getPrisma } from "@/lib/db/prisma";
import { seedSegmentos } from "@/server/seed/segmentos";
import { createPasswordUser } from "./db";

/** Foto JPEG de teste, com metadado EXIF (para provar que é removido). */
export async function sampleJpeg(width = 2400, height = 1800): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Copyright: "Casa do cliente", Artist: "GPS secreto" } })
    .toBuffer();
}

/** Cliente com perfil completo. */
export async function createCliente(email = "cliente@exemplo.com", nome = "Ana Cliente") {
  const id = crypto.randomUUID();
  await getPrisma().user.create({
    data: {
      id,
      email,
      name: nome,
      role: "cliente",
      emailVerified: true,
      clientePerfil: { create: { nome, telefone: "5511912345678" } },
    },
  });
  return id;
}

/** Catálogo inicial + cidade + prestador que atende Pintura em São Paulo. */
export async function setupMarketplace() {
  const prisma = getPrisma();
  await seedSegmentos(prisma);
  const pintura = await prisma.subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });
  const eletrica = await prisma.subsegmento.findFirstOrThrow({ where: { nome: "Elétrica" } });
  const sp = await prisma.cidade.create({
    data: { nome: "São Paulo", uf: "SP", slug: "sao-paulo-sp" },
  });
  const campinas = await prisma.cidade.create({
    data: { nome: "Campinas", uf: "SP", slug: "campinas-sp" },
  });
  const prestadorUserId = await createPasswordUser({
    email: "pintor@exemplo.com",
    password: "senha-certa-123",
    role: "prestador",
    name: "Pintor",
  });
  const prestador = await prisma.prestador.create({
    data: {
      userId: prestadorUserId,
      telefone: "5511987654321",
      documento: "52998224725",
      subsegmentos: { create: [{ subsegmentoId: pintura.id }] },
      cidades: { create: [{ cidadeId: sp.id }] },
    },
  });
  return { pintura, eletrica, sp, campinas, prestador, prestadorUserId };
}
