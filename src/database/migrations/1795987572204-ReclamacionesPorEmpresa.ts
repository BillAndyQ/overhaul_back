import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Libro de Reclamaciones por empresa (CL-05 de PREXA): cada hoja es de OVERHAUL o de PREXA y cada
 * empresa tiene su correlativo por año. Las hojas y correlativos existentes quedan como OVERHAUL.
 *
 * Revisada a mano: `migration:generate` creaba el tipo enum dos veces (lo comparten las dos tablas)
 * y recreaba `reclamaciones_estado_enum` con los mismos valores (ruido de TypeORM, sin cambios reales).
 */
export class ReclamacionesPorEmpresa1795987572204 implements MigrationInterface {
    name = 'ReclamacionesPorEmpresa1795987572204'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."reclamaciones_proveedor_enum" AS ENUM('OVERHAUL', 'PREXA')`);

        // Correlativos: la clave pasa de (anio) a (anio, proveedor)
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" ADD "proveedor" "public"."reclamaciones_proveedor_enum" NOT NULL DEFAULT 'OVERHAUL'`);
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" DROP CONSTRAINT "PK_c1f806f7f663c11f696b7423676"`);
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" ADD CONSTRAINT "PK_d4d12bf340ef9c771adb83d3eea" PRIMARY KEY ("anio", "proveedor")`);

        // Hojas
        await queryRunner.query(`ALTER TABLE "reclamaciones" ADD "proveedor" "public"."reclamaciones_proveedor_enum" NOT NULL DEFAULT 'OVERHAUL'`);
        await queryRunner.query(`CREATE INDEX "IDX_a9ba63426683f43906d17e838f" ON "reclamaciones" ("proveedor") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Al volver atrás se pierde a qué empresa pertenece cada hoja. Los correlativos de PREXA se
        // borran (si no, chocarían con los de OVERHAUL del mismo año en la clave anterior).
        await queryRunner.query(`DROP INDEX "public"."IDX_a9ba63426683f43906d17e838f"`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" DROP COLUMN "proveedor"`);

        await queryRunner.query(`DELETE FROM "reclamacion_correlativos" WHERE "proveedor" <> 'OVERHAUL'`);
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" DROP CONSTRAINT "PK_d4d12bf340ef9c771adb83d3eea"`);
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" ADD CONSTRAINT "PK_c1f806f7f663c11f696b7423676" PRIMARY KEY ("anio")`);
        await queryRunner.query(`ALTER TABLE "reclamacion_correlativos" DROP COLUMN "proveedor"`);

        await queryRunner.query(`DROP TYPE "public"."reclamaciones_proveedor_enum"`);
    }

}
