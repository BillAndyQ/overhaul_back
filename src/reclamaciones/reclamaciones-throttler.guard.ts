import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { ipCliente } from './cliente-ip.js';

/** Límite de peticiones por IP del visitante (no por la IP del servidor que reenvía). */
@Injectable()
export class ReclamacionesThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(ipCliente(req as unknown as Request));
  }
}
