-- Roda só na primeira vez que o volume do Postgres local é criado.
-- Banco separado para os testes automatizados (DATABASE_URL_TEST).
CREATE DATABASE reforma_test OWNER reforma;
