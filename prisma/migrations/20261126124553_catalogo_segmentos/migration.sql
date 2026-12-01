-- CreateEnum
CREATE TYPE "reforma_facil"."TipoResposta" AS ENUM ('texto_curto', 'texto_longo', 'numero', 'sim_nao', 'opcoes');

-- CreateTable
CREATE TABLE "reforma_facil"."segmento" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "segmento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."subsegmento" (
    "id" SERIAL NOT NULL,
    "segmento_id" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subsegmento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."pergunta" (
    "id" SERIAL NOT NULL,
    "subsegmento_id" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    "tipo" "reforma_facil"."TipoResposta" NOT NULL DEFAULT 'texto_curto',
    "obrigatoria" BOOLEAN NOT NULL DEFAULT false,
    "opcoes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pergunta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "segmento_nome_key" ON "reforma_facil"."segmento"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "segmento_slug_key" ON "reforma_facil"."segmento"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "subsegmento_segmento_id_nome_key" ON "reforma_facil"."subsegmento"("segmento_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "subsegmento_segmento_id_slug_key" ON "reforma_facil"."subsegmento"("segmento_id", "slug");

-- CreateIndex
CREATE INDEX "pergunta_subsegmento_id_ativa_ordem_idx" ON "reforma_facil"."pergunta"("subsegmento_id", "ativa", "ordem");

-- AddForeignKey
ALTER TABLE "reforma_facil"."subsegmento" ADD CONSTRAINT "subsegmento_segmento_id_fkey" FOREIGN KEY ("segmento_id") REFERENCES "reforma_facil"."segmento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pergunta" ADD CONSTRAINT "pergunta_subsegmento_id_fkey" FOREIGN KEY ("subsegmento_id") REFERENCES "reforma_facil"."subsegmento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
