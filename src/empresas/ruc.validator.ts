import { registerDecorator, type ValidationOptions } from 'class-validator';

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/**
 * Valida un RUC peruano: 11 dígitos, prefijo válido (10, 15, 16, 17 o 20)
 * y dígito verificador según el algoritmo de SUNAT (módulo 11).
 */
export function esRucValido(ruc: string): boolean {
  if (!/^(10|15|16|17|20)\d{9}$/.test(ruc)) return false;

  const suma = PESOS.reduce((acc, peso, i) => acc + peso * Number(ruc[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 10 ? 0 : resto === 11 ? 1 : resto;
  return verificador === Number(ruc[10]);
}

export function IsRuc(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isRuc',
      target: target.constructor,
      propertyName,
      options: { message: 'El RUC no es válido', ...options },
      validator: { validate: (value: unknown) => typeof value === 'string' && esRucValido(value) },
    });
}
