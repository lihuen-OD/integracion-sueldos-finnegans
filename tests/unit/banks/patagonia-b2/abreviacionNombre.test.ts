// D-108: regla de abreviación automática del nombre Patagonia (R2 35–54). Propuesta técnica
// pendiente de homologación. Todos los nombres son ficticios.
import { describe, expect, it } from 'vitest';
import {
  DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  construirNombrePatagonia,
  nombreBancarioPatagonia,
  type NombreBancarioPatagonia,
} from '../../../../src/banks/patagonia-b2';

function valor(apellido: string, nombre: string): NombreBancarioPatagonia {
  const resultado = nombreBancarioPatagonia(apellido, nombre);
  if (!resultado.ok) throw new Error(resultado.error);
  return resultado.value;
}

describe('nombreBancarioPatagonia · hasta 20 posiciones (sin abreviar)', () => {
  it('nombre corto: igual a la composición vigente PAT-9/P-14', () => {
    expect(valor('Pérez', 'Ana')).toEqual({
      original: 'Pérez Ana',
      normalizado: 'PEREZ ANA',
      generado: 'PEREZ ANA',
      abreviado: false,
      regla: 'SIN_ABREVIACION',
    });
  });

  it('exactamente 20: no se abrevia', () => {
    const v = valor('A'.repeat(10), 'B'.repeat(9));
    expect(v.generado).toHaveLength(20);
    expect(v.abreviado).toBe(false);
  });

  it('acentos, diéresis, Ñ, minúsculas y espacios extra se normalizan', () => {
    expect(valor('  Muñoz   Güemes ', '  Íñigo ').generado).toBe('MUNOZ GUEMES INIGO');
    // Regla vigente (NFD, sin cambios en D-108): la cedilla es un diacrítico removible.
    expect(valor('Pérez Çelik', 'Ana').generado).toBe('PEREZ CELIK ANA');
  });

  it('coincide con construirNombrePatagonia() para todo nombre de hasta 20', () => {
    for (const [apellido, nombre] of [
      ['Pérez', 'Ana'],
      ['  Muñoz  ', '  Íñigo  '],
      ['Fernández Gómez', 'Ana'],
      ['A'.repeat(10), 'B'.repeat(9)],
      ['', 'Ana'],
      ['Pérez', ''],
    ] as const) {
      const base = construirNombrePatagonia(apellido, nombre, DECISION_NOMBRE_PATAGONIA_PRODUCTIVA);
      expect(base.ok).toBe(true);
      if (base.ok) expect(valor(apellido, nombre).generado).toBe(base.value.generado);
    }
  });
});

describe('nombreBancarioPatagonia · abreviación con iniciales', () => {
  it('apellido y nombre largos: el nombre pasa a inicial', () => {
    expect(valor('Constantinopla', 'Maximiliano')).toMatchObject({
      generado: 'CONSTANTINOPLA M',
      abreviado: true,
      regla: 'NOMBRES_CON_INICIALES',
    });
  });

  it('dos o más nombres: los secundarios pasan a inicial, del último hacia el segundo', () => {
    expect(valor('Pérez', 'Juan Carlos Alberto').generado).toBe('PEREZ JUAN CARLOS A');
    expect(valor('Martínez', 'Florencia Valentina').generado).toBe('MARTINEZ FLORENCIA V');
  });

  it('dos apellidos: se conservan completos antes que el primer nombre', () => {
    expect(valor('Fernández Gómez', 'María de los Ángeles')).toMatchObject({
      normalizado: 'FERNANDEZ GOMEZ MARIA DE LOS ANGELES',
      generado: 'FERNANDEZ GOMEZ M A',
      regla: 'NOMBRES_CON_INICIALES',
    });
  });

  it('conectores: se agrupan con la palabra siguiente y la inicial es la palabra principal', () => {
    expect(valor('Castro', 'Rocío del Carmen Paz').generado).toBe('CASTRO ROCIO C P');
    expect(valor('De la Fuente', 'Martín Alejandro').generado).toBe('DE LA FUENTE M A');
    expect(valor('González', 'Juan de Dios Esteban').generado).toBe('GONZALEZ JUAN D E');
  });
});

