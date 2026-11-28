import { MigrationInterface, QueryRunner } from 'typeorm';

export class LibroReclamaciones1795875579327 implements MigrationInterface {
  name = 'LibroReclamaciones1795875579327';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "reclamacion_correlativos" ("anio" integer NOT NULL, "ultimo" integer NOT NULL, CONSTRAINT "PK_c1f806f7f663c11f696b7423676" PRIMARY KEY ("anio"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."reclamaciones_tipo_documento_enum" AS ENUM('DNI', 'Carné de extranjería', 'Pasaporte', 'RUC')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."reclamaciones_tipo_consumo_enum" AS ENUM('Producto', 'Servicio')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."reclamaciones_tipo_reclamo_enum" AS ENUM('Reclamo', 'Queja')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."reclamaciones_estado_enum" AS ENUM('Pendiente', 'Respondido')`,
    );
    await queryRunner.query(
      `CREATE TABLE "reclamaciones" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "numeroHoja" character varying(20) NOT NULL, "fechaEmision" TIMESTAMP WITH TIME ZONE NOT NULL, "nombres" character varying(150) NOT NULL, "apellidos" character varying(150) NOT NULL, "tipoDocumento" "public"."reclamaciones_tipo_documento_enum" NOT NULL, "numeroDocumento" character varying(20) NOT NULL, "celular" character varying(20) NOT NULL, "correo" character varying(255) NOT NULL, "departamento" character varying(100) NOT NULL, "provincia" character varying(100) NOT NULL, "distrito" character varying(100) NOT NULL, "direccion" character varying(255) NOT NULL, "referencia" character varying(255) NOT NULL, "menorEdad" boolean NOT NULL, "apoderadoNombre" character varying(200), "apoderadoDocumento" character varying(20), "tipoConsumo" "public"."reclamaciones_tipo_consumo_enum" NOT NULL, "numeroPedido" character varying(100) NOT NULL, "fechaIncidente" date NOT NULL, "monto" numeric(12,2) NOT NULL, "descripcionBien" text NOT NULL, "tipoReclamo" "public"."reclamaciones_tipo_reclamo_enum" NOT NULL, "detalle" text NOT NULL, "pedido" text NOT NULL, "conformidad" boolean NOT NULL, "observacionesProveedor" text, "fechaRespuesta" TIMESTAMP WITH TIME ZONE, "respondidoPorId" uuid, "version" integer NOT NULL DEFAULT '1', "estado" "public"."reclamaciones_estado_enum" NOT NULL DEFAULT 'Pendiente', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_cc09a7b91ee5c47c8f59a247032" UNIQUE ("numeroHoja"), CONSTRAINT "PK_440c9dba17d1d35f1e8375c4294" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1e7e76a4d83ebff55d9929d9f7" ON "reclamaciones"  ("fechaEmision") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d845bfbc7e91b75261ef50d5ad" ON "reclamaciones"  ("numeroDocumento") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_44564b3c0cbea593849391ba41" ON "reclamaciones"  ("tipoReclamo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e984d8060e94c58c418a687b99" ON "reclamaciones"  ("estado") `,
    );
    await queryRunner.query(
      `ALTER TABLE "reclamaciones" ADD CONSTRAINT "FK_c92853c06c827a0d978a9410d8e" FOREIGN KEY ("respondidoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reclamaciones" DROP CONSTRAINT "FK_c92853c06c827a0d978a9410d8e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e984d8060e94c58c418a687b99"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_44564b3c0cbea593849391ba41"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d845bfbc7e91b75261ef50d5ad"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1e7e76a4d83ebff55d9929d9f7"`,
    );
    await queryRunner.query(`DROP TABLE "reclamaciones"`);
    await queryRunner.query(`DROP TYPE "public"."reclamaciones_estado_enum"`);
    await queryRunner.query(
      `DROP TYPE "public"."reclamaciones_tipo_reclamo_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."reclamaciones_tipo_consumo_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."reclamaciones_tipo_documento_enum"`,
    );
    await queryRunner.query(`DROP TABLE "reclamacion_correlativos"`);
  }
}
