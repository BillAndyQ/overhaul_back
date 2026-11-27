import { Role } from '../auth/enums/role.enum.js';
import {
  type Accion,
  ACCIONES,
  type Modulo,
  MODULOS,
  PERMISOS_CAMPOS,
  PERMISOS_MODULOS,
} from './permisos.config.js';

const esSuper = (rol: Role) => rol === Role.SUPERADMIN;

/** ¿El rol puede realizar la acción en el módulo? */
export function puede(rol: Role, modulo: Modulo, accion: Accion): boolean {
  if (esSuper(rol)) return true;
  return PERMISOS_MODULOS[modulo][accion]?.includes(rol) ?? false;
}

/** ¿El rol puede ver/editar el campo? Si el campo no está restringido, manda el módulo. */
export function puedeCampo(rol: Role, modulo: Modulo, campo: string, accion: 'ver' | 'editar'): boolean {
  if (esSuper(rol)) return true;
  const regla = PERMISOS_CAMPOS[modulo]?.[campo]?.[accion];
  return regla ? regla.includes(rol) : puede(rol, modulo, accion);
}

/** Quita del registro los campos que el rol no puede ver. Usar en cada respuesta. */
export function filtrarLectura<T extends object>(rol: Role, modulo: Modulo, registro: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(registro).filter(([campo]) => puedeCampo(rol, modulo, campo, 'ver')),
  ) as Partial<T>;
}

/** Descarta del body los campos que el rol no puede editar. Usar antes de guardar. */
export function filtrarEscritura<T extends object>(rol: Role, modulo: Modulo, body: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(body).filter(([campo]) => puedeCampo(rol, modulo, campo, 'editar')),
  ) as Partial<T>;
}

export type PermisosDeRol = {
  modulos: Partial<Record<Modulo, Accion[]>>;
  campos: Partial<Record<Modulo, Record<string, Array<'ver' | 'editar'>>>>;
};

/** Resumen de permisos del rol, para que el frontend muestre solo lo permitido. */
export function permisosDeRol(rol: Role): PermisosDeRol {
  const modulos: PermisosDeRol['modulos'] = {};
  for (const modulo of MODULOS) {
    const acciones = ACCIONES.filter((accion) => puede(rol, modulo, accion));
    if (acciones.length) modulos[modulo] = acciones;
  }

  const campos: PermisosDeRol['campos'] = {};
  for (const modulo of Object.keys(PERMISOS_CAMPOS) as Modulo[]) {
    for (const campo of Object.keys(PERMISOS_CAMPOS[modulo] ?? {})) {
      const acciones = (['ver', 'editar'] as const).filter((a) => puedeCampo(rol, modulo, campo, a));
      (campos[modulo] ??= {})[campo] = acciones;
    }
  }

  return { modulos, campos };
}
