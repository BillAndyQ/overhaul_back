import { BadRequestException } from '@nestjs/common';

/** Para comparar nombres: sin espacios de más y sin distinguir mayúsculas. */
export const normalizarNombre = (texto: string) => texto.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

/**
 * Campos que se escriben o se eligen de una lista (inspector en OT Equipos, instructor en
 * OT Personas). La OT guarda siempre el nombre y, si corresponde a una opción de la lista
 * (usuario inspector activo o instructor activo del catálogo), también su id.
 *
 * - Con `id` de una opción vigente: se vincula y el nombre es el de la opción.
 * - Si no, se busca una opción con el mismo nombre escrito (sin distinguir mayúsculas).
 * - Si no hay ninguna, queda el texto tal como se escribió, sin vínculo (un id que ya no está en
 *   la lista, p. ej. un inspector desactivado, también cae aquí y conserva su nombre).
 */
export function resolverNombre<Id>(
  opciones: Array<{ id: Id; nombre: string }>,
  elegido: { id?: Id | null; nombre?: string | null },
  campo: string,
): { id: Id | null; nombre: string } {
  if (elegido.id !== undefined && elegido.id !== null) {
    const opcion = opciones.find((o) => o.id === elegido.id);
    if (opcion) return { id: opcion.id, nombre: opcion.nombre };
  }
  const texto = elegido.nombre?.trim().replace(/\s+/g, ' ');
  if (!texto) throw new BadRequestException(`Ingrese o seleccione el ${campo}`);
  const coincidencia = opciones.find((o) => normalizarNombre(o.nombre) === normalizarNombre(texto));
  return coincidencia ? { id: coincidencia.id, nombre: coincidencia.nombre } : { id: null, nombre: texto };
}
