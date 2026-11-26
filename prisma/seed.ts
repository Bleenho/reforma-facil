// Seed do banco (npm run db:seed). Idempotente: pode rodar várias vezes.
// O objetivo 1 acrescenta os donos; o objetivo 3, os segmentos.
async function main() {
  console.log("Nada a semear ainda.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
