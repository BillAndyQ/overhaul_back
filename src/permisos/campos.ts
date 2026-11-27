/**
 * RF-04: aplicación de los permisos por campo en el servidor.
 *
 * Los campos restringidos se buscan en cualquier nivel del objeto (por ejemplo,
 * `personas[0].costo_soles` dentro de una OT), porque las respuestas suelen
 * incluir relaciones anidadas.
 */
import { Role } from '../auth/enums/role.enum.js';
import { type Modulo, PERMISOS_CAMPOS } from './permisos.config.js';

type AccionCampo = 'ver' | 'editar';

/** ¿El campo está restringido en el módulo y el rol NO tiene la acción? */
function campoBloqueado(rol: Role, modulo: Modulo, campo: string, accion: AccionCampo): boolean {
  if (rol === Role.SUPERADMIN) return false;
  const regla = PERMISOS_CAMPOS[modulo]?.[campo];
  if (!regla) return false; // campo no restringido: lo controla el permiso del módulo
  return !(regla[accion]?.includes(rol) ?? false);
}

/** Objetos que se recorren: los literales y las entidades de TypeORM. Fechas, buffers, etc. se dejan tal cual. */
function esRecorrible(valor: unknown): valor is Record<string, unknown> {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    !(valor instanceof Date) &&
    !(valor instanceof RegExp) &&
    !ArrayBuffer.isView(valor) &&
    !(valor instanceof ArrayBuffer)
  );
}

/**
 * Devuelve una copia de `valor` sin los campos que el rol no puede ver,
 * en cualquier nivel (objetos, listas y respuestas paginadas).
 */
export function filtrarLecturaProfunda<T>(rol: Role, modulo: Modulo, valor: T): T {
  if (Array.isArray(valor)) {
    return valor.map((item: unknown) => filtrarLecturaProfunda(rol, modulo, item)) as T;
  }
  if (!esRecorrible(valor)) return valor;

  const resultado: Record<string, unknown> = {};
  for (const [campo, contenido] of Object.entries(valor)) {
    if (campoBloqueado(rol, modulo, campo, 'ver')) continue;
    resultado[campo] = filtrarLecturaProfunda(rol, modulo, contenido);
  }
  return resultado as T;
}

/**
 * Lista las rutas de los campos que el rol envió pero no puede editar.
 * Ej.: ['costo_soles', 'personas[1].costo_dolares']. Lista vacía = todo permitido.
 */
export function camposNoEditables(rol: Role, modulo: Modulo, body: unknown, ruta = ''): string[] {
  if (Array.isArray(body)) {
    return body.flatMap((item: unknown, i) => camposNoEditables(rol, modulo, item, `${ruta}[${i}]`));
  }
  if (!esRecorrible(body)) return [];

  return Object.entries(body).flatMap(([campo, contenido]) => {
    const rutaCampo = ruta ? `${ruta}.${campo}` : campo;
    if (campoBloqueado(rol, modulo, campo, 'editar')) return [rutaCampo];
    return camposNoEditables(rol, modulo, contenido, rutaCampo);
  });
}
