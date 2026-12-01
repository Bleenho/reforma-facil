// Seed do banco (npm run db:seed). Idempotente: pode rodar várias vezes.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedOwners } from "../src/server/seed/owners";
import { seedSegmentos } from "../src/server/seed/segmentos";

async function main() {
  // Conexão própria, só com DATABASE_URL: o seed roda no serviço de migration,
  // que não tem (nem precisa ter) as variáveis de login do app.
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Seed: falta a variável DATABASE_URL.");
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }, { schema: "reforma_facil" }),
  });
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
