-- Reverte "usuarios_e_login". Não apaga o schema reforma_facil.
DROP TABLE IF EXISTS "reforma_facil"."limite_tentativas";
DROP TABLE IF EXISTS "reforma_facil"."token_redefinicao_senha";
DROP TABLE IF EXISTS "reforma_facil"."verificacao";
DROP TABLE IF EXISTS "reforma_facil"."conta";
DROP TABLE IF EXISTS "reforma_facil"."sessao";
DROP TABLE IF EXISTS "reforma_facil"."usuario";
DROP TYPE IF EXISTS "reforma_facil"."Papel";
