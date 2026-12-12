-- CreateEnum
CREATE TYPE "reforma_facil"."TipoParcela" AS ENUM ('entrada', 'intermediaria', 'conclusao');

-- AlterTable
ALTER TABLE "reforma_facil"."segmento" ADD COLUMN     "exige_aprovacao_etapa" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "reforma_facil"."negocio" ADD COLUMN     "exige_aprovacao_etapa" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "reforma_facil"."plano_parcela" (
    "id" SERIAL NOT NULL,
    "orcamento_id" INTEGER,
    "rodada_id" INTEGER,
    "ordem" INTEGER NOT NULL,
    "tipo" "reforma_facil"."TipoParcela" NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "vence_em" TIMESTAMP(3),

    CONSTRAINT "plano_parcela_pkey" PRIMARY KEY ("id"),
    -- Exatamente um dono: o orçamento ou a contraproposta.
    CONSTRAINT "plano_parcela_um_dono_check" CHECK (("orcamento_id" IS NULL) <> ("rodada_id" IS NULL)),
    CONSTRAINT "plano_parcela_valor_check" CHECK ("valor_centavos" > 0),
    CONSTRAINT "plano_parcela_ordem_check" CHECK ("ordem" >= 1),
    -- Data de vencimento só nas intermediárias.
    CONSTRAINT "plano_parcela_vence_check" CHECK ("vence_em" IS NULL OR "tipo" = 'intermediaria')
);

-- CreateTable
CREATE TABLE "reforma_facil"."negocio_parcela" (
    "id" SERIAL NOT NULL,
    "negocio_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,
    "tipo" "reforma_facil"."TipoParcela" NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "vence_em" TIMESTAMP(3),

    CONSTRAINT "negocio_parcela_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negocio_parcela_valor_check" CHECK ("valor_centavos" > 0),
    CONSTRAINT "negocio_parcela_ordem_check" CHECK ("ordem" >= 1),
    CONSTRAINT "negocio_parcela_vence_check" CHECK ("vence_em" IS NULL OR "tipo" = 'intermediaria')
);

-- CreateIndex
CREATE UNIQUE INDEX "plano_parcela_orcamento_id_ordem_key" ON "reforma_facil"."plano_parcela"("orcamento_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "plano_parcela_rodada_id_ordem_key" ON "reforma_facil"."plano_parcela"("rodada_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "negocio_parcela_negocio_id_ordem_key" ON "reforma_facil"."negocio_parcela"("negocio_id", "ordem");

-- AddForeignKey
ALTER TABLE "reforma_facil"."plano_parcela" ADD CONSTRAINT "plano_parcela_orcamento_id_fkey" FOREIGN KEY ("orcamento_id") REFERENCES "reforma_facil"."orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."plano_parcela" ADD CONSTRAINT "plano_parcela_rodada_id_fkey" FOREIGN KEY ("rodada_id") REFERENCES "reforma_facil"."rodada_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."negocio_parcela" ADD CONSTRAINT "negocio_parcela_negocio_id_fkey" FOREIGN KEY ("negocio_id") REFERENCES "reforma_facil"."negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: cada negócio já fechado ganha uma parcela de conclusão com o valor total (à vista na conclusão).
INSERT INTO "reforma_facil"."negocio_parcela" ("negocio_id", "ordem", "tipo", "valor_centavos")
SELECT "id", 1, 'conclusao', "valor_centavos" FROM "reforma_facil"."negocio";
