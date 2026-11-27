import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { columnasDelRango, Corte, periodosEntre, tituloPeriodo } from './ingresos.js';
import { TipoOt } from '../ordenes-trabajo/ot.enums.js';
import { armarMatriz, armarMeses, generarExcelIngresosEmpresa, generarExcelIngresosMes } from './ingresos.service.js';

/** Grupo empresa × periodo como lo devuelve la consulta (montos en céntimos, como texto). */
const g = (empresaId: number, razonSocial: string, periodo: string, ingreso: number, pagado = 0) => ({
  empresaId,
  razonSocial,
  ruc: `2010000000${empresaId}`,
  periodo,
  facturas: 1,
  ingreso: String(ingreso * 100),
  total: String(Math.round(ingreso * 118)),
  cobrado: String(pagado ? Math.round(ingreso * 118) : 0),
});

describe('RF-39: ingresos por empresa', () => {
  it('arma la matriz empresa × mes, con totales y de mayor a menor ingreso', () => {
    const r = armarMatriz(
      [g(1, 'Alfa', '2026-10', 100), g(2, 'Beta', '2026-10', 50), g(2, 'Beta', '2026-11', 300, 1)],
      ['2026-10', '2026-11'],
      Corte.MES,
      { desde: '2026-10-01', hasta: '2026-11-30' },
    );

    expect(r.filas.map((f) => f.razonSocial)).toEqual(['Beta', 'Alfa']);
    expect(r.filas[0]).toMatchObject({
      porPeriodo: { '2026-10': 50, '2026-11': 300 },
      ingreso: 350,
      igv: 63,
      total: 413,
      cobrado: 354,
      porCobrar: 59,
      facturas: 2,
    });
    expect(r.filas[1].porPeriodo).toEqual({ '2026-10': 100, '2026-11': 0 });
    expect(r.totales).toMatchObject({ porPeriodo: { '2026-10': 150, '2026-11': 300 }, ingreso: 450, facturas: 3 });
    // El detalle solo tiene las combinaciones con facturas
    expect(r.detalle.map((d) => `${d.razonSocial} ${d.periodo}`)).toEqual(['Beta 2026-10', 'Beta 2026-11', 'Alfa 2026-10']);
  });

  it('columnas: del periodo elegido o de la primera a la última factura; por mes o por año', () => {
    const sinFacturas = { primero: null, ultimo: null };
    expect(columnasDelRango(Corte.MES, { desde: '2026-09-15', hasta: '2026-11-02' }, sinFacturas, '2026-11-27')).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
    ]);
    expect(columnasDelRango(Corte.MES, {}, { primero: '2026-10', ultimo: '2026-11' }, '2026-11-27')).toEqual([
      '2026-10',
      '2026-11',
    ]);
    expect(columnasDelRango(Corte.MES, {}, sinFacturas, '2026-11-27')).toEqual(['2026-11']);
    expect(columnasDelRango(Corte.ANIO, { desde: '2024-03-01', hasta: '2026-11-27' }, sinFacturas, '2026-11-27')).toEqual([
      '2024',
      '2025',
      '2026',
    ]);
  });

  it('rechaza más de 60 columnas y sugiere el corte por año', () => {
    expect(() =>
      columnasDelRango(Corte.MES, { desde: '2020-01-01', hasta: '2026-11-27' }, { primero: null, ultimo: null }, '2026-11-27'),
    ).toThrow(BadRequestException);
    expect(periodosEntre('2025', '2026', Corte.ANIO)).toEqual(['2025', '2026']);
    expect(tituloPeriodo('2026-11')).toBe('nov 2026');
    expect(tituloPeriodo('2026')).toBe('2026');
  });

  it('Excel: hoja de matriz con una columna por mes y hoja de detalle', async () => {
    const r = armarMatriz([g(1, 'Alfa', '2026-10', 100), g(1, 'Alfa', '2026-11', 200, 1)], ['2026-10', '2026-11'], Corte.MES, {});
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await generarExcelIngresosEmpresa(r, {}, new Date())) as unknown as ArrayBuffer);

    const matriz = libro.getWorksheet('Ingresos por empresa')!;
    expect((matriz.getRow(4).values as unknown[]).slice(1, 5)).toEqual(['Empresa', 'RUC', 'oct 2026', 'nov 2026']);
    expect(matriz.getRow(5).getCell(3).value).toBe(100);
    expect(matriz.getRow(5).getCell(5).value).toBe(300); // Ingreso sin IGV
    expect(matriz.getRow(6).getCell(1).value).toBe('Total: 1 empresa');
    expect(matriz.getCell('A2').text).toContain('Ingreso sin IGV por mes, en soles');

    const detalle = libro.getWorksheet('Detalle')!;
    expect(detalle.getRow(4).getCell(3).value).toBe('Mes');
    expect(detalle.getRow(5).getCell(3).value).toBe('2026-10');
    expect(detalle.getRow(6).getCell(3).value).toBe('2026-11');
  });
});

describe('RF-40: ingresos por mes', () => {
  const m = (mes: string, tipo: TipoOt, ingreso: number, pagado = false) => ({
    mes,
    tipo,
    facturas: 1,
    ingreso: String(ingreso * 100),
    total: String(Math.round(ingreso * 118)),
    cobrado: String(pagado ? Math.round(ingreso * 118) : 0),
  });

  it('una fila por mes, meses sin facturas en 0 e ingreso separado por tipo de OT', () => {
    const r = armarMeses(
      [m('2026-10', TipoOt.PERSONAS, 100), m('2026-11', TipoOt.EQUIPOS, 1750, true), m('2026-11', TipoOt.PERSONAS, 50)],
      ['2026-09', '2026-10', '2026-11'],
      {},
    );
    expect(r.filas.map((f) => [f.mes, f.ingresoEquipos, f.ingresoPersonas, f.ingreso])).toEqual([
      ['2026-09', 0, 0, 0],
      ['2026-10', 0, 100, 100],
      ['2026-11', 1750, 50, 1800],
    ]);
    expect(r.filas[2]).toMatchObject({ total: 2124, cobrado: 2065, porCobrar: 59, facturas: 2 });
    expect(r.totales).toMatchObject({ ingresoEquipos: 1750, ingresoPersonas: 150, ingreso: 1900, facturas: 3 });
  });

  it('Excel: una fila por mes con su nombre y la fila de totales', async () => {
    const r = armarMeses([m('2026-11', TipoOt.EQUIPOS, 1000)], ['2026-10', '2026-11'], {});
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await generarExcelIngresosMes(r, {}, new Date())) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Ingresos por mes')!;
    expect((hoja.getRow(4).values as unknown[]).slice(1, 4)).toEqual(['Mes', 'Ingreso OT Equipos (S/)', 'Ingreso OT Personas (S/)']);
    expect(hoja.getRow(5).getCell(1).value).toBe('oct 2026');
    expect(hoja.getRow(6).getCell(2).value).toBe(1000);
    expect(hoja.getRow(7).getCell(1).value).toBe('Total');
    expect(hoja.getRow(7).getCell(4).value).toBe(1000);
  });
});
