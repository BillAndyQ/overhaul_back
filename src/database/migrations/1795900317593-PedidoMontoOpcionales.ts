import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CL-06: el N° de pedido y el monto del Libro de Reclamaciones pasan a ser opcionales
 * (el Reglamento solo exige nombre, documento, domicilio o correo y el detalle).
 *
 * (El generador también proponía recrear "reclamaciones_estado_enum" con los mismos valores:
 * es una diferencia falsa de TypeORM y se quitó.)
 */
export class PedidoMontoOpcionales1795900317593 implements MigrationInterface {
    name = 'PedidoMontoOpcionales1795900317593'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "reclamaciones" ALTER COLUMN "numeroPedido" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" ALTER COLUMN "monto" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Las hojas registradas sin estos datos necesitan un valor para volver a NOT NULL
        await queryRunner.query(`UPDATE "reclamaciones" SET "monto" = 0 WHERE "monto" IS NULL`);
        await queryRunner.query(`UPDATE "reclamaciones" SET "numeroPedido" = '' WHERE "numeroPedido" IS NULL`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" ALTER COLUMN "monto" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "reclamaciones" ALTER COLUMN "numeroPedido" SET NOT NULL`);
    }

}
