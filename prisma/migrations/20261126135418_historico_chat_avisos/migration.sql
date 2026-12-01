-- CreateTable
CREATE TABLE "reforma_facil"."pedido_historico" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "de" "reforma_facil"."StatusPedido",
    "para" "reforma_facil"."StatusPedido" NOT NULL,
    "autor_id" TEXT NOT NULL,
    "observacao" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedido_historico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."mensagem" (
    "id" SERIAL NOT NULL,
    "pedido_id" INTEGER NOT NULL,
    "autor_id" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."aviso" (
    "id" SERIAL NOT NULL,
    "destinatario_id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "pedido_id" INTEGER,
    "texto" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "chave" TEXT,
    "lida_em" TIMESTAMP(3),
    "email_enviado_em" TIMESTAMP(3),
    "email_erro" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aviso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pedido_historico_pedido_id_created_at_idx" ON "reforma_facil"."pedido_historico"("pedido_id", "created_at");

-- CreateIndex
CREATE INDEX "mensagem_pedido_id_created_at_idx" ON "reforma_facil"."mensagem"("pedido_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "aviso_chave_key" ON "reforma_facil"."aviso"("chave");

-- CreateIndex
CREATE INDEX "aviso_destinatario_id_lida_em_created_at_idx" ON "reforma_facil"."aviso"("destinatario_id", "lida_em", "created_at");

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_historico" ADD CONSTRAINT "pedido_historico_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."pedido_historico" ADD CONSTRAINT "pedido_historico_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."mensagem" ADD CONSTRAINT "mensagem_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."mensagem" ADD CONSTRAINT "mensagem_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."aviso" ADD CONSTRAINT "aviso_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."aviso" ADD CONSTRAINT "aviso_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "reforma_facil"."pedido_orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
