import { anioLima, generarNumeroHoja, hoyLima } from './numero-hoja.js';

describe('número de hoja de reclamación (RF-REC-012)', () => {
  it('usa el formato LR-AAAA-000001', () => {
    expect(generarNumeroHoja(2026, 1)).toBe('LR-2026-000001');
    expect(generarNumeroHoja(2027, 123456)).toBe('LR-2027-123456');
  });

  it('cada empresa tiene su prefijo (OVERHAUL conserva el formato original)', () => {
    expect(generarNumeroHoja(2026, 1, 'OVERHAUL')).toBe('LR-2026-000001');
    expect(generarNumeroHoja(2026, 7, 'PREXA')).toBe('LR-PX-2026-000007');
  });

  it('toma el año y la fecha en hora de Lima, no en UTC', () => {
    // 1 de enero 03:00 UTC = 31 de diciembre 22:00 en Lima
    const fecha = new Date('2027-01-01T03:00:00Z');
    expect(anioLima(fecha)).toBe(2026);
    expect(hoyLima(fecha)).toBe('2026-12-31');
  });
});
