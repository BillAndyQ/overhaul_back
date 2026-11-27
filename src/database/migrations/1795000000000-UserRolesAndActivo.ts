import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * RF-01: roles del sistema (superadmin, admin, inspector, gerente, contador)
 * y columna "activo" para poder desactivar usuarios.
 * Los usuarios existentes con rol 'user' pasan a 'inspector'.
 */
export class UserRolesAndActivo1795000000000 implements MigrationInterface {
  name = 'UserRolesAndActivo1795000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`);
    await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
    await queryRunner.query(
      `CREATE TYPE "public"."users_role_enum" AS ENUM('superadmin', 'admin', 'inspector', 'gerente', 'contador')`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum"
       USING (CASE "role"::text WHEN 'user' THEN 'inspector' ELSE "role"::text END)::"public"."users_role_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);
    await queryRunner.query(`ALTER TABLE "users" ADD "activo" boolean NOT NULL DEFAULT true`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "activo"`);
    await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_new"`);
    await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('admin', 'user')`);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum"
       USING (CASE WHEN "role"::text IN ('superadmin', 'admin') THEN 'admin' ELSE 'user' END)::"public"."users_role_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'user'`);
    await queryRunner.query(`DROP TYPE "public"."users_role_enum_new"`);
  }
}