describe('nombreBancarioPatagonia · reducción adicional', () => {
  it('se omiten iniciales secundarias antes de tocar los apellidos', () => {
    expect(valor('Gutiérrez Pacheco', 'Lucía Inés').generado).toBe('GUTIERREZ PACHECO L');
  });

  it('apellido secundario a inicial cuando así entra el nombre completo', () => {
    expect(valor('Rodríguez Villanueva', 'Ana')).toMatchObject({
      generado: 'RODRIGUEZ V ANA',
      regla: 'APELLIDOS_CON_INICIALES',
    });
  });

  it('apellidos secundarios omitidos como último paso antes del recorte', () => {
    expect(valor('Abcdefghijklmn Opqrstu Vwxyz', 'Ana Beatriz').generado).toBe(
      'ABCDEFGHIJKLMN O V A',
    );
    expect(valor('Abcdefghijklmnopq Rstu', 'Ana').generado).toBe('ABCDEFGHIJKLMNOPQ A');
  });

  it('recorte final deliberado del primer apellido, conservando la inicial del nombre', () => {
    expect(valor('Wolfeschlegelsteinhausen', 'Juan Carlos')).toMatchObject({
      generado: 'WOLFESCHLEGELSTEIN J',
      regla: 'RECORTE_FINAL',
      abreviado: true,
    });
  });

  it('sin nombre: el apellido largo se recorta a 20', () => {
    expect(valor('Wolfeschlegelsteinhausenberger', '').generado).toBe('WOLFESCHLEGELSTEINHA');
  });

  it('sin apellido: el nombre ocupa el primer lugar (misma regla)', () => {
    expect(valor('', 'Maximiliano Bartolomé Ezequiel')).toMatchObject({
      generado: 'MAXIMILIANO B E',
      regla: 'NOMBRES_CON_INICIALES',
    });
  });

  it('el recorte nunca deja un espacio final ni dobles espacios', () => {
    // 18 posiciones disponibles cortan justo después de un espacio interno.
    const v = valor('Abcdefghijklmnopq Rstuvwxyzabcdefgh', 'Ana');
    expect(v.generado).toBe('ABCDEFGHIJKLMNOPQ A');
    const recorte = valor('Abcdefghijklmnopq De Rstuvwxyzabcd', 'Ana');
    expect(recorte.generado).not.toMatch(/ {2}| $/);
    expect(recorte.generado.length).toBeLessThanOrEqual(20);
  });
});

describe('nombreBancarioPatagonia · conectores finales', () => {
  it('conectores al final se suman al componente anterior y no generan iniciales propias', () => {
    // «MARIA DEL» es un componente: su inicial es M.
    expect(valor('Abcdefghijklmnop', 'Ana Maria Del').generado).toBe('ABCDEFGHIJKLMNOP A M');
  });

  it('un apellido formado solo por conectores es un único componente', () => {
    expect(valor('De La Los Del Las Van', 'Ana Beatriz')).toMatchObject({
      generado: 'DE LA LOS DEL LAS A',
      regla: 'RECORTE_FINAL',
    });
  });
});

describe('nombreBancarioPatagonia · bloqueos que se mantienen', () => {
  it('vacío o solo espacios → NOMBRE_VACIO', () => {
    expect(nombreBancarioPatagonia('', '')).toEqual({ ok: false, error: 'NOMBRE_VACIO' });
    expect(nombreBancarioPatagonia('   ', '  ')).toEqual({ ok: false, error: 'NOMBRE_VACIO' });
  });

  it('caracteres especiales → NOMBRE_CARACTER_NO_RESPALDADO, aunque el nombre sea largo', () => {
    for (const [apellido, nombre] of [
      ["O'Connor", 'Ana'],
      ['Pérez-Gómez', 'Ana'],
      ['Pérez', 'Ana.'],
      ['Pérez', 'Ana\tBeatriz'],
      ["O'Connor Fitzgerald Montgomery", 'Juan Carlos'],
    ] as const) {
      expect(nombreBancarioPatagonia(apellido, nombre)).toEqual({
        ok: false,
        error: 'NOMBRE_CARACTER_NO_RESPALDADO',
      });
    }
  });
});

describe('nombreBancarioPatagonia · propiedades', () => {
  const muestras: readonly (readonly [string, string])[] = [
    ['Fernández Gómez', 'María de los Ángeles'],
    ['Wolfeschlegelsteinhausen', 'Juan Carlos'],
    ['De la Fuente y de los Santos', 'María del Pilar'],
    ['Ab Cd Ef Gh Ij Kl Mn', 'Op Qr St Uv Wx'],
    ['Y', 'De La Los'],
    ['Abcdefghijklmnopqrstuvwxyz', 'Abcdefghijklmnopqrstuvwxyz'],
    ['Pérez', 'Juan Carlos Alberto'],
    ['Muñoz Ibáñez', 'José Ignacio'],
  ];

  it('siempre 1–20 posiciones, solo A–Z y un espacio entre palabras', () => {
    for (const [apellido, nombre] of muestras) {
      const v = valor(apellido, nombre);
      expect(v.generado.length).toBeGreaterThan(0);
      expect(v.generado.length).toBeLessThanOrEqual(20);
      expect(v.generado).toMatch(/^[A-Z]+(?: [A-Z]+)*$/);
      expect(v.abreviado).toBe(v.generado !== v.normalizado);
    }
  });

  it('determinista e independiente del orden y de otros empleados', () => {
    const ida = muestras.map(([a, n]) => valor(a, n).generado);
    const vuelta = [...muestras]
      .reverse()
      .map(([a, n]) => valor(a, n).generado)
      .reverse();
    expect(vuelta).toEqual(ida);
    expect(muestras.map(([a, n]) => valor(a, n).generado)).toEqual(ida);
  });

  it('no modifica los textos de origen', () => {
    const apellido = 'Fernández Gómez';
    const nombre = 'María de los Ángeles';
    const v = valor(apellido, nombre);
    expect(apellido).toBe('Fernández Gómez');
    expect(nombre).toBe('María de los Ángeles');
    expect(v.original).toBe('Fernández Gómez María de los Ángeles');
  });
});
