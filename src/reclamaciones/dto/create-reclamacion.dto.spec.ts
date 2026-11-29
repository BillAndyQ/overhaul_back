import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { hoyLima } from '../numero-hoja.js';
import { CreateReclamacionDto } from './create-reclamacion.dto.js';

const valida = {
  nombres: ' Juan ',
  apellidos: 'Pérez',
  tipoDocumento: 'DNI',
  numeroDocumento: '12345678',
  celular: '987654321',
  correo: 'juan@example.com',
  departamento: 'Lima',
  provincia: 'Lima',
  distrito: 'Miraflores',
  direccion: 'Av. Siempre Viva 123',
  referencia: 'Frente al parque',
  menorEdad: false,
  apoderadoNombre: '',
  apoderadoDocumento: '',
  tipoConsumo: 'Servicio',
  numeroPedido: 'B001-123',
  fechaIncidente: '2026-11-01',
  monto: 150.5,
  descripcionBien: 'Inspección de equipo',
  tipoReclamo: 'Reclamo',
  detalle: 'El servicio no se realizó',
  pedido: 'Devolución del monto',
  conformidad: true,
  aceptaPrivacidad: true,
  versionPoliticaPrivacidad: '2026-11-28',
  captchaToken: 'token',
};

/** Propiedades con error, igual que el ValidationPipe global (whitelist + forbidNonWhitelisted). */
function errores(datos: Record<string, unknown>) {
  const dto = plainToInstance(CreateReclamacionDto, datos);
  return validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).map(
    (e) => e.property,
  );
}

describe('CreateReclamacionDto (RF-REC-010)', () => {
  it('acepta una hoja completa y recorta los textos', () => {
    expect(errores(valida)).toEqual([]);
    expect(plainToInstance(CreateReclamacionDto, valida).nombres).toBe('Juan');
  });

  it('exige los datos del apoderado solo si es menor de edad (RF-REC-005)', () => {
    expect(errores({ ...valida, menorEdad: true }).sort()).toEqual([
      'apoderadoDocumento',
      'apoderadoNombre',
    ]);
    expect(
      errores({
        ...valida,
        menorEdad: true,
        apoderadoNombre: 'Ana Pérez',
        apoderadoDocumento: '87654321',
      }),
    ).toEqual([]);
  });

  it('rechaza opciones fuera de los catálogos del formulario', () => {
    expect(
      errores({
        ...valida,
        tipoDocumento: 'Otro',
        departamento: 'Lima Metropolitana',
        tipoReclamo: 'Sugerencia',
      }).sort(),
    ).toEqual(['departamento', 'tipoDocumento', 'tipoReclamo']);
  });

  it('valida celular, documento, correo y monto como el formulario', () => {
    expect(
      errores({
        ...valida,
        celular: '887654321',
        numeroDocumento: '12 34',
        correo: 'no-es-correo',
        monto: 10.123,
      }).sort(),
    ).toEqual(['celular', 'correo', 'monto', 'numeroDocumento']);
    expect(errores({ ...valida, monto: -1 })).toEqual(['monto']);
    expect(errores({ ...valida, monto: '150.00' })).toEqual(['monto']);
  });

  it('rechaza fechas inexistentes o futuras (hora de Lima)', () => {
    expect(errores({ ...valida, fechaIncidente: '2026-02-30' })).toEqual([
      'fechaIncidente',
    ]);
    expect(errores({ ...valida, fechaIncidente: '01/11/2026' })).toEqual([
      'fechaIncidente',
    ]);
    expect(errores({ ...valida, fechaIncidente: hoyLima() })).toEqual([]);
    const manana = new Date(Date.now() + 2 * 86_400_000);
    expect(errores({ ...valida, fechaIncidente: hoyLima(manana) })).toEqual([
      'fechaIncidente',
    ]);
  });

  it('exige la conformidad (RF-REC-011), el captcha y textos no vacíos', () => {
    expect(
      errores({
        ...valida,
        conformidad: false,
        captchaToken: '',
        detalle: '   ',
      }).sort(),
    ).toEqual(['captchaToken', 'conformidad', 'detalle']);
  });

  it('exige aceptar la política de privacidad y su versión (CL-02)', () => {
    expect(
      errores({
        ...valida,
        aceptaPrivacidad: false,
        versionPoliticaPrivacidad: undefined,
      }).sort(),
    ).toEqual(['aceptaPrivacidad', 'versionPoliticaPrivacidad']);
  });

  it('la autorización de encuesta es opcional y booleana (CL-03)', () => {
    expect(errores({ ...valida, autorizaEncuesta: true })).toEqual([]);
    expect(errores({ ...valida, autorizaEncuesta: false })).toEqual([]);
    expect(errores({ ...valida, autorizaEncuesta: 'si' })).toEqual([
      'autorizaEncuesta',
    ]);
  });

  it('el número de pedido y el monto son opcionales (CL-06)', () => {
    const { numeroPedido: _p, monto: _m, ...sinPedido } = valida;
    expect(errores(sinPedido)).toEqual([]);
    expect(errores({ ...valida, numeroPedido: '', monto: null })).toEqual([]);
    // Si vienen, se validan
    expect(
      errores({ ...valida, numeroPedido: 'x'.repeat(51), monto: -1 }).sort(),
    ).toEqual(['monto', 'numeroPedido']);
  });

  it('el proveedor es opcional y solo OVERHAUL o PREXA (Libro por empresa)', () => {
    expect(errores(valida)).toEqual([]);
    expect(errores({ ...valida, proveedor: 'PREXA' })).toEqual([]);
    expect(errores({ ...valida, proveedor: 'OVERHAUL' })).toEqual([]);
    expect(errores({ ...valida, proveedor: 'OTRA' })).toEqual(['proveedor']);
  });

  it('rechaza campos que no son del formulario', () => {
    expect(errores({ ...valida, estado: 'Respondido' })).toEqual(['estado']);
  });
});
