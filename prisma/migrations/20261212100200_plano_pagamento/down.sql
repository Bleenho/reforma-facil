-- Reverte "plano_pagamento".
DROP TABLE IF EXISTS "reforma_facil"."negocio_parcela";
DROP TABLE IF EXISTS "reforma_facil"."plano_parcela";
ALTER TABLE "reforma_facil"."negocio" DROP COLUMN IF EXISTS "exige_aprovacao_etapa";
ALTER TABLE "reforma_facil"."segmento" DROP COLUMN IF EXISTS "exige_aprovacao_etapa";
DROP TYPE IF EXISTS "reforma_facil"."TipoParcela";
