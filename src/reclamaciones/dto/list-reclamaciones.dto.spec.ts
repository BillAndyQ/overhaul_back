import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListReclamacionesDto } from './list-reclamaciones.dto.js';
import { ResponderReclamacionDto } from './responder-reclamacion.dto.js';

const opciones = { whitelist: true, forbidNonWhitelisted: true };

function listado(query: Record<string, unknown>) {
  const dto = plainToInstance(ListReclamacionesDto, query);
  return { dto, errores: validateSync(dto, opciones).map((e) => e.property) };
}

describe('ListReclamacionesDto (RF-REC-021 a 030)', () => {
  it('por defecto ordena por fecha de emisión descendente, página 1 de 20', () => {
    const { dto, errores } = listado({});
    expect(errores).toEqual([]);
    expect(dto).toMatchObject({
      orden: 'fechaEmision',
      sentido: 'desc',
      page: 1,
      limit: 20,
    });
  });

  it('acepta filtros válidos desde la query (texto) y trata "" como sin filtro', () => {
    const { dto, errores } = listado({
      search: '  Juan ',
      tipo: 'Queja',
      estado: '',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      orden: 'numeroHoja',
      sentido: 'ASC',
      page: '2',
      limit: '10',
    });
    expect(errores).toEqual([]);
    expect(dto).toMatchObject({
      search: 'Juan',
      tipo: 'Queja',
      estado: undefined,
      sentido: 'asc',
      page: 2,
      limit: 10,
    });
  });

  it('filtra por empresa; "" es sin filtro y otra empresa es error', () => {
    expect(listado({ proveedor: 'PREXA' })).toMatchObject({
      dto: { proveedor: 'PREXA' },
      errores: [],
    });
    expect(listado({ proveedor: '' }).dto.proveedor).toBeUndefined();
    expect(listado({ proveedor: 'OTRA' }).errores).toEqual(['proveedor']);
  });

  it('rechaza valores fuera de catálogo y campos desconocidos', () => {
    expect(
      listado({
        tipo: 'Sugerencia',
        estado: 'Cerrado',
        orden: 'monto',
        sentido: 'arriba',
        desde: '2026-13-01',
        x: 1,
      }).errores.sort(),
    ).toEqual(['desde', 'estado', 'orden', 'sentido', 'tipo', 'x']);
    expect(listado({ limit: '500' }).errores).toEqual(['limit']);
  });
});

describe('ResponderReclamacionDto (RF-REC-016)', () => {
  const errores = (body: Record<string, unknown>) =>
    validateSync(plainToInstance(ResponderReclamacionDto, body), opciones).map(
      (e) => e.property,
    );

  it('exige observaciones no vacías y la versión', () => {
    expect(
      errores({ observacionesProveedor: 'Se devolvió el monto', version: 1 }),
    ).toEqual([]);
    expect(errores({ observacionesProveedor: '   ', version: 1 })).toEqual([
      'observacionesProveedor',
    ]);
    expect(errores({ observacionesProveedor: 'ok' })).toEqual(['version']);
  });

  it('no permite cambiar el estado ni el autor desde el cuerpo', () => {
    expect(
      errores({
        observacionesProveedor: 'ok',
        version: 1,
        estado: 'Pendiente',
        respondidoPorId: 'x',
      }).sort(),
    ).toEqual(['estado', 'respondidoPorId']);
  });
});
