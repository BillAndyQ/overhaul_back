import { BadRequestException } from '@nestjs/common';
import { citarColumna, validarPeriodo } from './listar-ot-periodo.dto.js';

describe('listado de OT con periodo (RF-06)', () => {
  it('cita cada parte de la columna que entrega Raw', () => {
    expect(citarColumna('OrdenTrabajo.createdAt')).toBe('"OrdenTrabajo"."createdAt"');
    expect(citarColumna('fechaCurso')).toBe('"fechaCurso"');
  });

  it('acepta periodos abiertos o en orden y rechaza "desde" posterior a "hasta"', () => {
    expect(() => validarPeriodo()).not.toThrow();
    expect(() => validarPeriodo('2026-11-01')).not.toThrow();
    expect(() => validarPeriodo('2026-11-01', '2026-11-01')).not.toThrow();
    expect(() => validarPeriodo('2026-12-01', '2026-11-01')).toThrow(BadRequestException);
  });
});
