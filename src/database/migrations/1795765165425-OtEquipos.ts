import { MigrationInterface, QueryRunner } from "typeorm";

export class OtEquipos1795765165425 implements MigrationInterface {
    name = 'OtEquipos1795765165425'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "empresas" ("id" SERIAL NOT NULL, "razonSocial" character varying(200) NOT NULL, "ruc" character varying(11) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_febfecf7816478e76da58585a57" UNIQUE ("ruc"), CONSTRAINT "PK_ce7b122b37c6499bfd6520873e1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."ot_equipos_certificadora_enum" AS ENUM('OVERHAUL', 'PREXA')`);
        await queryRunner.query(`CREATE TYPE "public"."ot_equipos_tiposervicio_enum" AS ENUM('NDT', 'IZAJE', 'MANTENIMIENTO_INDUSTRIAL', 'FARADAY', 'METROLOGIA', 'CALCULO_ESTRUCTURAL')`);
        await queryRunner.query(`CREATE TABLE "ot_equipos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "otId" uuid NOT NULL, "item" integer NOT NULL, "codigo" character varying(30) NOT NULL, "fechaServicio" date NOT NULL, "inspectorId" uuid NOT NULL, "certificadora" "public"."ot_equipos_certificadora_enum" NOT NULL, "tipoUnidad" character varying(100) NOT NULL, "tipoServicio" "public"."ot_equipos_tiposervicio_enum" NOT NULL, "placa" character varying(30) NOT NULL, "observacion" text, "comentarios" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_a22c0c56b53803742cd807ec1e1" UNIQUE ("codigo"), CONSTRAINT "UQ_01050203a6fb3503418d439b473" UNIQUE ("otId", "item"), CONSTRAINT "PK_16c7eafb47fdb96ad39a0955da9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b09d18e9c6e9ce4b283be0f703" ON "ot_equipos"  ("placa") `);
        await queryRunner.query(`CREATE TYPE "public"."ordenes_trabajo_tipo_enum" AS ENUM('equipos', 'personas')`);
        await queryRunner.query(`CREATE TYPE "public"."ordenes_trabajo_estado_enum" AS ENUM('abierta', 'cerrada')`);
        await queryRunner.query(`CREATE TABLE "ordenes_trabajo" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "numero" integer NOT NULL, "codigo" character varying(20) NOT NULL, "tipo" "public"."ordenes_trabajo_tipo_enum" NOT NULL, "empresaId" integer NOT NULL, "lugar" character varying(200) NOT NULL, "descripcionServicio" text, "estado" "public"."ordenes_trabajo_estado_enum" NOT NULL DEFAULT 'abierta', "creadoPorId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_95e918883617824d172daf42cea" UNIQUE ("numero"), CONSTRAINT "UQ_52b6da1a0dccc586847ec1380cf" UNIQUE ("codigo"), CONSTRAINT "PK_5f8d68249311211057d4ab1fbbb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "ot_equipos" ADD CONSTRAINT "FK_ca609334a6ee73d2afbdfb82c1a" FOREIGN KEY ("otId") REFERENCES "ordenes_trabajo"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ot_equipos" ADD CONSTRAINT "FK_410ba63ade0ee86ad8714eeaeee" FOREIGN KEY ("inspectorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "FK_254b8c1172ef2fa0687f407226b" FOREIGN KEY ("empresaId") REFERENCES "empresas"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "FK_995069918003d0683b3b7766c26" FOREIGN KEY ("creadoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        // Correlativo único de OT (equipos y personas comparten la serie; nunca se reinicia)
        await queryRunner.query(`CREATE SEQUENCE "ot_numero_seq" AS integer START 1`);
        await queryRunner.query(`CREATE INDEX "IDX_ordenes_trabajo_tipo_numero" ON "ordenes_trabajo" ("tipo", "numero")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_ordenes_trabajo_tipo_numero"`);
        await queryRunner.query(`DROP SEQUENCE "ot_numero_seq"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "FK_995069918003d0683b3b7766c26"`);
        await queryRunner.query(`ALTER TABLE "ordenes_trabajo" DROP CONSTRAINT "FK_254b8c1172ef2fa0687f407226b"`);
        await queryRunner.query(`ALTER TABLE "ot_equipos" DROP CONSTRAINT "FK_410ba63ade0ee86ad8714eeaeee"`);
        await queryRunner.query(`ALTER TABLE "ot_equipos" DROP CONSTRAINT "FK_ca609334a6ee73d2afbdfb82c1a"`);
        await queryRunner.query(`DROP TABLE "ordenes_trabajo"`);
        await queryRunner.query(`DROP TYPE "public"."ordenes_trabajo_estado_enum"`);
        await queryRunner.query(`DROP TYPE "public"."ordenes_trabajo_tipo_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b09d18e9c6e9ce4b283be0f703"`);
        await queryRunner.query(`DROP TABLE "ot_equipos"`);
        await queryRunner.query(`DROP TYPE "public"."ot_equipos_tiposervicio_enum"`);
        await queryRunner.query(`DROP TYPE "public"."ot_equipos_certificadora_enum"`);
        await queryRunner.query(`DROP TABLE "empresas"`);
    }

}
