-- CreateTable
CREATE TABLE "reforma_facil"."prestador" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prestador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."prestador_subsegmento" (
    "prestador_id" INTEGER NOT NULL,
    "subsegmento_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prestador_subsegmento_pkey" PRIMARY KEY ("prestador_id","subsegmento_id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."cidade" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "uf" CHAR(2) NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."prestador_cidade" (
    "prestador_id" INTEGER NOT NULL,
    "cidade_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prestador_cidade_pkey" PRIMARY KEY ("prestador_id","cidade_id")
);

-- CreateTable
CREATE TABLE "reforma_facil"."convite_prestador" (
    "id" SERIAL NOT NULL,
    "prestador_id" INTEGER NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "convite_prestador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prestador_user_id_key" ON "reforma_facil"."prestador"("user_id");

-- CreateIndex
CREATE INDEX "prestador_subsegmento_subsegmento_id_idx" ON "reforma_facil"."prestador_subsegmento"("subsegmento_id");

-- CreateIndex
CREATE UNIQUE INDEX "cidade_slug_key" ON "reforma_facil"."cidade"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "cidade_nome_uf_key" ON "reforma_facil"."cidade"("nome", "uf");

-- CreateIndex
CREATE INDEX "prestador_cidade_cidade_id_idx" ON "reforma_facil"."prestador_cidade"("cidade_id");

-- CreateIndex
CREATE UNIQUE INDEX "convite_prestador_token_hash_key" ON "reforma_facil"."convite_prestador"("token_hash");

-- CreateIndex
CREATE INDEX "convite_prestador_prestador_id_idx" ON "reforma_facil"."convite_prestador"("prestador_id");

-- AddForeignKey
ALTER TABLE "reforma_facil"."prestador" ADD CONSTRAINT "prestador_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."prestador_subsegmento" ADD CONSTRAINT "prestador_subsegmento_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."prestador_subsegmento" ADD CONSTRAINT "prestador_subsegmento_subsegmento_id_fkey" FOREIGN KEY ("subsegmento_id") REFERENCES "reforma_facil"."subsegmento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."prestador_cidade" ADD CONSTRAINT "prestador_cidade_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."prestador_cidade" ADD CONSTRAINT "prestador_cidade_cidade_id_fkey" FOREIGN KEY ("cidade_id") REFERENCES "reforma_facil"."cidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."convite_prestador" ADD CONSTRAINT "convite_prestador_prestador_id_fkey" FOREIGN KEY ("prestador_id") REFERENCES "reforma_facil"."prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reforma_facil"."convite_prestador" ADD CONSTRAINT "convite_prestador_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "reforma_facil"."usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
