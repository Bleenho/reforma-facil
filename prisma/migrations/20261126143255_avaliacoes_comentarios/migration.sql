-- CreateEnum
CREATE TYPE "reforma_facil"."AcaoModeracao" AS ENUM ('ocultar', 'reexibir');

-- CreateTable
CREATE TABLE "reforma_facil"."avaliacao" (
    "id" SERIAL NOT NULL,
    "negocio_id" INTEGER NOT NULL,
    "prestador_id" INTEGER NOT NULL,
    "cliente_id" TEXT NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" TEXT,
    "visivel" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."resposta_avaliacao" (
    "id" SERIAL NOT NULL,
    "avaliacao_id" INTEGER NOT NULL,
    "autor_id" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resposta_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."moderacao_avaliacao" (
    "id" SERIAL NOT NULL,
    "avaliacao_id" INTEGER NOT NULL,
    "dono_id" TEXT NOT NULL,
    "acao" "reforma_facil"."AcaoModeracao" NOT NULL,
    "motivo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderacao_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "avaliacao_negocio_id_key" ON "reforma_facil"."avaliacao"("negocio_id");

-- CreateIndex
CREATE INDEX "avaliacao_prestador_id_visivel_created_at_idx" ON "reforma_facil"."avaliacao"("prestador_id", "visivel", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "resposta_avaliacao_avaliacao_id_key" ON "reforma_facil"."resposta_avaliacao"("avaliacao_id");

-- CreateIndex
CREATE INDEX "moderacao_avaliacao_avaliacao_id_created_at_idx" ON "reforma_facil"."moderacao_avaliacao"("avaliacao_id", "created_at");

-- AddForeignKey
ALTER TABLE "reforma_facil"."avaliacao" ADD CONSTRAINT "avaliacao_negocio_id_fkey" FOREIGN KEY ("negocio_id") REFERENCES "reforma_facil"."negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."avaliacao" ADD CONSTRAINT "avaliacao_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."avaliacao" ADD CONSTRAINT "avaliacao_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."resposta_avaliacao" ADD CONSTRAINT "resposta_avaliacao_avaliacao_id_fkey" FOREIGN KEY ("avaliacao_id") REFERENCES "reforma_facil"."avaliacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."resposta_avaliacao" ADD CONSTRAINT "resposta_avaliacao_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."moderacao_avaliacao" ADD CONSTRAINT "moderacao_avaliacao_avaliacao_id_fkey" FOREIGN KEY ("avaliacao_id") REFERENCES "reforma_facil"."avaliacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."moderacao_avaliacao" ADD CONSTRAINT "moderacao_avaliacao_dono_id_fkey" FOREIGN KEY ("dono_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras que o Prisma não expressa: nota de 1 a 5; motivo da moderação obrigatório.
ALTER TABLE "reforma_facil"."avaliacao" ADD CONSTRAINT "avaliacao_nota_1_a_5" CHECK ("nota" BETWEEN 1 AND 5);
ALTER TABLE "reforma_facil"."moderacao_avaliacao" ADD CONSTRAINT "moderacao_motivo_obrigatorio" CHECK (length(trim("motivo")) > 0);
