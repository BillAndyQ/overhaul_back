import { calcularTotales, Moneda } from './calculo-factura.js';

const config = { igvPorcentaje: 18, umbralDetraccionSoles: 700, detraccionPorcentaje: 12 };

describe('calcularTotales (RF-25, RF-26)', () => {
  it('suma el detalle, calcula IGV 18% y total sin errores de redondeo', () => {
    const t = calcularTotales([100.1, 200.2], Moneda.PEN, null, config);
    expect(t).toMatchObject({ subtotal: 300.3, igv: 54.05, total: 354.35, aplicaDetraccion: false });
    expect(t.montoDetraccion).toBeNull();
    expect(t.porcentajeDetraccion).toBeNull();
  });

  it('aplica detracción solo cuando el total en soles supera S/ 700', () => {
    // 593.22 + 18% = 700.00 → no supera
    expect(calcularTotales([593.22], Moneda.PEN, null, config)).toMatchObject({ total: 700, aplicaDetraccion: false });
    const t = calcularTotales([1000], Moneda.PEN, null, config);
    expect(t).toMatchObject({ total: 1180, aplicaDetraccion: true, porcentajeDetraccion: 12, montoDetraccion: 141.6 });
  });

  it('en dólares convierte el total a soles para el umbral y la detracción', () => {
    // US$ 200 → total US$ 236 × 3.75 = S/ 885 → detracción S/ 106.20
    const t = calcularTotales([200], Moneda.USD, 3.75, config);
    expect(t).toMatchObject({ total: 236, totalSoles: 885, aplicaDetraccion: true, montoDetraccion: 106.2 });
    // US$ 150 → total US$ 177 × 3.75 = S/ 663.75 → no aplica
    expect(calcularTotales([150], Moneda.USD, 3.75, config).aplicaDetraccion).toBe(false);
  });

  it('exige tipo de cambio en dólares', () => {
    expect(() => calcularTotales([100], Moneda.USD, null, config)).toThrow('tipo de cambio');
  });
});
