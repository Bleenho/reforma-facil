-- CreateEnum
CREATE TYPE "reforma_facil"."StatusPedido" AS ENUM ('aberto', 'pego', 'visita_marcada', 'orcado', 'em_negociacao', 'fechado', 'concluido', 'cancelado');

-- CreateEnum
CREATE TYPE "reforma_facil"."PrazoDesejado" AS ENUM ('urgente', 'uma_semana', 'um_mes', 'sem_pressa');

-- CreateTable
CREATE TABLE "reforma_facil"."cliente_perfil" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_perfil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."pedido_orcamento" (
    "id" SERIAL NOT NULL,
    "cliente_id" TEXT NOT NULL,
    "subsegmento_id" INTEGER NOT NULL,
    "cidade_id" INTEGER NOT NULL,
    "bairro" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "prazo" "reforma_facil"."PrazoDesejado" NOT NULL,
    "status" "reforma_facil"."StatusPedido" NOT NULL DEFAULT 'aberto',
    "prestador_id" INTEGER,
    "pego_em" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pedido_orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."pedido_orcamento_resposta" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "pergunta_id" INTEGER NOT NULL,
    "valor" TEXT NOT NULL,

    CONSTRAINT "pedido_orcamento_resposta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."pedido_orcamento_foto" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "chave" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedido_orcamento_foto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_perfil_user_id_key" ON "reforma_facil"."cliente_perfil"("user_id");

-- CreateIndex
CREATE INDEX "pedido_orcamento_subsegmento_id_cidade_id_status_created_at_idx" ON "reforma_facil"."pedido_orcamento"("subsegmento_id", "cidade_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "pedido_orcamento_cliente_id_created_at_idx" ON "reforma_facil"."pedido_orcamento"("cliente_id", "created_at");

-- CreateIndex
CREATE INDEX "pedido_orcamento_prestador_id_status_idx" ON "reforma_facil"."pedido_orcamento"("prestador_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_orcamento_resposta_pedido_id_pergunta_id_key" ON "reforma_facil"."pedido_orcamento_resposta"("pedido_id", "pergunta_id");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_orcamento_foto_chave_key" ON "reforma_facil"."pedido_orcamento_foto"("chave");

-- CreateIndex
CREATE INDEX "pedido_orcamento_foto_pedido_id_idx" ON "reforma_facil"."pedido_orcamento_foto"("pedido_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."cliente_perfil" ADD CONSTRAINT "cliente_perfil_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento" ADD CONSTRAINT "pedido_orcamento_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento" ADD CONSTRAINT "pedido_orcamento_subsegmento_id_fkey" FOREIGN KEY ("subsegmento_id") REFERENCES "reforma_facil"."subsegmento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento" ADD CONSTRAINT "pedido_orcamento_cidade_id_fkey" FOREIGN KEY ("cidade_id") REFERENCES "reforma_facil"."cidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento" ADD CONSTRAINT "pedido_orcamento_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento_resposta" ADD CONSTRAINT "pedido_orcamento_resposta_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento_resposta" ADD CONSTRAINT "pedido_orcamento_resposta_pergunta_id_fkey" FOREIGN KEY ("pergunta_id") REFERENCES "reforma_facil"."pergunta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ADD CONSTRAINT "pedido_orcamento_foto_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
