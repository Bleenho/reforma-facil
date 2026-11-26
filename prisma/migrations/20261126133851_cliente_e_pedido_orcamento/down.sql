-- Reverte "cliente_e_pedido_orcamento".
DROP TABLE IF EXISTS "reforma_facil"."pedido_orcamento_foto";
DROP TABLE IF EXISTS "reforma_facil"."pedido_orcamento_resposta";
DROP TABLE IF EXISTS "reforma_facil"."pedido_orcamento";
DROP TABLE IF EXISTS "reforma_facil"."cliente_perfil";
DROP TYPE IF EXISTS "reforma_facil"."PrazoDesejado";
DROP TYPE IF EXISTS "reforma_facil"."StatusPedido";
