import { MigrationInterface, QueryRunner } from "typeorm";

export class EmpresasActiva1795774448005 implements MigrationInterface {
    name = 'EmpresasActiva1795774448005'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "empresas" ADD "activa" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "empresas" ADD "updatedAt" TIMESTAMP NOT NULL DEFAULT now()`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "empresas" DROP COLUMN "updatedAt"`);
        await queryRunner.query(`ALTER TABLE "empresas" DROP COLUMN "activa"`);
    }

}
