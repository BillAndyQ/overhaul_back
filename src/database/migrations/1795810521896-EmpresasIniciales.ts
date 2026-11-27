import { MigrationInterface, QueryRunner } from 'typeorm';
import { EMPRESAS_INICIALES } from '../seeds/empresas-iniciales.js';

/**
 * Carga el catálogo inicial de empresas (RF-31). Es una migración de datos: corre una sola vez,
 * sola, al iniciar el backend en Docker (ver Dockerfile) o con `npm run migration:run` en desarrollo.
 * Una empresa cuyo RUC ya existe no se toca (se conserva su razón social y si está activa).
 */
export class EmpresasIniciales1795810521896 implements MigrationInterface {
  name = 'EmpresasIniciales1795810521896';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const valores = EMPRESAS_INICIALES.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(', ');
    await queryRunner.query(
      `INSERT INTO "empresas" ("ruc", "razonSocial") VALUES ${valores} ON CONFLICT ("ruc") DO NOTHING`,
      EMPRESAS_INICIALES.flat(),
    );
  }

  /** Quita solo las empresas de la lista que no están en ninguna OT. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "empresas" "e"
       WHERE "e"."ruc" = ANY($1)
         AND NOT EXISTS (SELECT 1 FROM "ordenes_trabajo" "ot" WHERE "ot"."empresaId" = "e"."id")`,
      [EMPRESAS_INICIALES.map(([ruc]) => ruc)],
    );
  }
}
