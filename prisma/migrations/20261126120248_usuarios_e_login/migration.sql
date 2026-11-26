-- Schema próprio do app no Postgres compartilhado.
CREATE SCHEMA IF NOT EXISTS "reforma_facil";

-- CreateEnum
CREATE TYPE "reforma_facil"."Papel" AS ENUM ('dono', 'prestador', 'cliente');

-- CreateTable
CREATE TABLE "reforma_facil"."usuario" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "role" "reforma_facil"."Papel" NOT NULL DEFAULT 'cliente',
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "bloqueado_ate" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."sessao" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."conta" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMP(3),
    "refresh_token_expires_at" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."verificacao" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."token_redefinicao_senha" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_redefinicao_senha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."limite_tentativas" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "limite_tentativas_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "reforma_facil"."usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessao_token_key" ON "reforma_facil"."sessao"("token");

-- CreateIndex
CREATE INDEX "sessao_user_id_idx" ON "reforma_facil"."sessao"("user_id");

-- CreateIndex
CREATE INDEX "conta_user_id_idx" ON "reforma_facil"."conta"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "conta_provider_id_account_id_key" ON "reforma_facil"."conta"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "verificacao_identifier_idx" ON "reforma_facil"."verificacao"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "token_redefinicao_senha_token_hash_key" ON "reforma_facil"."token_redefinicao_senha"("token_hash");

-- CreateIndex
CREATE INDEX "token_redefinicao_senha_user_id_idx" ON "reforma_facil"."token_redefinicao_senha"("user_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."sessao" ADD CONSTRAINT "sessao_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."conta" ADD CONSTRAINT "conta_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."token_redefinicao_senha" ADD CONSTRAINT "token_redefinicao_senha_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
