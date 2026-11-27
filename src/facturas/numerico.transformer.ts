import type { ValueTransformer } from 'typeorm';

/** PostgreSQL devuelve `numeric` como texto: se convierte a número al leer. */
export const numerico: ValueTransformer = {
  to: (valor: number | null | undefined) => valor,
  from: (valor: string | null) => (valor === null ? null : Number(valor)),
};
