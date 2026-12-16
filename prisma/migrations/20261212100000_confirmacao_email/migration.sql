-- CreateTable
CREATE TABLE "reforma_facil"."confirmacao_email" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confirmacao_email_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "confirmacao_email_token_hash_key" ON "reforma_facil"."confirmacao_email"("token_hash");

-- CreateIndex
CREATE INDEX "confirmacao_email_user_id_idx" ON "reforma_facil"."confirmacao_email"("user_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."confirmacao_email" ADD CONSTRAINT "confirmacao_email_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
