import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Empresa } from './empresa.entity.js';

/**
 * Verifica la empresa elegida en una OT. Debe existir y estar activa, salvo que sea la
 * misma que la OT ya tenía (una OT antigua conserva su empresa aunque se haya desactivado).
 */
export async function validarEmpresaDeOt(manager: EntityManager, empresaId: number, empresaActualId?: number) {
  const empresa = await manager.findOneBy(Empresa, { id: empresaId });
  if (!empresa) throw new BadRequestException('La empresa seleccionada no existe');
  if (!empresa.activa && empresa.id !== empresaActualId) {
    throw new BadRequestException(`La empresa ${empresa.razonSocial} está desactivada`);
  }
}
