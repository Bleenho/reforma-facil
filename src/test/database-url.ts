// URL do banco usado pelos testes. Nunca o DATABASE_URL do .env.local nem o de produção.
export const testDatabaseUrl =
  process.env.DATABASE_URL_TEST ??
  "postgresql://reforma:reforma@localhost:5432/reforma_test?schema=reforma_facil";
