-- Reverte "orcamento_visita_negocio".
DROP TABLE IF EXISTS "reforma_facil"."negocio";
DROP TABLE IF EXISTS "reforma_facil"."rodada_negociacao";
DROP TABLE IF EXISTS "reforma_facil"."orcamento";
DROP TABLE IF EXISTS "reforma_facil"."visita_tecnica";
DROP TYPE IF EXISTS "reforma_facil"."SituacaoNegocio";
DROP TYPE IF EXISTS "reforma_facil"."SituacaoRodada";
DROP TYPE IF EXISTS "reforma_facil"."SituacaoOrcamento";
DROP TYPE IF EXISTS "reforma_facil"."SituacaoVisita";
