// Seed do banco (npm run db:seed). Idempotente: pode rodar várias vezes.
import { getPrisma } from "../src/lib/db/prisma";
import { seedOwners } from "../src/server/seed/owners";
import { seedSegmentos } from "../src/server/seed/segmentos";

async function main() {
  const prisma = getPrisma();
  try {
    const owners = await seedOwners(prisma, process.env);
    console.log(`Donos: ${owners.created} criado(s), ${owners.existing} já existia(m).`);
    const seg = await seedSegmentos(prisma);
    console.log(
      `Segmentos: ${seg.segmentosCriados} criado(s); subsegmentos: ${seg.subsegmentosCriados} criado(s).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha no seed.");
  process.exit(1);
});
