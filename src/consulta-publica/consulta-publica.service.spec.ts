import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import type { StorageService } from '../storage/storage.service.js';
import { ConsultaPublicaService, normalizarPlaca } from './consulta-publica.service.js';

describe('normalizarPlaca', () => {
  it('ignora guiones, espacios y mayúsculas', () => {
    expect(normalizarPlaca('abc-123')).toBe('ABC123');
    expect(normalizarPlaca(' Abc 123 ')).toBe('ABC123');
    expect(normalizarPlaca('ABC123')).toBe('ABC123');
  });
});

describe('ConsultaPublicaService.certificadosEquipos', () => {
  const service = new ConsultaPublicaService({} as DataSource, {} as StorageService);

  it('exige RUC o placa', async () => {
    await expect(service.certificadosEquipos({})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.certificadosEquipos({ placa: ' - ' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('BuscarCertificadoPersonaDto', () => {
  it('limpia espacios, pasa el código a mayúsculas y exige DNI de 8 dígitos', async () => {
    const { plainToInstance } = await import('class-transformer');
    const { validate } = await import('class-validator');
    const { BuscarCertificadoPersonaDto } = await import('./dto/buscar-certificado-persona.dto.js');

    const ok = plainToInstance(BuscarCertificadoPersonaDto, { dni: ' 40503033 ', codigo: 'om-11-2026-000002-1 ' });
    expect(ok).toMatchObject({ dni: '40503033', codigo: 'OM-11-2026-000002-1' });
    expect(await validate(ok)).toHaveLength(0);

    const mal = plainToInstance(BuscarCertificadoPersonaDto, { dni: '4050', codigo: 'x;drop' });
    const errores = await validate(mal);
    expect(errores.map((e) => e.property).sort()).toEqual(['codigo', 'dni']);
  });
});
