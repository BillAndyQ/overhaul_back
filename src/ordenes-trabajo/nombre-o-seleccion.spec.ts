import { BadRequestException } from '@nestjs/common';
import { normalizarNombre, resolverNombre } from './nombre-o-seleccion.js';

const inspectores = [
  { id: 'u1', nombre: 'jperez' },
  { id: 'u2', nombre: 'María López' },
];

describe('resolverNombre (inspector / instructor: escribir o seleccionar)', () => {
  it('con un id de la lista, se vincula y usa el nombre de la opción', () => {
    expect(resolverNombre(inspectores, { id: 'u2', nombre: 'otro texto' }, 'inspector')).toEqual({
      id: 'u2',
      nombre: 'María López',
    });
  });

  it('un nombre escrito que coincide con una opción se vincula (sin distinguir mayúsculas ni espacios)', () => {
    expect(resolverNombre(inspectores, { nombre: '  maría   LÓPEZ ' }, 'inspector')).toEqual({
      id: 'u2',
      nombre: 'María López',
    });
  });

  it('un nombre que no está en la lista queda como texto, sin vínculo', () => {
    expect(resolverNombre(inspectores, { nombre: '  Juan   Ríos ' }, 'inspector')).toEqual({
      id: null,
      nombre: 'Juan Ríos',
    });
  });

  it('un id que ya no está en la lista (p. ej. desactivado) conserva el nombre como texto', () => {
    expect(resolverNombre(inspectores, { id: 'u9', nombre: 'Inspector Antiguo' }, 'inspector')).toEqual({
      id: null,
      nombre: 'Inspector Antiguo',
    });
  });

  it('sin id ni nombre pide completar el campo', () => {
    expect(() => resolverNombre(inspectores, { nombre: '   ' }, 'instructor')).toThrow(BadRequestException);
    expect(() => resolverNombre(inspectores, {}, 'instructor')).toThrow('Ingrese o seleccione el instructor');
  });

  it('normalizarNombre', () => {
    expect(normalizarNombre('  Ana   PÉREZ ')).toBe('ana pérez');
  });
});
