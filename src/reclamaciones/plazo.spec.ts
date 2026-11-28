import {
  calcularPlazo,
  diasHabilesEntre,
  domingoDePascua,
  esDiaHabil,
  sumarDias,
  sumarDiasHabiles,
} from './plazo.js';

describe('plazo de respuesta (15 días hábiles, hora de Lima)', () => {
  it('suma días calendario cruzando meses y años', () => {
    expect(sumarDias('2026-11-20', 15)).toBe('2026-12-05');
    expect(sumarDias('2026-12-25', 15)).toBe('2027-01-09');
  });

  it('calcula el Domingo de Pascua', () => {
    expect(domingoDePascua(2026)).toBe('2026-04-05');
    expect(domingoDePascua(2027)).toBe('2027-03-28');
  });

  it('no son hábiles los fines de semana, los feriados fijos ni Jueves y Viernes Santo', () => {
    expect(esDiaHabil('2026-11-30')).toBe(true); // lunes
    expect(esDiaHabil('2026-11-28')).toBe(false); // sábado
    expect(esDiaHabil('2026-11-29')).toBe(false); // domingo
    expect(esDiaHabil('2026-12-08')).toBe(false); // Inmaculada Concepción
    expect(esDiaHabil('2026-12-09')).toBe(false); // Batalla de Ayacucho
    expect(esDiaHabil('2026-04-02')).toBe(false); // Jueves Santo 2026
    expect(esDiaHabil('2026-04-03')).toBe(false); // Viernes Santo 2026
    expect(esDiaHabil('2026-04-06')).toBe(true); // lunes después de Pascua
  });

  it('cuenta 15 días hábiles desde el día siguiente a la emisión', () => {
    // Lunes 2 nov 2026: 3 semanas completas sin feriados → lunes 23 nov
    expect(sumarDiasHabiles('2026-11-02', 15)).toBe('2026-11-23');
    // Martes 1 dic, se saltan el 8 y 9 (feriados): 2,3,4 · 7,10,11 · 14-18 · 21-24 → jueves 24 dic
    expect(sumarDiasHabiles('2026-12-01', 15)).toBe('2026-12-24');
    // Emisión en sábado: cuenta desde el lunes 30 nov: 30 · 1-4 · 7,10,11 · 14-18 · 21,22 → 22 dic
    expect(sumarDiasHabiles('2026-11-28', 15)).toBe('2026-12-22');
  });

  it('cuenta los días hábiles de un intervalo (desde, hasta]', () => {
    expect(diasHabilesEntre('2026-11-27', '2026-11-30')).toBe(1); // vie → lun
    expect(diasHabilesEntre('2026-11-30', '2026-11-30')).toBe(0);
    expect(diasHabilesEntre('2026-12-07', '2026-12-10')).toBe(1); // 8 y 9 feriados
  });

  it('cuenta desde la fecha de emisión en Lima, no en UTC', () => {
    // 1 dic 02:00 UTC = lunes 30 nov 21:00 en Lima → vence el 23 dic
    const emision = new Date('2026-12-01T02:00:00Z');
    expect(calcularPlazo(emision, 'Pendiente', emision)).toEqual({
      venceEl: '2026-12-23',
      vencido: false,
      diasRestantes: 15,
    });
  });

  it('el día del vencimiento todavía está en plazo; el siguiente, vencido', () => {
    const emision = new Date('2026-11-02T15:00:00Z'); // vence lunes 23 nov
    expect(
      calcularPlazo(emision, 'Pendiente', new Date('2026-11-20T15:00:00Z')),
    ).toEqual({ venceEl: '2026-11-23', vencido: false, diasRestantes: 1 }); // viernes
    expect(
      calcularPlazo(emision, 'Pendiente', new Date('2026-11-23T15:00:00Z')),
    ).toEqual({ venceEl: '2026-11-23', vencido: false, diasRestantes: 0 });
    expect(
      calcularPlazo(emision, 'Pendiente', new Date('2026-11-24T15:00:00Z')),
    ).toMatchObject({ vencido: true, diasRestantes: -1 });
  });

  it('un fin de semana después de vencer cuenta como vencido', () => {
    const emision = new Date('2026-10-23T15:00:00Z'); // vence viernes 13 nov
    expect(
      calcularPlazo(emision, 'Pendiente', new Date('2026-11-14T15:00:00Z')),
    ).toEqual({ venceEl: '2026-11-13', vencido: true, diasRestantes: -1 });
  });

  it('una reclamación respondida nunca figura como vencida', () => {
    const emision = new Date('2026-01-05T15:00:00Z');
    expect(
      calcularPlazo(emision, 'Respondido', new Date('2026-11-28T15:00:00Z')),
    ).toEqual({
      venceEl: '2026-01-26',
      vencido: false,
      diasRestantes: null,
    });
  });
});
