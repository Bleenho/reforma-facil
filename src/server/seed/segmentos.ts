import type { PrismaClient } from "@/generated/prisma/client";
import { slugify } from "@/lib/slug";

type SubSeed = { nome: string; descricao?: string };
type SegSeed = { nome: string; descricao?: string; subsegmentos: SubSeed[] };

/** Segmentos iniciais (seção 1 da spec). O que está entre parênteses é descrição. */
export const SEGMENTOS_INICIAIS: SegSeed[] = [
  {
    nome: "Reforma",
    subsegmentos: [
      { nome: "Pintura" },
      { nome: "Alvenaria", descricao: "pedreiro, muro, construção" },
      { nome: "Demolição" },
      { nome: "Telhado" },
      { nome: "Elétrica" },
      { nome: "Hidráulica" },
      { nome: "Gesso e drywall" },
      { nome: "Pisos e revestimentos" },
      { nome: "Marcenaria", descricao: "armários" },
      { nome: "Serralheria", descricao: "portão, grade" },
      { nome: "Vidraçaria" },
      { nome: "Impermeabilização" },
      { nome: "Instalação de ar-condicionado" },
      { nome: "Fechadura eletrônica" },
    ],
  },
  {
    nome: "Limpeza",
    subsegmentos: [{ nome: "Pós-obra" }, { nome: "Normal" }],
  },
  { nome: "Frete", subsegmentos: [] },
  { nome: "Guincho", subsegmentos: [] },
];

/**
 * Cria o que falta, pelo nome. Idempotente e não mexe no que já existe:
 * não reativa nem reordena o que os donos desativaram ou mudaram.
 */
export async function seedSegmentos(prisma: PrismaClient, data = SEGMENTOS_INICIAIS) {
  let segmentosCriados = 0;
  let subsegmentosCriados = 0;
  for (const [i, seg] of data.entries()) {
    const existing = await prisma.segmento.findUnique({ where: { nome: seg.nome } });
    const segmento =
      existing ??
      (await prisma.segmento.create({
        data: { nome: seg.nome, slug: slugify(seg.nome), descricao: seg.descricao, ordem: i + 1 },
      }));
    if (!existing) segmentosCriados++;
    for (const [j, sub] of seg.subsegmentos.entries()) {
      const found = await prisma.subsegmento.findUnique({
        where: { segmentoId_nome: { segmentoId: segmento.id, nome: sub.nome } },
      });
      if (found) continue;
      await prisma.subsegmento.create({
        data: {
          segmentoId: segmento.id,
          nome: sub.nome,
          slug: slugify(sub.nome),
          descricao: sub.descricao,
          ordem: j + 1,
        },
      });
      subsegmentosCriados++;
    }
  }
  return { segmentosCriados, subsegmentosCriados };
}
