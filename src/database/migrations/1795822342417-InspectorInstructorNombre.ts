import { MigrationInterface, QueryRunner } from 'typeorm';

const CHECK = 'CHK_ordenes_trabajo_campos_por_tipo';
const campos = (instructor: string) =>
  `("tipo" = 'equipos' AND "lugar" IS NOT NULL) OR ("tipo" = 'personas' AND "proyectoId" IS NOT NULL AND "modalidad" IS NOT NULL AND "cursoId" IS NOT NULL AND "fechaCurso" IS NOT NULL AND "${instructor}" IS NOT NULL AND "certificadora" IS NOT NULL)`;

/**
 * Inspector (OT Equipos) e instructor (OT Personas) se pueden escribir o elegir de la lista:
 * cada OT guarda el nombre siempre y el id solo si se eligió de la lista. Las OT existentes
 * conservan su vínculo y toman el nombre del usuario o del catálogo.
 */
export class InspectorInstructorNombre1795822342417 implements MigrationInterface {
  name = 'InspectorInstructorNombre1795822342417';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Inspector: nombre del usuario elegido; el usuario pasa a ser opcional
    await queryRunner.query(`ALTER TABLE "ot_equipos" ADD "inspectorNombre" character varying(120)`);
    await queryRunner.query(
      `UPDATE "ot_equipos" "e" SET "inspectorNombre" = "u"."username" FROM "users" "u" WHERE "u"."id" = "e"."inspectorId"`,
    );
    await queryRunner.query(`ALTER TABLE "ot_equipos" ALTER COLUMN "inspectorNombre" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "ot_equipos" ALTER COLUMN "inspectorId" DROP NOT NULL`);

    // Instructor: nombre del catálogo; el CHECK exige el nombre en lugar del id
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "instructorNombre" character varying(200)`);
    await queryRunner.query(
      `UPDATE "ordenes_trabajo" "ot" SET "instructorNombre" = "i"."nombre" FROM "instructores" "i" WHERE "i"."id" = "ot"."instructorId"`,
    );
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "${CHECK}"`);
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "${CHECK}" CHECK (${campos('instructorNombre')})`);
  }

  /**
   * Vuelve a exigir el usuario inspector y el instructor del catálogo. Falla si alguna OT tiene un
   * nombre escrito sin vínculo: habría que vincularla (o borrarla) antes de revertir.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "${CHECK}"`);
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "${CHECK}" CHECK (${campos('instructorId')})`);
    await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "instructorNombre"`);
    await queryRunner.query(`ALTER TABLE "ot_equipos" ALTER COLUMN "inspectorId" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "ot_equipos" DROP COLUMN "inspectorNombre"`);
  }
}
