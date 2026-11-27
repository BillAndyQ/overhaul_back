import { SetMetadata } from '@nestjs/common';
import type { Accion, Modulo } from './permisos.config.js';

export const PERMISO_KEY = 'permiso';

export type PermisoRequerido = [Modulo, Accion];

/**
 * Exige un permiso del archivo permisos.config.ts.
 * Ej.: @Permiso('factura', 'crear')
 */
export const Permiso = (modulo: Modulo, accion: Accion) =>
  SetMetadata<string, PermisoRequerido[]>(PERMISO_KEY, [[modulo, accion]]);

/**
 * Basta con tener UNO de los permisos indicados.
 * Ej.: quien puede crear OT puede consultar empresas para elegir una:
 *   @PermisoAlguno(['empresa', 'ver'], ['ot_equipo', 'crear'])
 */
export const PermisoAlguno = (...permisos: PermisoRequerido[]) =>
  SetMetadata<string, PermisoRequerido[]>(PERMISO_KEY, permisos);
