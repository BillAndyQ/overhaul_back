import { MigrationInterface, QueryRunner } from "typeorm";

export class OtPersonas1795771406549 implements MigrationInterface {
    name = 'OtPersonas1795771406549'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "proyectos" ("id" SERIAL NOT NULL, "nombre" character varying(200) NOT NULL, "activo" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_b53cc54cdb4f19fc1c5aebff49f" UNIQUE ("nombre"), CONSTRAINT "PK_4763a49914127cbdde2143db52a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "cursos" ("id" SERIAL NOT NULL, "nombre" character varying(200) NOT NULL, "activo" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_737d2b1a2a459a3711c83776671" UNIQUE ("nombre"), CONSTRAINT "PK_391c5a635ef6b4bd0a46cb75653" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "instructores" ("id" SERIAL NOT NULL, "nombre" character varying(200) NOT NULL, "activo" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_1dad9d3ad7e8c0504c280d22fe7" UNIQUE ("nombre"), CONSTRAINT "PK_e5ce2eae557a24aab6bc206e31b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "ot_personas" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "otId" uuid NOT NULL, "item" integer NOT NULL, "codigo" character varying(30) NOT NULL, "dni" character varying(8) NOT NULL, "nombres" character varying(120) NOT NULL, "apellidos" character varying(120) NOT NULL, "numeroVeces" smallint NOT NULL, "aprobo" boolean NOT NULL, "comentarios" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_48649b8e9ca0b338ae73d887224" UNIQUE ("codigo"), CONSTRAINT "UQ_c675b4013be0097e73c13aad070" UNIQUE ("otId", "item"), CONSTRAINT "CHK_ot_personas_numero_veces" CHECK ("numeroVeces" BETWEEN 1 AND 3), CONSTRAINT "PK_791bc6ca2433c3e86dceb45bcad" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_f96ca5a81801ce535617cdc06c" ON "ot_personas"  ("dni") `);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "proyectoId" integer`);
        await queryRunner.query(`CREATE TYPE "public"."ordenes_trabajo_modalidad_enum" AS ENUM('presencial', 'virtual')`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "modalidad" "public"."ordenes_trabajo_modalidad_enum"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "cursoId" integer`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "fechaCurso" date`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "instructorId" integer`);
        await queryRunner.query(`CREATE TYPE "public"."ordenes_trabajo_certificadora_enum" AS ENUM('OVERHAUL', 'PREXA')`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD "certificadora" "public"."ordenes_trabajo_certificadora_enum"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ALTER COLUMN "lugar" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_23b8ac970ce7b63659295168d8" ON "ordenes_trabajo"  ("cursoId") `);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "CHK_ordenes_trabajo_campos_por_tipo" CHECK (("tipo" = 'equipos' AND "lugar" IS NOT NULL) OR ("tipo" = 'personas' AND "proyectoId" IS NOT NULL AND "modalidad" IS NOT NULL AND "cursoId" IS NOT NULL AND "fechaCurso" IS NOT NULL AND "instructorId" IS NOT NULL AND "certificadora" IS NOT NULL))`);
        await queryRunner.query(`ALTER TABLE "ot_personas" ADD CONSTRAINT "FK_fa471abfc1b0e581107b3f38b9f" FOREIGN KEY ("otId") REFERENCES "ordenes_trabajo"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "FK_5498a9a769d4aee8e9f6624f383" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "FK_23b8ac970ce7b63659295168d8f" FOREIGN KEY ("cursoId") REFERENCES "cursos"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "FK_aacf86a65f3cb62bc2070b3c526" FOREIGN KEY ("instructorId") REFERENCES "instructores"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "FK_aacf86a65f3cb62bc2070b3c526"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "FK_23b8ac970ce7b63659295168d8f"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "FK_5498a9a769d4aee8e9f6624f383"`);
        await queryRunner.query(`ALTER TABLE "ot_personas" DROP CONSTRAINT "FK_fa471abfc1b0e581107b3f38b9f"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "CHK_ordenes_trabajo_campos_por_tipo"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_23b8ac970ce7b63659295168d8"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ALTER COLUMN "lugar" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "certificadora"`);
        await queryRunner.query(`DROP TYPE "public"."ordenes_trabajo_certificadora_enum"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "instructorId"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "fechaCurso"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "cursoId"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "modalidad"`);
        await queryRunner.query(`DROP TYPE "public"."ordenes_trabajo_modalidad_enum"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP COLUMN "proyectoId"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f96ca5a81801ce535617cdc06c"`);
        await queryRunner.query(`DROP TABLE "ot_personas"`);
        await queryRunner.query(`DROP TABLE "instructores"`);
        await queryRunner.query(`DROP TABLE "cursos"`);
        await queryRunner.query(`DROP TABLE "proyectos"`);
    }

}
