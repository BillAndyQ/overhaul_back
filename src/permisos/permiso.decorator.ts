import { SetMetadata } from '@nestjs/common';
import type { Accion, Modulo } from './permisos.config.js';

export const PERMISO_KEY = 'permiso';

/**
 * Exige un permiso del archivo permisos.config.ts.
 * Ej.: @Permiso('factura', 'crear')
 */
export const Permiso = (modulo: Modulo, accion: Accion) => SetMetadata(PERMISO_KEY, { modulo, accion });
