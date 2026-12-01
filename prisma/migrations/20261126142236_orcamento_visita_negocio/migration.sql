-- CreateEnum
CREATE TYPE "reforma_facil"."SituacaoVisita" AS ENUM ('proposta', 'confirmada', 'cancelada', 'substituida');

-- CreateEnum
CREATE TYPE "reforma_facil"."SituacaoOrcamento" AS ENUM ('enviado', 'em_negociacao', 'aceito', 'recusado', 'expirado', 'substituido');

-- CreateEnum
CREATE TYPE "reforma_facil"."SituacaoRodada" AS ENUM ('pendente', 'aceita', 'recusada');

-- CreateEnum
CREATE TYPE "reforma_facil"."SituacaoNegocio" AS ENUM ('agendado', 'cancelado', 'concluido');

-- CreateTable
CREATE TABLE "reforma_facil"."visita_tecnica" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "prestador_id" INTEGER NOT NULL,
    "data_hora" TIMESTAMP(3) NOT NULL,
    "proposta_por_id" TEXT NOT NULL,
    "situacao" "reforma_facil"."SituacaoVisita" NOT NULL DEFAULT 'proposta',
    "respondida_em" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visita_tecnica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."orcamento" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "prestador_id" INTEGER NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "datas" TIMESTAMP(3)[],
    "observacao" TEXT,
    "valido_ate" TIMESTAMP(3) NOT NULL,
    "situacao" "reforma_facil"."SituacaoOrcamento" NOT NULL DEFAULT 'enviado',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."rodada_negociacao" (
    "id" SERIAL NOT NULL,
    "orcamento_id" INTEGER NOT NULL,
    "autor_id" TEXT NOT NULL,
    "valor_centavos" INTEGER,
    "datas" TIMESTAMP(3)[],
    "mensagem" TEXT,
    "situacao" "reforma_facil"."SituacaoRodada" NOT NULL DEFAULT 'pendente',
    "respondida_em" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rodada_negociacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."negocio" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "orcamento_id" INTEGER NOT NULL,
    "prestador_id" INTEGER NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "data_servico" TIMESTAMP(3) NOT NULL,
    "situacao" "reforma_facil"."SituacaoNegocio" NOT NULL DEFAULT 'agendado',
    "feito_pelo_prestador_em" TIMESTAMP(3),
    "confirmado_pelo_cliente_em" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "negocio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "visita_tecnica_pedido_id_situacao_idx" ON "reforma_facil"."visita_tecnica"("pedido_id", "situacao");

-- CreateIndex
CREATE INDEX "orcamento_pedido_id_situacao_idx" ON "reforma_facil"."orcamento"("pedido_id", "situacao");

-- CreateIndex
CREATE INDEX "rodada_negociacao_orcamento_id_situacao_idx" ON "reforma_facil"."rodada_negociacao"("orcamento_id", "situacao");

-- CreateIndex
CREATE UNIQUE INDEX "negocio_pedido_id_key" ON "reforma_facil"."negocio"("pedido_id");

-- CreateIndex
CREATE UNIQUE INDEX "negocio_orcamento_id_key" ON "reforma_facil"."negocio"("orcamento_id");

-- CreateIndex
CREATE INDEX "negocio_situacao_created_at_idx" ON "reforma_facil"."negocio"("situacao", "created_at");

-- CreateIndex
CREATE INDEX "negocio_prestador_id_idx" ON "reforma_facil"."negocio"("prestador_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."visita_tecnica" ADD CONSTRAINT "visita_tecnica_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."visita_tecnica" ADD CONSTRAINT "visita_tecnica_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."visita_tecnica" ADD CONSTRAINT "visita_tecnica_proposta_por_id_fkey" FOREIGN KEY ("proposta_por_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."orcamento" ADD CONSTRAINT "orcamento_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."orcamento" ADD CONSTRAINT "orcamento_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."rodada_negociacao" ADD CONSTRAINT "rodada_negociacao_orcamento_id_fkey" FOREIGN KEY ("orcamento_id") REFERENCES "reforma_facil"."orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."rodada_negociacao" ADD CONSTRAINT "rodada_negociacao_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."negocio" ADD CONSTRAINT "negocio_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."negocio" ADD CONSTRAINT "negocio_orcamento_id_fkey" FOREIGN KEY ("orcamento_id") REFERENCES "reforma_facil"."orcamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."negocio" ADD CONSTRAINT "negocio_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
