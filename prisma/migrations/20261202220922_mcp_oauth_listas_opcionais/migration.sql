/*
  Warnings:

  - The `resources` column on the `oauth_access_token` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `requested_user_info_claims` column on the `oauth_access_token` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `scopes` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `client_credentials_scopes` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `contacts` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `post_logout_redirect_uris` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `grant_types` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `response_types` column on the `oauth_client` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `resources` column on the `oauth_consent` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `requested_user_info_claims` column on the `oauth_consent` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `resources` column on the `oauth_refresh_token` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `requested_user_info_claims` column on the `oauth_refresh_token` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `allowed_scopes` column on the `oauth_resource` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "reforma_facil"."oauth_access_token" DROP COLUMN "resources",
ADD COLUMN     "resources" JSONB,
DROP COLUMN "requested_user_info_claims",
ADD COLUMN     "requested_user_info_claims" JSONB;

-- AlterTable
ALTER TABLE "reforma_facil"."oauth_client" DROP COLUMN "scopes",
ADD COLUMN     "scopes" JSONB,
DROP COLUMN "client_credentials_scopes",
ADD COLUMN     "client_credentials_scopes" JSONB,
DROP COLUMN "contacts",
ADD COLUMN     "contacts" JSONB,
DROP COLUMN "post_logout_redirect_uris",
ADD COLUMN     "post_logout_redirect_uris" JSONB,
DROP COLUMN "grant_types",
ADD COLUMN     "grant_types" JSONB,
DROP COLUMN "response_types",
ADD COLUMN     "response_types" JSONB;

-- AlterTable
ALTER TABLE "reforma_facil"."oauth_consent" DROP COLUMN "resources",
ADD COLUMN     "resources" JSONB,
DROP COLUMN "requested_user_info_claims",
ADD COLUMN     "requested_user_info_claims" JSONB;

-- AlterTable
ALTER TABLE "reforma_facil"."oauth_refresh_token" DROP COLUMN "resources",
ADD COLUMN     "resources" JSONB,
DROP COLUMN "requested_user_info_claims",
ADD COLUMN     "requested_user_info_claims" JSONB;

-- AlterTable
ALTER TABLE "reforma_facil"."oauth_resource" DROP COLUMN "allowed_scopes",
ADD COLUMN     "allowed_scopes" JSONB;
