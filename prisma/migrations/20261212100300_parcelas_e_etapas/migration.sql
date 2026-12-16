-- CreateEnum
CREATE TYPE "reforma_facil"."StatusParcela" AS ENUM ('prevista', 'liberada', 'paga');

-- CreateEnum
CREATE TYPE "reforma_facil"."SituacaoEtapa" AS ENUM ('enviada', 'aprovada', 'ajuste_pedido');

-- AlterEnum
ALTER TYPE "reforma_facil"."EtapaFoto" ADD VALUE 'etapa';

-- AlterTable: os negócios que já existem ficam com as parcelas "previstas".
ALTER TABLE "reforma_facil"."negocio_parcela" ADD COLUMN     "status" "reforma_facil"."StatusParcela" NOT NULL DEFAULT 'prevista',
ADD COLUMN     "liberada_em" TIMESTAMP(3),
ADD COLUMN     "paga_em" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "reforma_facil"."parcela_historico" (
    "id" SERIAL NOT NULL,
    "parcela_id" INTEGER NOT NULL,
    "de" "reforma_facil"."StatusParcela",
    "para" "reforma_facil"."StatusParcela" NOT NULL,
    "autor_id" TEXT NOT NULL,
    "observacao" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parcela_historico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."etapa_obra" (
    "id" SERIAL NOT NULL,
    "negocio_id" INTEGER NOT NULL,
    "parcela_id" INTEGER,
    "descricao" TEXT NOT NULL,
    "situacao" "reforma_facil"."SituacaoEtapa" NOT NULL DEFAULT 'enviada',
    "motivo" TEXT,
    "autor_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidida_em" TIMESTAMP(3),
    "decidida_por_id" TEXT,

    CONSTRAINT "etapa_obra_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ADD COLUMN     "etapa_obra_id" INTEGER;

-- CreateIndex
CREATE INDEX "parcela_historico_parcela_id_created_at_idx" ON "reforma_facil"."parcela_historico"("parcela_id", "created_at");

-- CreateIndex
CREATE INDEX "etapa_obra_negocio_id_created_at_idx" ON "reforma_facil"."etapa_obra"("negocio_id", "created_at");

-- CreateIndex
CREATE INDEX "pedido_orcamento_foto_etapa_obra_id_idx" ON "reforma_facil"."pedido_orcamento_foto"("etapa_obra_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."parcela_historico" ADD CONSTRAINT "parcela_historico_parcela_id_fkey" FOREIGN KEY ("parcela_id") REFERENCES "reforma_facil"."negocio_parcela"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."parcela_historico" ADD CONSTRAINT "parcela_historico_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."etapa_obra" ADD CONSTRAINT "etapa_obra_negocio_id_fkey" FOREIGN KEY ("negocio_id") REFERENCES "reforma_facil"."negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."etapa_obra" ADD CONSTRAINT "etapa_obra_parcela_id_fkey" FOREIGN KEY ("parcela_id") REFERENCES "reforma_facil"."negocio_parcela"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."etapa_obra" ADD CONSTRAINT "etapa_obra_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."etapa_obra" ADD CONSTRAINT "etapa_obra_decidida_por_id_fkey" FOREIGN KEY ("decidida_por_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ADD CONSTRAINT "pedido_orcamento_foto_etapa_obra_id_fkey" FOREIGN KEY ("etapa_obra_id") REFERENCES "reforma_facil"."etapa_obra"("id") ON DELETE CASCADE ON UPDATE CASCADE;
