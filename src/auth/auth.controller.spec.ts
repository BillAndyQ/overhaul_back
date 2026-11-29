import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ReclamacionesThrottlerGuard } from '../reclamaciones/reclamaciones-throttler.guard.js';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login: vi.fn(), cambiarPassword: vi.fn() } }],
    })
      // El límite por IP del login necesita el ThrottlerModule de la app; aquí no se prueba
      .overrideGuard(ReclamacionesThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
