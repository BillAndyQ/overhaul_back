import { Role } from '../auth/enums/role.enum.js';
import { filtrarEscritura, filtrarLectura, permisosDeRol, puede, puedeCampo } from './permisos.js';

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

  it('el inspector no ve los costos de personas', () => {
    const registro = { dni: '12345678', nombres: 'Ana', costo_soles: 100, costo_dolares: 27 };
    expect(filtrarLectura(Role.INSPECTOR, 'ot_persona', registro)).toEqual({ dni: '12345678', nombres: 'Ana' });
    expect(filtrarLectura(Role.GERENTE, 'ot_persona', registro)).toEqual(registro);
  });

  it('el gerente no puede editar costos aunque edite la OT', () => {
    const body = { nombres: 'Ana', costo_soles: 999 };
    expect(filtrarEscritura(Role.GERENTE, 'ot_persona', body)).toEqual({ nombres: 'Ana' });
    expect(filtrarEscritura(Role.CONTADOR, 'ot_persona', body)).toEqual({ costo_soles: 999 });
  });

  it('resume los permisos del rol para el frontend', () => {
    const { modulos, campos } = permisosDeRol(Role.CONTADOR);
    expect(modulos.factura).toEqual(['ver', 'crear', 'editar']);
    expect(modulos.curso).toBeUndefined();
    expect(campos.ot_persona?.costo_soles).toEqual(['ver', 'editar']);
  });
});
