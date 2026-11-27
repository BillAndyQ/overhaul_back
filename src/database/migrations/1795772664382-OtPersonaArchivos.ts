import { MigrationInterface, QueryRunner } from "typeorm";

export class OtPersonaArchivos1795772664382 implements MigrationInterface {
    name = 'OtPersonaArchivos1795772664382'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."ot_persona_archivos_tipo_enum" AS ENUM('certificado')`);
        await queryRunner.query(`CREATE TABLE "ot_persona_archivos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "personaId" uuid NOT NULL, "tipo" "public"."ot_persona_archivos_tipo_enum" NOT NULL, "clave" character varying(300) NOT NULL, "nombreOriginal" character varying(255) NOT NULL, "mimeType" character varying(100) NOT NULL, "tamano" integer NOT NULL, "subidoPorId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_e750062b8fd2ae29d7568b0b5a5" UNIQUE ("clave"), CONSTRAINT "UQ_ot_persona_archivos_persona_tipo" UNIQUE ("personaId", "tipo"), CONSTRAINT "PK_4d989439b4ea8d6bad34b7015e4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "ot_persona_archivos" ADD CONSTRAINT "FK_82bfbc22c435160dc25485a19d4" FOREIGN KEY ("personaId") REFERENCES "ot_personas"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ot_persona_archivos" ADD CONSTRAINT "FK_c90e37c6915141b78ca0c125a48" FOREIGN KEY ("subidoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ot_persona_archivos" DROP CONSTRAINT "FK_c90e37c6915141b78ca0c125a48"`);
        await queryRunner.query(`ALTER TABLE "ot_persona_archivos" DROP CONSTRAINT "FK_82bfbc22c435160dc25485a19d4"`);
        await queryRunner.query(`DROP TABLE "ot_persona_archivos"`);
        await queryRunner.query(`DROP TYPE "public"."ot_persona_archivos_tipo_enum"`);
    }

}
