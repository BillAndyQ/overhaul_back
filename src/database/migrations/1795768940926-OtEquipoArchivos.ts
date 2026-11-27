import { MigrationInterface, QueryRunner } from "typeorm";

export class OtEquipoArchivos1795768940926 implements MigrationInterface {
    name = 'OtEquipoArchivos1795768940926'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."ot_equipo_archivos_tipo_enum" AS ENUM('certificado', 'informe_final', 'informe_campo', 'foto')`);
        await queryRunner.query(`CREATE TABLE "ot_equipo_archivos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "equipoId" uuid NOT NULL, "tipo" "public"."ot_equipo_archivos_tipo_enum" NOT NULL, "clave" character varying(300) NOT NULL, "nombreOriginal" character varying(255) NOT NULL, "mimeType" character varying(100) NOT NULL, "tamano" integer NOT NULL, "subidoPorId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_8c29b9dc29ab15234bef4f179ac" UNIQUE ("clave"), CONSTRAINT "PK_20f2fa8e2cf41f9e973b1b3c4ad" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_cdcbc1a1a0d11364e5eb17c458" ON "ot_equipo_archivos"  ("equipoId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ot_equipo_archivos_documento" ON "ot_equipo_archivos"  ("equipoId", "tipo") WHERE "tipo" <> 'foto'`);
        await queryRunner.query(`ALTER TABLE "ot_equipo_archivos" ADD CONSTRAINT "FK_cdcbc1a1a0d11364e5eb17c458b" FOREIGN KEY ("equipoId") REFERENCES "ot_equipos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ot_equipo_archivos" ADD CONSTRAINT "FK_703d869b9e077ac7c8b97faf4f3" FOREIGN KEY ("subidoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ot_equipo_archivos" DROP CONSTRAINT "FK_703d869b9e077ac7c8b97faf4f3"`);
        await queryRunner.query(`ALTER TABLE "ot_equipo_archivos" DROP CONSTRAINT "FK_cdcbc1a1a0d11364e5eb17c458b"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ot_equipo_archivos_documento"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cdcbc1a1a0d11364e5eb17c458"`);
        await queryRunner.query(`DROP TABLE "ot_equipo_archivos"`);
        await queryRunner.query(`DROP TYPE "public"."ot_equipo_archivos_tipo_enum"`);
    }

}
