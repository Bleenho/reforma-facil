-- CreateTable
CREATE TABLE "reforma_facil"."rascunho_pedido" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rascunho_pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."rascunho_foto" (
    "id" SERIAL NOT NULL,
    "rascunho_id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rascunho_foto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rascunho_pedido_token_hash_key" ON "reforma_facil"."rascunho_pedido"("token_hash");

-- CreateIndex
CREATE INDEX "rascunho_pedido_expires_at_idx" ON "reforma_facil"."rascunho_pedido"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "rascunho_foto_chave_key" ON "reforma_facil"."rascunho_foto"("chave");

-- CreateIndex
CREATE INDEX "rascunho_foto_rascunho_id_idx" ON "reforma_facil"."rascunho_foto"("rascunho_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."rascunho_foto" ADD CONSTRAINT "rascunho_foto_rascunho_id_fkey" FOREIGN KEY ("rascunho_id") REFERENCES "reforma_facil"."rascunho_pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;
