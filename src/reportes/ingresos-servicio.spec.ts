import ExcelJS from 'exceljs';
import { Corte } from './ingresos.js';
import { armarMatrizServicios, CAPACITACION, generarExcelIngresosServicio, nombreServicio } from './ingresos-servicio.js';

/** Grupo servicio × periodo como lo devuelve la consulta (céntimos de sol, como texto). */
const g = (servicio: string, periodo: string, ingreso: number, items = 1, pagado = false) => ({
  servicio,
  periodo,
  items,
  facturas: 1,
  ingreso: String(ingreso * 100),
  total: String(Math.round(ingreso * 118)),
  cobrado: String(pagado ? Math.round(ingreso * 118) : 0),
});

describe('RF-41: ingresos por tipo de servicio', () => {
  it('una fila por servicio (personas en "Capacitación"), de mayor a menor ingreso', () => {
    const r = armarMatrizServicios(
      [g('IZAJE', '2026-11', 1000, 1, true), g('NDT', '2026-11', 750, 2), g(CAPACITACION, '2026-10', 100), g('IZAJE', '2026-10', 50)],
      ['2026-10', '2026-11'],
      Corte.MES,
      {},
    );

    expect(r.filas.map((f) => f.nombre)).toEqual(['Izaje', 'NDT', 'Capacitación (OT Personas)']);
    expect(r.filas[0]).toMatchObject({ porPeriodo: { '2026-10': 50, '2026-11': 1000 }, ingreso: 1050, items: 2, cobrado: 1180 });
    expect(r.filas[1]).toMatchObject({ ingreso: 750, items: 2, porCobrar: 885 });
    expect(r.totales).toMatchObject({ porPeriodo: { '2026-10': 150, '2026-11': 1750 }, ingreso: 1900, items: 5 });
    expect(r.detalle.map((d) => `${d.nombre} ${d.periodo}`)).toEqual([
      'Izaje 2026-10',
      'Izaje 2026-11',
      'NDT 2026-11',
      'Capacitación (OT Personas) 2026-10',
    ]);
  });

  it('nombres de los servicios', () => {
    expect(nombreServicio('MANTENIMIENTO_INDUSTRIAL')).toBe('Mantenimiento industrial');
    expect(nombreServicio(CAPACITACION)).toBe('Capacitación (OT Personas)');
  });

  it('Excel: matriz por año y hoja de detalle', async () => {
    const r = armarMatrizServicios([g('IZAJE', '2026', 1000, 3)], ['2025', '2026'], Corte.ANIO, {});
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await generarExcelIngresosServicio(r, {}, new Date())) as unknown as ArrayBuffer);

    const matriz = libro.getWorksheet('Ingresos por servicio')!;
    expect(matriz.getCell('A1').value).toBe('Ingresos por tipo de servicio');
    expect((matriz.getRow(4).values as unknown[]).slice(1, 4)).toEqual(['Tipo de servicio', '2025', '2026']);
    expect(matriz.getRow(5).getCell(1).value).toBe('Izaje');
    expect(matriz.getRow(5).getCell(3).value).toBe(1000);
    expect(matriz.getRow(6).getCell(1).value).toBe('Total');
    expect(matriz.getCell('A2').text).toContain('por ítem facturado');

    const detalle = libro.getWorksheet('Detalle')!;
    expect(detalle.getRow(4).getCell(2).value).toBe('Año');
    expect(detalle.getRow(5).getCell(2).value).toBe('2026');
  });
});
