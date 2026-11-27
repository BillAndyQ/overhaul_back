import { MigrationInterface, QueryRunner } from 'typeorm';

export class Facturas1795813071658 implements MigrationInterface {
  name = 'Facturas1795813071658';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "factura_items" ("id" SERIAL NOT NULL, "facturaId" integer NOT NULL, "otEquipoId" uuid, "otPersonaId" uuid, "monto" numeric(14,2) NOT NULL, CONSTRAINT "UQ_4a1cfe4017624bf7f6d4f72acc3" UNIQUE ("otEquipoId"), CONSTRAINT "UQ_84683e2eb686a575d7e5d70c6f9" UNIQUE ("otPersonaId"), CONSTRAINT "CHK_factura_items_monto" CHECK ("monto" > 0), CONSTRAINT "CHK_factura_items_un_item" CHECK (("otEquipoId" IS NOT NULL AND "otPersonaId" IS NULL) OR ("otEquipoId" IS NULL AND "otPersonaId" IS NOT NULL)), CONSTRAINT "PK_aac06680182ead9cc74ce7d6b1e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_41e13c4a0928217546fd29257c" ON "factura_items"  ("facturaId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."facturas_moneda_enum" AS ENUM('PEN', 'USD')`,
    );
    await queryRunner.query(
      `CREATE TABLE "facturas" ("id" SERIAL NOT NULL, "numero" character varying(30) NOT NULL, "fecha" date NOT NULL, "otId" uuid NOT NULL, "numeroServicio" character varying(50), "numeroCotizacion" character varying(50), "moneda" "public"."facturas_moneda_enum" NOT NULL, "tipoCambio" numeric(10,4), "subtotal" numeric(14,2) NOT NULL, "igv" numeric(14,2) NOT NULL, "total" numeric(14,2) NOT NULL, "aplicaDetraccion" boolean NOT NULL DEFAULT false, "porcentajeDetraccion" numeric(5,2), "montoDetraccion" numeric(14,2), "facturado" boolean NOT NULL DEFAULT false, "pagado" boolean NOT NULL DEFAULT false, "detraccionPagada" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '1', "creadoPorId" uuid NOT NULL, "actualizadoPorId" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_e96e0896b0f2a4319d61fcf9ff7" UNIQUE ("numero"), CONSTRAINT "CHK_facturas_tipo_cambio" CHECK ("moneda" = 'PEN' OR "tipoCambio" IS NOT NULL), CONSTRAINT "PK_f302947c1e4773639b20707a8bc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_24a43e05fcdbe794c49952dc9c" ON "facturas"  ("otId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" ADD CONSTRAINT "FK_41e13c4a0928217546fd29257c9" FOREIGN KEY ("facturaId") REFERENCES "facturas"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" ADD CONSTRAINT "FK_4a1cfe4017624bf7f6d4f72acc3" FOREIGN KEY ("otEquipoId") REFERENCES "ot_equipos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" ADD CONSTRAINT "FK_84683e2eb686a575d7e5d70c6f9" FOREIGN KEY ("otPersonaId") REFERENCES "ot_personas"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "facturas" ADD CONSTRAINT "FK_24a43e05fcdbe794c49952dc9c7" FOREIGN KEY ("otId") REFERENCES "ordenes_trabajo"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "facturas" ADD CONSTRAINT "FK_51133f287c38484da5eb83d29d8" FOREIGN KEY ("creadoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "facturas" ADD CONSTRAINT "FK_81d81f393a631e69d30341ab235" FOREIGN KEY ("actualizadoPorId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "facturas" DROP CONSTRAINT "FK_81d81f393a631e69d30341ab235"`,
    );
    await queryRunner.query(
      `ALTER TABLE "facturas" DROP CONSTRAINT "FK_51133f287c38484da5eb83d29d8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "facturas" DROP CONSTRAINT "FK_24a43e05fcdbe794c49952dc9c7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" DROP CONSTRAINT "FK_84683e2eb686a575d7e5d70c6f9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" DROP CONSTRAINT "FK_4a1cfe4017624bf7f6d4f72acc3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "factura_items" DROP CONSTRAINT "FK_41e13c4a0928217546fd29257c9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_24a43e05fcdbe794c49952dc9c"`,
    );
    await queryRunner.query(`DROP TABLE "facturas"`);
    await queryRunner.query(`DROP TYPE "public"."facturas_moneda_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_41e13c4a0928217546fd29257c"`,
    );
    await queryRunner.query(`DROP TABLE "factura_items"`);
  }
}
