import { generarCodigoItem, generarCodigoOt } from './codigo-ot.js';

describe('códigos de OT', () => {
  it('formatea el N° OT con mes, año y correlativo de 6 dígitos', () => {
    expect(generarCodigoOt(1, new Date('2026-11-27T15:00:00Z'))).toBe('OM-11-2026-000001');
    expect(generarCodigoOt(1234, new Date('2026-03-10T15:00:00Z'))).toBe('OM-03-2026-001234');
  });

  it('usa la hora de Perú, no UTC', () => {
    // 1 de diciembre 02:00 UTC = 30 de noviembre 21:00 en Lima
    expect(generarCodigoOt(5, new Date('2026-12-01T02:00:00Z'))).toBe('OM-11-2026-000005');
  });

  it('el correlativo no se reinicia: solo depende del número', () => {
    expect(generarCodigoOt(13, new Date('2027-01-05T15:00:00Z'))).toBe('OM-01-2027-000013');
  });

  it('genera el código de cada ítem', () => {
    expect(generarCodigoItem('OM-11-2026-000001', 3)).toBe('OM-11-2026-000001-3');
  });
});
