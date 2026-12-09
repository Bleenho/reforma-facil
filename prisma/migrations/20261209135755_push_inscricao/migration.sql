-- AlterTable
ALTER TABLE "reforma_facil"."aviso" ADD COLUMN     "push_enviado_em" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "reforma_facil"."push_inscricao" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "aparelho" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usada_em" TIMESTAMP(3),

    CONSTRAINT "push_inscricao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_inscricao_endpoint_key" ON "reforma_facil"."push_inscricao"("endpoint");

-- CreateIndex
CREATE INDEX "push_inscricao_user_id_idx" ON "reforma_facil"."push_inscricao"("user_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."push_inscricao" ADD CONSTRAINT "push_inscricao_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
