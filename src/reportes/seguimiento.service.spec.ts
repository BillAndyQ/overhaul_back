import ExcelJS from 'exceljs';
import {
  aFila,
  diasEntreFechas,
  type FilaRaw,
  generarExcelSeguimiento,
  terminosBusqueda,
} from './seguimiento.service.js';

/** Fila de la consulta: un equipo facturado (montos en céntimos, como texto). */
const raw = (extra: Partial<FilaRaw> = {}): FilaRaw => ({
  equipoId: 'e1',
  codigoEquipo: 'OM-08-2024-000001-1',
  otId: 'ot',
  otCodigo: 'OM-08-2024-000001',
  empresa: 'MULTITRANSPORTES CAJAMARCA S.A.',
  ruc: '20453693822',
  fechaServicio: '2024-08-07',
  tipoUnidad: 'TRACTO',
  placa: 'AUK-893',
  tipoServicio: 'NDT',
  facturaId: 1,
  numeroFactura: 'E001-2533',
  fechaFactura: '2024-08-08',
  moneda: 'USD',
  tipoCambio: '3.7400',
  pagado: true,
  aplicaDetraccion: true,
  detraccionPagada: false,
  // US$ 203.39 sin IGV → US$ 240 con IGV × 3.74 = S/ 897.60
  montoC: '20339',
  igvC: '3661',
  totalSolesC: '89760',
  sinIgvSolesC: '76068',
  detraccionC: '10771',
  ...extra,
});

/** Un equipo atendido que todavía no está en ninguna factura. */
const sinFacturar = raw({
  equipoId: 'e2',
  codigoEquipo: 'OM-11-2025-000040-1',
  fechaServicio: '2026-02-28',
  facturaId: null,
  numeroFactura: null,
  fechaFactura: null,
  moneda: null,
  tipoCambio: null,
  pagado: null,
  aplicaDetraccion: null,
  detraccionPagada: null,
  montoC: null,
  igvC: null,
  totalSolesC: null,
  sinIgvSolesC: null,
  detraccionC: null,
});

describe('Seguimiento facturación (hoja del Gerente)', () => {
  it('días transcurridos (como la columna DIAS TRANSC de la hoja)', () => {
    expect(diasEntreFechas('2024-08-08', '2026-03-10')).toBe(579);
    expect(diasEntreFechas('2025-11-26', '2026-03-10')).toBe(104);
  });

  it('equipo facturado: soles, IGV, US$, detracción, días desde la factura', () => {
    const f = aFila(raw(), '2026-03-10');
    expect(f).toMatchObject({
      facturado: true,
      dias: 579,
      diasDesde: 'factura',
      sinIgv: 760.68,
      igv: 136.92,
      total: 897.6,
      totalDolares: 240,
      tipoCambio: 3.74,
      detraccion: 107.71,
      pagado: true,
      estadoDetraccion: 'pendiente',
    });
  });

  it('equipo sin facturar: "¿Se facturó?" No, días desde el servicio y sin montos', () => {
    const f = aFila(sinFacturar, '2026-03-10');
    expect(f).toMatchObject({
      facturado: false,
      numeroFactura: null,
      dias: 10,
      diasDesde: 'servicio',
      sinIgv: null,
      total: null,
      detraccion: null,
      pagado: null,
      estadoDetraccion: null,
    });
  });

  it('en soles no hay monto en dólares; sin detracción: "no aplica"', () => {
    const f = aFila(raw({ moneda: 'PEN', tipoCambio: null, aplicaDetraccion: false, detraccionC: null }), '2026-03-10');
    expect(f.totalDolares).toBeNull();
    expect(f.detraccion).toBeNull();
    expect(f.estadoDetraccion).toBe('no_aplica');
    expect(aFila(raw({ detraccionPagada: true }), '2026-03-10').estadoDetraccion).toBe('pagada');
  });

  it('Excel: columnas en el orden de la hoja, equipos sin facturar y totales', async () => {
    const filas = [aFila(raw(), '2026-03-10'), aFila(sinFacturar, '2026-03-10')];
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await generarExcelSeguimiento(filas, {}, new Date())) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Seguimiento facturación')!;
    expect((hoja.getRow(4).values as unknown[]).slice(1, 17)).toEqual([
      'Empresa', 'F. servicio', 'Tipo unidad', 'Placa', 'F. facturación', 'Área', 'N° factura', 'Días transc.',
      'S/ sin IGV', 'S/ + IGV', 'IGV a pagar', 'Detracción', '¿Se facturó?', '¿Ya pagó?', 'Pago detracción', 'En dólares',
    ]);
    const facturado = hoja.getRow(5);
    expect(facturado.getCell(8).value).toBe(579);
    expect(facturado.getCell(13).value).toBe('Sí');
    expect(facturado.getCell(15).value).toBe('Falta pagar');
    expect(facturado.getCell(16).value).toBe(240);
    const pendiente = hoja.getRow(6);
    expect(pendiente.getCell(7).value).toBeNull();
    expect(pendiente.getCell(8).value).toBe(10);
    expect(pendiente.getCell(13).value).toBe('No');
    const total = hoja.getRow(7);
    expect(total.getCell(1).value).toBe('Total: 2 equipos (1 sin facturar)');
    expect(total.getCell(10).value).toBe(897.6);
  });

  it('búsqueda: sin espacios, placa sin guiones y comodines escapados', () => {
    expect(terminosBusqueda(undefined)).toBeNull();
    expect(terminosBusqueda('   ')).toBeNull();
    expect(terminosBusqueda(' abc-123 ')).toEqual({ texto: '%abc-123%', compacto: '%ABC-123%', sinGuion: '%ABC123%' });
    expect(terminosBusqueda('f001 45')?.compacto).toBe('%F00145%');
    expect(terminosBusqueda('50%_x')?.texto).toBe('%50\\%\\_x%');
  });
});
