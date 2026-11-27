import { esRucValido } from './ruc.validator.js';

describe('esRucValido', () => {
  it('acepta RUC con dígito verificador correcto', () => {
    expect(esRucValido('20100047218')).toBe(true);
    expect(esRucValido('10461234564')).toBe(true);
    expect(esRucValido('20600123450')).toBe(true);
  });

  it('rechaza dígito verificador incorrecto', () => {
    expect(esRucValido('20100047219')).toBe(false);
  });

  it('rechaza longitud, caracteres o prefijo inválidos', () => {
    expect(esRucValido('2010004721')).toBe(false);
    expect(esRucValido('201000472181')).toBe(false);
    expect(esRucValido('2010004721A')).toBe(false);
    expect(esRucValido('30100047218')).toBe(false);
  });
});
