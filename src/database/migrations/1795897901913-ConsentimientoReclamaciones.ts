import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CL-02 y CL-03 (Ley 29733): consentimiento de la política de privacidad y autorización
 * opcional de la encuesta de satisfacción en el Libro de Reclamaciones.
 * Las hojas anteriores quedan sin consentimiento registrado (false / null).
 *
 * (El generador también proponía recrear "reclamaciones_estado_enum" con los mismos valores:
 * es una diferencia falsa de TypeORM y se quitó.)
 */
export class ConsentimientoReclamaciones1795897901913 implements MigrationInterface {
    name = 'ConsentimientoReclamaciones1795897901913'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "reclamaciones" ADD "aceptaPrivacidad" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" ADD "versionPoliticaPrivacidad" character varying(10)`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" ADD "autorizaEncuesta" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "reclamaciones" DROP COLUMN "autorizaEncuesta"`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" DROP COLUMN "versionPoliticaPrivacidad"`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" DROP COLUMN "aceptaPrivacidad"`);
    }

}
