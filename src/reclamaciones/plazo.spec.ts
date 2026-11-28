import { calcularPlazo, sumarDias } from './plazo.js';

describe('plazo de respuesta (15 días calendario, hora de Lima)', () => {
  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-11-20', 15)).toBe('2026-12-05');
    expect(sumarDias('2026-12-25', 15)).toBe('2027-01-09');
  });

  it('cuenta desde la fecha de emisión en Lima, no en UTC', () => {
    // 1 dic 02:00 UTC = 30 nov 21:00 en Lima → vence el 15 dic
    const emision = new Date('2026-12-01T02:00:00Z');
    expect(calcularPlazo(emision, 'Pendiente', emision).venceEl).toBe(
      '2026-12-15',
    );
  });

  it('el día del vencimiento todavía está en plazo; el siguiente, vencido', () => {
    const emision = new Date('2026-11-01T15:00:00Z');
    const venceDia = new Date('2026-11-16T15:00:00Z');
    const despues = new Date('2026-11-17T15:00:00Z');
    expect(calcularPlazo(emision, 'Pendiente', venceDia)).toEqual({
      venceEl: '2026-11-16',
      vencido: false,
      diasRestantes: 0,
    });
    expect(calcularPlazo(emision, 'Pendiente', despues)).toMatchObject({
      vencido: true,
      diasRestantes: -1,
    });
  });

  it('una reclamación respondida nunca figura como vencida', () => {
    const emision = new Date('2026-01-01T15:00:00Z');
    expect(
      calcularPlazo(emision, 'Respondido', new Date('2026-11-28T15:00:00Z')),
    ).toEqual({
      venceEl: '2026-01-16',
      vencido: false,
      diasRestantes: null,
    });
  });
});
