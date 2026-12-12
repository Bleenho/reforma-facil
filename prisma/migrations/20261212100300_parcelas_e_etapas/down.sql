-- Reverte "parcelas_e_etapas". Fotos de etapa da obra são apagadas do banco (o enum volta sem o valor "etapa").
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" DROP CONSTRAINT IF EXISTS "pedido_orcamento_foto_etapa_obra_id_fkey";
DELETE FROM "reforma_facil"."pedido_orcamento_foto" WHERE "etapa"::text = 'etapa';
DROP INDEX IF EXISTS "reforma_facil"."pedido_orcamento_foto_etapa_obra_id_idx";
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" DROP COLUMN IF EXISTS "etapa_obra_id";
DROP TABLE IF EXISTS "reforma_facil"."etapa_obra";
DROP TABLE IF EXISTS "reforma_facil"."parcela_historico";
ALTER TABLE "reforma_facil"."negocio_parcela" DROP COLUMN IF EXISTS "paga_em";
ALTER TABLE "reforma_facil"."negocio_parcela" DROP COLUMN IF EXISTS "liberada_em";
ALTER TABLE "reforma_facil"."negocio_parcela" DROP COLUMN IF EXISTS "status";
DROP TYPE IF EXISTS "reforma_facil"."SituacaoEtapa";
DROP TYPE IF EXISTS "reforma_facil"."StatusParcela";
-- Recria o enum EtapaFoto sem o valor "etapa".
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ALTER COLUMN "etapa" DROP DEFAULT;
ALTER TYPE "reforma_facil"."EtapaFoto" RENAME TO "EtapaFoto_old";
CREATE TYPE "reforma_facil"."EtapaFoto" AS ENUM ('pedido', 'conclusao');
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ALTER COLUMN "etapa" TYPE "reforma_facil"."EtapaFoto" USING "etapa"::text::"reforma_facil"."EtapaFoto";
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ALTER COLUMN "etapa" SET DEFAULT 'pedido';
DROP TYPE "reforma_facil"."EtapaFoto_old";
