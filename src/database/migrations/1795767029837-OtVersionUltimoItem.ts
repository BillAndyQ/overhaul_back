import { MigrationInterface, QueryRunner } from "typeorm";

export class OtVersionUltimoItem1795767029837 implements MigrationInterface {
    name = 'OtVersionUltimoItem1795767029837'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "version" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "ultimoItem" integer NOT NULL DEFAULT '0'`);
        // OT existentes: el último ítem asignado es el mayor que ya tienen
        await queryRunner.query(
            `UPDATE "ordenes_trabajo" ot SET "ultimoItem" = sub.maximo
             FROM (SELECT "otId", MAX("item") AS maximo FROM "ot_equipos" GROUP BY "otId") sub
             WHERE sub."otId" = ot."id"`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "ultimoItem"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "version"`);
    }

}
