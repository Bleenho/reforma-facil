-- Reverte "fotos_da_conclusao".
ALTER TABLE "reforma_facil"."pedido_orcamento_foto" DROP COLUMN IF EXISTS "etapa";
DROP TYPE IF EXISTS "reforma_facil"."EtapaFoto";
