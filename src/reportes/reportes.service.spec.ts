import ExcelJS from 'exceljs';
import { type EquipoFacturado, generarExcelEquipos } from './reportes.service.js';
import { nombreArchivo, textoPeriodo } from './textos.js';

const fila = (extra: Partial<EquipoFacturado> = {}): EquipoFacturado => ({
  fecha: '2026-11-27',
  facturaId: 1,
  numeroFactura: 'F001-1',
  moneda: 'PEN',
  tipoCambio: null,
  otId: 'ot',
  otCodigo: 'OM-11-2026-000003',
  codigoEquipo: 'OM-11-2026-000003-1',
  placa: 'ABC-123',
  tipoServicio: 'IZAJE',
  certificadora: 'OVERHAUL',
  empresa: 'Minera SAC',
  ruc: '20100000001',
  monto: 1000,
  igv: 180,
  total: 1180,
  totalSoles: 1180,
  pagado: true,
  ...extra,
});

async function leer(buffer: Buffer) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  return libro.getWorksheet('Equipos facturados')!;
}

describe('RF-37: Excel de equipos facturados', () => {
  it('arma encabezado, filas con formato y total en soles', async () => {
    const buffer = await generarExcelEquipos(
      [fila(), fila({ moneda: 'USD', tipoCambio: 3.75, monto: 200, igv: 36, total: 236, totalSoles: 885, pagado: false })],
      { desde: '2026-11-01', hasta: '2026-11-30' },
      new Date('2026-11-27T20:00:00Z'),
    );
    const hoja = await leer(buffer);

    expect(hoja.getCell('A1').value).toBe('Equipos facturados');
    expect(hoja.getCell('A2').text).toContain('01/11/2026 – 30/11/2026');
    expect(hoja.getRow(4).getCell(1).value).toBe('Fecha factura');
    expect(hoja.getRow(4).getCell(15).value).toBe('Total en soles');

    const primera = hoja.getRow(5);
    expect(primera.getCell(1).value).toEqual(new Date(Date.UTC(2026, 10, 27)));
    expect(primera.getCell(1).numFmt).toBe('dd/mm/yyyy');
    expect(primera.getCell(6).value).toBe('Izaje');
    expect(primera.getCell(12).value).toBe(1000);
    expect(primera.getCell(12).numFmt).toBe('#,##0.00');
    expect(primera.getCell(16).value).toBe('Sí');

    const segunda = hoja.getRow(6);
    expect(segunda.getCell(10).value).toBe('USD');
    expect(segunda.getCell(11).value).toBe(3.75);
    expect(segunda.getCell(16).value).toBe('No');

    const total = hoja.getRow(7);
    expect(total.getCell(8).value).toBe('Total: 2 equipos');
    expect(total.getCell(15).value).toBe(2065);
  });

  it('sin filas genera el archivo con total en cero', async () => {
    const hoja = await leer(await generarExcelEquipos([], {}, new Date()));
    expect(hoja.getCell('A2').text).toContain('todas las fechas');
    expect(hoja.getRow(5).getCell(8).value).toBe('Total: 0 equipos');
    expect(hoja.getRow(5).getCell(15).value).toBe(0);
  });

  it('avisa cuando el reporte se recortó', async () => {
    const hoja = await leer(await generarExcelEquipos([fila()], {}, new Date(), true));
    expect(hoja.getCell('A2').text).toContain('Se muestran las primeras');
  });

  it('textos del periodo y nombre del archivo', () => {
    expect(textoPeriodo('2026-11-01', '2026-11-01')).toBe('01/11/2026');
    expect(textoPeriodo(undefined, '2026-11-30')).toBe('hasta 30/11/2026');
    expect(nombreArchivo('equipos-facturados', '2026-11-01', '2026-11-30')).toBe(
      'equipos-facturados_2026-11-01_2026-11-30.xlsx',
    );
    expect(nombreArchivo('equipos-facturados')).toBe('equipos-facturados_todo.xlsx');
    expect(nombreArchivo('equipos-facturados', '2026-11-01')).toBe('equipos-facturados_2026-11-01_hoy.xlsx');
  });
});
