import { Role } from '../auth/enums/role.enum.js';
import { camposNoEditables, filtrarLecturaProfunda } from './campos.js';

describe('campos (RF-04)', () => {
  const ot = {
    n_ot: 'OM-11-2026-000001',
    fecha: new Date('2026-11-27T00:00:00Z'),
    personas: [
      { dni: '12345678', costo_soles: 100, costo_dolares: 27, tipo_cambio: 3.7 },
      { dni: '87654321', costo_soles: 200, costo_dolares: 54, tipo_cambio: 3.7 },
    ],
  };

  describe('filtrarLecturaProfunda', () => {
    it('quita los costos al inspector en todos los niveles', () => {
      const r = filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', ot);
      expect(r.personas).toEqual([{ dni: '12345678' }, { dni: '87654321' }]);
      expect(r.n_ot).toBe(ot.n_ot);
    });

    it('conserva los costos para el gerente', () => {
      expect(filtrarLecturaProfunda(Role.GERENTE, 'ot_persona', ot)).toEqual(ot);
    });

    it('no rompe fechas ni valores simples', () => {
      const r = filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', ot);
      expect(r.fecha).toBeInstanceOf(Date);
      expect(filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', null)).toBeNull();
      expect(filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', 'texto')).toBe('texto');
    });

    it('filtra listas y respuestas paginadas', () => {
      const pagina = { data: [ot], total: 1 };
      const r = filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', pagina);
      expect(r.data[0].personas[0]).toEqual({ dni: '12345678' });
      expect(r.total).toBe(1);
    });

    it('no modifica el objeto original', () => {
      filtrarLecturaProfunda(Role.INSPECTOR, 'ot_persona', ot);
      expect(ot.personas[0].costo_soles).toBe(100);
    });
  });

  describe('camposNoEditables', () => {
    it('detecta campos restringidos anidados con su ruta', () => {
      const body = { personas: [{ dni: '1' }, { dni: '2', costo_soles: 50 }] };
      expect(camposNoEditables(Role.GERENTE, 'ot_persona', body)).toEqual(['personas[1].costo_soles']);
    });

    it('permite al contador editar costos', () => {
      expect(camposNoEditables(Role.CONTADOR, 'ot_persona', { costo_soles: 50, costo_dolares: 13 })).toEqual([]);
    });

    it('nadie salvo el superadmin edita el tipo de cambio', () => {
      expect(camposNoEditables(Role.CONTADOR, 'ot_persona', { tipo_cambio: 4 })).toEqual(['tipo_cambio']);
      expect(camposNoEditables(Role.SUPERADMIN, 'ot_persona', { tipo_cambio: 4 })).toEqual([]);
    });

    it('rechaza el campo aunque venga vacío', () => {
      expect(camposNoEditables(Role.INSPECTOR, 'ot_persona', { costo_soles: null })).toEqual(['costo_soles']);
    });

    it('los campos no restringidos pasan', () => {
      expect(camposNoEditables(Role.INSPECTOR, 'ot_persona', { dni: '1', comentarios: 'ok' })).toEqual([]);
    });
  });
});
