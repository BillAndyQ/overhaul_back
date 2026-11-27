import { Role } from '../auth/enums/role.enum.js';
import { permisosDeRol, puede, puedeCampo } from './permisos.js';

describe('permisos', () => {
  it('el superadmin puede todo', () => {
    expect(puede(Role.SUPERADMIN, 'usuario', 'eliminar')).toBe(true);
    expect(puedeCampo(Role.SUPERADMIN, 'ot_persona', 'costo_soles', 'ver')).toBe(true);
  });

  it('respeta la matriz de módulos', () => {
    expect(puede(Role.CONTADOR, 'factura', 'crear')).toBe(true);
    expect(puede(Role.GERENTE, 'factura', 'crear')).toBe(false);
    expect(puede(Role.INSPECTOR, 'factura', 'ver')).toBe(false);
    expect(puede(Role.ADMIN, 'usuario', 'ver')).toBe(false);
  });

  it('permisos por campo', () => {
    expect(puedeCampo(Role.INSPECTOR, 'ot_persona', 'costo_soles', 'ver')).toBe(false);
    expect(puedeCampo(Role.GERENTE, 'ot_persona', 'costo_soles', 'ver')).toBe(true);
    expect(puedeCampo(Role.GERENTE, 'ot_persona', 'costo_soles', 'editar')).toBe(false);
    expect(puedeCampo(Role.CONTADOR, 'ot_persona', 'costo_soles', 'editar')).toBe(true);
  });

  it('resume los permisos del rol para el frontend', () => {
    const { modulos, campos } = permisosDeRol(Role.CONTADOR);
    expect(modulos.factura).toEqual(['ver', 'crear', 'editar']);
    expect(modulos.curso).toBeUndefined();
    expect(campos.ot_persona?.costo_soles).toEqual(['ver', 'editar']);
  });
});
