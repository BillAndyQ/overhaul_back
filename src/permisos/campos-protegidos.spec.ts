import { Body, Controller, Get, INestApplication, Patch, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Role } from '../auth/enums/role.enum.js';
import { CamposProtegidos } from './campos-protegidos.decorator.js';

// Controlador de ejemplo: así se usará en los módulos reales (OT Personas, etc.)
@CamposProtegidos('ot_persona')
@Controller('ot-personas')
class OtPersonasDemoController {
  @Get()
  listar() {
    return [{ dni: '12345678', nombres: 'Ana', costo_soles: 100, costo_dolares: 27 }];
  }

  @Post()
  crear(@Body() body: Record<string, unknown>) {
    return { id: 1, ...body };
  }

  @Patch()
  editar(@Body() body: Record<string, unknown>) {
    return { id: 1, costo_soles: 100, ...body };
  }
}

describe('@CamposProtegidos (HTTP)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [OtPersonasDemoController] }).compile();
    app = moduleRef.createNestApplication();
    // Simula al usuario autenticado (en la app real lo pone JwtAuthGuard)
    app.use((req: { headers: Record<string, string>; user?: unknown }, _res: unknown, next: () => void) => {
      const role = req.headers['x-test-role'];
      if (role) req.user = { sub: 'u1', username: 'test', role };
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('el inspector no recibe los costos', async () => {
    const res = await http().get('/ot-personas').set('x-test-role', Role.INSPECTOR).expect(200);
    expect(res.body).toEqual([{ dni: '12345678', nombres: 'Ana' }]);
  });

  it('el contador sí recibe los costos', async () => {
    const res = await http().get('/ot-personas').set('x-test-role', Role.CONTADOR).expect(200);
    expect(res.body[0].costo_soles).toBe(100);
  });

  it('rechaza con 403 si el inspector envía un costo', async () => {
    const res = await http()
      .post('/ot-personas')
      .set('x-test-role', Role.INSPECTOR)
      .send({ dni: '1', costo_soles: 999 })
      .expect(403);
    expect(res.body.campos).toEqual(['costo_soles']);
  });

  it('acepta la escritura sin campos restringidos y filtra la respuesta', async () => {
    const res = await http().patch('/ot-personas').set('x-test-role', Role.GERENTE).send({ nombres: 'Ana' }).expect(200);
    expect(res.body).toEqual({ id: 1, costo_soles: 100, nombres: 'Ana' });

    const inspector = await http()
      .patch('/ot-personas')
      .set('x-test-role', Role.INSPECTOR)
      .send({ nombres: 'Ana' })
      .expect(200);
    expect(inspector.body).toEqual({ id: 1, nombres: 'Ana' });
  });

  it('sin usuario no devuelve nada', async () => {
    await http().get('/ot-personas').expect(403);
  });
});
