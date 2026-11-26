-- CreateEnum
CREATE TYPE "reforma_facil"."EtapaFoto" AS ENUM ('pedido', 'conclusao');

-- AlterTable
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" ADD COLUMN     "etapa" "reforma_facil"."EtapaFoto" NOT NULL DEFAULT 'pedido';
