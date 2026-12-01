# 02 · Arquitectura técnica

**Estado:** aprobada con modificaciones (14-10-2026). Decisiones en
`07_DECISIONES_Y_PENDIENTES.md` (D-007, D-027, D-031). Contratos del
motor fixed-width congelados por el plan F4 v3 (22-10-2026: D-068 a
D-077).

## Principio

**Aplicación local de procesamiento por lotes, sin backend ni base de
datos.** El maestro XLSX y el perfil de empresa son archivos externos
administrados por RRHH; la app no es dueña de ellos.

``` text
Finnegans.xlsx ──→ adaptador Finnegans ──┐
Maestro.xlsx ────→ adaptador Maestro ────┼─→ conciliación ─→ validación ─→ modelo de pago
Perfil empresa ──→ validación de perfil ─┤                                   │
Parámetros envío → validación de envío ──┘                                   │
                                                                             ▼
                                         ┌──────── motor fixed-width genérico ────────┐
                                         │ FieldSpec · RecordSpec · Serializer ·      │
                                         │ Parser · Inspector                         │
                                         └──────┬──────────────────────────┬──────────┘
                                                ▼                          ▼
                                       spec BNA GT Haberes         spec Patagonia B.2
                                                ▼                          ▼
                                     inspección independiente   inspección independiente
                                                ▼                          ▼
                                              .txt                       .txt
                                    (PENDIENTE DE HOMOLOGACION hasta aprobación bancaria)
              conciliación ──→ reporte de conciliación .xlsx
```

## Capas

-   **Presentación (React):** carga de archivos, resumen, incidencias,
    decisiones del operador, configuración y descarga. **No conoce
    posiciones ni construye TXT**; no contiene reglas bancarias.
-   **Importación:** lectura XLSX a través de un único adaptador,
    normalización de encabezados, mapeo de filas, errores localizados
    por hoja/fila/columna.
-   **Dominio:** `Cuil`, `Cbu`, `Cents`, `CivilDate`, `PayrollLine`,
    `MasterRecord`, `Incidencia` (docs/03 §H). Funciones puras.
-   **Conciliación:** join determinista por CUIL, control exacto de
    legajo, destino, reglas de docs/03 §E, invariante de totales.
-   **Motor fixed-width:** genérico, sin conocimiento de bancos (ver
    abajo).
-   **Especificaciones bancarias:** layouts BNA y Patagonia declarados
    como datos, más el mapeo dominio → valores de campo.
-   **Exportación:** TXT (bytes), reporte de conciliación, plantilla de
    maestro y perfil. Nunca API.

## Motor fixed-width genérico (D-027 · contratos F4: D-068 a D-077)

BNA y Patagonia **no** implementan por separado posiciones, relleno,
longitudes, serialización, juego de caracteres, parseo ni inspección:
todo eso vive en `banks/fixed-width/`, que **no conoce bancos**: sin
nombres, ids, códigos ni catálogos de BNA o Patagonia (D-068). Cada
banco aporta solo especificaciones (datos) y el mapeo de su modelo de
pago a valores de campo.

### Componentes

| Componente | Responsabilidad |
|---|---|
| `FieldSpec` | Un campo: id, nombre humano, inicio/fin 1-based inclusivos en **bytes**, longitud declarada, tipo `N`/`A`, relleno `ZERO_LEFT`/`SPACE_RIGHT`, valor fijo opcional y estado contractual |
| `RecordSpec` | Un tipo de registro: id opaco, longitud total en **bytes** y `FieldSpec[]` con cobertura exacta |
| `FixedWidthSerializer` | Valores lógicos → representación exacta: valida tipo, juego de caracteres y longitud de cada valor; aplica el relleno; arma la línea; **rechaza** (nunca trunca en silencio) |
| `FixedWidthParser` | Bytes → slices crudos exactos por campo, solo con la especificación; implementación independiente del serializador; **sin canonicalización** (D-071) |
| `FixedWidthInspector` | Archivo completo: bytes y charset, longitud de cada línea, identificación de registros, orden/estructura, cardinalidades, valores fijos y separadores (D-073) |
| `hallarBloqueosGeneracion` | Único lector de `ContractStatus`: lista los campos/separadores `BLOQUEADA` para la capa superior (D-075) |

### Contratos (PLAN F4 v3; implementados en CP-F4-B/CP-F4-C)

``` ts
type ContractStatus = 'CONFIRMADA' | 'INTERPRETACION_PENDIENTE' | 'BLOQUEADA';
type FieldType = 'N' | 'A';
type Padding =
  | { kind: 'ZERO_LEFT' }   // N: dígitos, ceros a la izquierda
  | { kind: 'SPACE_RIGHT' } // A: alineado a izquierda, espacios a derecha
// Sin CUSTOM en F4 (D-072): solo si F5/F6 demuestran necesidad con regla
// bancaria confirmada se extiende esta unión.

interface FieldSpec {
  id: string;
  name: string;             // requerido: metadata humana, sin datos de usuario
  start: number;            // 1-based, inclusivo, en bytes
  end: number;              // 1-based, inclusivo, en bytes
  declaredLength: number;   // tal como figura en la fuente
  type: FieldType;
  padding: Padding;         // ZERO_LEFT exige 'N'; SPACE_RIGHT exige 'A' (PADDING_INCOHERENTE)
  fixedValue?: string;      // ocupa todo el campo; base del discriminador (D-070)
  status: ContractStatus;   // solo lo lee hallarBloqueosGeneracion (D-075)
}
// Sin `origin` ni `source`: son trazabilidad documental de las specs
// bancarias (F5/F6), no necesidad del motor (D-068).

interface RecordSpec {
  id: string;                   // opaco
  recordLength: number;         // bytes; >= 1; longitudes heterogéneas permitidas (D-069)
  fields: readonly FieldSpec[]; // cobertura exacta 1..recordLength, en orden por start
}

type EstructuraArchivo =
  | { kind: 'registro'; recordId: string }
  | { kind: 'secuencia'; partes: readonly EstructuraArchivo[] }
  | { kind: 'repeticion'; parte: EstructuraArchivo; min: number }; // min entero >= 1
// Sin `max` ni `min: 0`: diferidos hasta existir necesidad real (D-070).

interface FileSpec {
  id: string;             // opaco; sin unión de bancos (D-068)
  records: readonly RecordSpec[];
  charset: 'ASCII_PRINTABLE'; // 0x20–0x7E, sin BOM (D-074)
  lineSeparator: { value: '\r\n' | '\n'; status: ContractStatus };
  trailingSeparator: { value: boolean; status: ContractStatus };
  structure: EstructuraArchivo; // tipada; sin string libre ni DSL de totales (D-073)
}
```

Frontera (D-077): F4 entrega las primitivas/API del motor genérico
(serializer, parser, inspector, estructura, identificación, aptitud); no
define interfaz de generación bancaria. F5/F6 componen esas primitivas
con sus specs, mappers y reglas bancarias para cada banco; la política
productiva (readiness y condición 7) permanece en la capa superior y no
se mueve al motor.

En la capa bancaria (F5/F6) se extienden estos tipos con la trazabilidad
documental, y siguen siendo asignables donde el motor pide
`FieldSpec`/`FileSpec` (D-080):

``` ts
type FieldOrigin = 'FINNEGANS' | 'MAESTRO' | 'PERFIL' | 'ENVIO' | 'DERIVADO' | 'FIJO';
type DocBancario = 'BNA' | 'PAT_DR' | 'PAT_XL'; // catálogo de docs/04; nunca importado por el motor

interface FieldSpecBancaria<I extends string = string> extends FieldSpec {
  origin: FieldOrigin;
  source: { doc: DocBancario; paginas: readonly number[]; nota?: string };
  issues?: readonly I[]; // conserva C + interpretación asociada; no cambia el motor
}

interface RecordSpecBancaria<I extends string = string> {
  id: string;
  recordLength: number;
  fields: readonly FieldSpecBancaria<I>[];
}
```

La metadata es invisible para el motor. Un campo puede ser primario
`CONFIRMADA` y conservar `issues: ['BNA-6']`; no se degrada
artificialmente a `I` si el estado documentado es `C`.

### Capa bancaria BNA (CP-F5-A/CP-F5-B/CP-F5-C)

`src/banks/bna/` contiene el núcleo contractual y técnico de F5. CP-F5-A
congeló el contrato; CP-F5-B agregó perfil v2, mapper, totales,
serialización e inspector **sin** habilitar producción; CP-F5-C agregó
la fachada de integración en `src/run/` **sin** tocar UI ni descargar:

-   `contrato.ts`: ids, unión cerrada de issues BNA-1…BNA-11, estados y
    temas. BNA-1 es `BLOQUEADA`; BNA-2/5/6/7/8/9/11 son `I` que afectan
    bytes; BNA-10 es `I` sin impacto en bytes; BNA-3 queda documentada;
    BNA-4 confirmada. *(Estado de F5. Desde F12-B C-4, BNA-1 es `CONFIRMADA`
    por diseño documental, sin homologación: docs/04 §6.1; nota F15-H0.)*
-   `spec.ts`: los 47 campos documentados en tres `RecordSpec` de 200
    bytes (15 + 19 + 13) y la estructura `1 2+ 3`. `crearSpecBna` exige
    una **hipótesis explícita** de separador y salto final; no hay
    `SPEC_BNA` global ni default silencioso. Ambos separadores quedan
    `INTERPRETACION_PENDIENTE` (BNA-9).
-   `aptitud.ts`: `aptitudBna` delega los bloqueos B en
    `hallarBloqueosGeneracion`, informa por separado las `I` que afectan
    bytes y las que no, y mantiene `PENDIENTE_DE_HOMOLOGACION`. No
    redefine `I` como `B` ni incorpora P-09/P-10 (D-078).
-   `modelo.ts`, `politica.ts`: modelo puro (`PerfilBna`, `PagoBna`,
    `ParametrosEnvioBna`) y frontera explícita para BNA-1, BNA-2, BNA-6,
    P-09/P-10 y BNA-11/P-17. `POLITICA_BNA_PRODUCTIVA` devuelve ausencia
    de resolución; no contiene `02`/`96`, `0000`/`0003` ni defaults.
-   `validacion.ts`, `totales.ts`: convenio 4/8 (5–7 rechazado por
    BNA-5), alfabeto BNA-8 sin transformar, fecha técnica sin calendario
    (BNA-7 abierta), límites R2/R3 y sumas exactas en `Centavos`.
-   `mapeo.ts`: mapper puro/determinista que produce `EntradaRegistro`
    F4; no infiere valores y calcula R3 sobre la misma lista de pagos.
-   `serializacion.ts`: envía el resultado del mapper a
    `serializarArchivo` de la API pública F4, con LF/CRLF y salto final
    explícitos (BNA-9), sin default.
-   `inspeccion.ts`: usa primero el parser F4 y luego verifica totales,
    cantidad, límite de total y alfabeto sobre bytes RAW. BNA-10 es una
    advertencia no bloqueante que no deduplica.

No hay UI ni descarga en F5. `src/run/generacionBna.ts` es la fachada
que conecta la corrida/conciliación con BNA: compone la readiness
existente, exige perfil v2 o v3 y parámetros de envío explícitos, convierte
solo pagos BNA incluidos, positivos, conciliados y con identidad/CBU
válidos, evalúa la aptitud contractual y la política productiva, y solo
entonces llama al serializer y al inspector. **D-089 (CP-F7-0) se
implementó en CP-F7-0-B: la fachada admite v2 y v3 usando exclusivamente
la sección `bna` común; v1 sigue siendo una versión incompatible y la
sección Patagonia no se lee.**

La entrada pública de la fachada contiene únicamente `perfil`,
`conciliacion` y `parametros`:
no acepta política, aptitud, serializer ni inspector inyectados. La
fachada productiva usa siempre `aptitudBna(crearSpecBna(parametros))`,
`POLITICA_BNA_PRODUCTIVA`, `serializarBna` e `inspeccionarBna`; las
políticas y aptitudes sintéticas no son una opción del contrato productivo. Desde CP-F8-B,
la única excepción de ubicación es el compositor cerrado
`src/run/composicionHomologacionSintetica.ts`, descrito más abajo; no altera la fachada.
Devuelve una unión
discriminada (`GENERADO`, `CONFIGURACION_INCOMPLETA`,
`CONCILIACION_NO_LISTA`, `SIN_REGISTROS`, `CONTRATO_BNA_BLOQUEADO`,
`MAPEO_NO_RESUELTO`, `SERIALIZACION_FALLIDA`, `INSPECCION_BNA_FALLIDA`)
sin Blob, sin descarga y sin archivo parcial. Mientras BNA-1 siga
`BLOQUEADA`, la ruta productiva termina en `CONTRATO_BNA_BLOQUEADO` y
`GENERADO`, `SERIALIZACION_FALLIDA` e `INSPECCION_BNA_FALLIDA` son
inalcanzables desde la API pública; se prueban por capas técnicas con
mocks de Vitest confinados a tests. El golden es técnico, sintético y no
homologado: demuestra capacidad técnica, no habilitación productiva. La
capa `src/banks/bna/**` puede importar la API pública de `fixed-width`,
`banks/trazabilidad`, `domain/shared` y su propio subárbol; no puede
importar UI, importación, conciliación, `run`, exportación, Patagonia,
React ni ExcelJS. La capa `src/run/**` tiene su propia whitelist: perfil,
conciliación, **solo los entry points públicos de BNA**
(`../banks/bna`, `../banks/bna/index`, `../banks/bna/index.ts`),
`domain/shared`, su subárbol y la huella de revisión del maestro; no
puede importar internals de BNA ni de fixed-width, Patagonia, UI,
exportación, XLSX, React ni ExcelJS (guardrails F5).

### Capa bancaria Patagonia (CP-F6-A/CP-F6-B/CP-F6-C)

`src/banks/patagonia-b2/` contiene el núcleo contractual y técnico de F6,
con la misma separación de responsabilidades que BNA. CP-F6-A congeló
contrato, spec y aptitud; CP-F6-B agregó perfil v3 y la capa técnica pura
(modelo, política, nombre, validaciones, totales, loteo y mapper); CP-F6-C
agregó serialización, inspección y la fachada de integración. Ninguno de
los tres habilita producción.

-   `contrato.ts`: ids, unión cerrada de issues PAT-1…PAT-17, estados y
    temas. PAT-1 y PAT-2 son `BLOQUEADA`; PAT-17 es
    `INTERPRETACION_PENDIENTE` y no se convierte en `B`.
-   `spec.ts`: tres `RecordSpec` de 200 bytes (R0, R1, R2) y estructura
    `0 (1 2+)+`. PAT-1 usa siempre **93** posiciones geométricas
    (104–196); las 96 declaradas se conservan solo como metadata
    documental. `crearSpecPatagoniaB2` exige una **hipótesis explícita**
    de PAT-1 (`ESPACIOS`/`CEROS`), de PAT-2 (`NUMERICA`/`ALFANUMERICA`) y
    de `lineSeparator`/`trailingSeparator` (PAT-14). No hay defaults.
-   `aptitud.ts`: `aptitudPatagonia` delega los bloqueos B en
    `hallarBloqueosGeneracion` e informa las `I` que afectan bytes sin
    convertirlas en `B` (D-075/D-078/D-088).
-   `modelo.ts`, `politica.ts`: modelo puro con dinero `Centavos`/`bigint`
    y frontera explícita para cada decisión abierta. La política
    productiva devuelve `SIN_RESOLUCION` para P-20, PAT-4,
    PAT-7/P-09/P-10, PAT-9/P-14, PAT-15 y PAT-16. Las resoluciones
    sintéticas no forman parte del flujo productivo; CP-F8-B permite reutilizarlas únicamente
    desde el compositor sintético cerrado de `src/run`.
-   `nombre.ts`: aplica únicamente mayúsculas, eliminación de acentos y
    `Ñ`→`N`; orden, separador, colapso y truncamiento exigen una decisión
    explícita. No hay truncamiento silencioso.
-   `validacion.ts`, `totales.ts`, `loteo.ts`: formas técnicas, catálogos
    Anexo I/II, límites derivados de la geometría, máximo 999 detalles por
    lote y 9999 lotes, sin estrategia de loteo por defecto.
-   `mapeo.ts`: `EntradaRegistro[]` puro con `R0 + (R1 + R2*)+`; PAT-4
    solo exige provincia para el tipo `004`; PAT-8 usa el Anexo I de
    PAT-DR; PAT-17 toma el código de banco del dato para R2 y conserva
    `034` solo en R0.
-   `serializacion.ts`, `inspeccion.ts`: mapper → spec →
    `serializarArchivo` público de F4; la inspección recibe solo bytes y
    configuración y reconstruye lotes, cantidades, importes, EMPRESA y
    envío.

`src/run/generacionPatagonia.ts` es la fachada de integración. Su entrada
pública contiene únicamente `perfil`, `conciliacion` y `parametros`; no
admite política, aptitud, mapper, spec, serializer, inspector, callbacks
ni bypasses equivalentes. Usa siempre `POLITICA_PATAGONIA_PRODUCTIVA`,
`aptitudPatagonia`, `serializarPatagonia` e `inspeccionarPatagonia`,
exige `CompanyProfileV3` y reutiliza `evaluarReadiness` con Patagonia
evaluada y BNA no configurado/no habilitado. Devuelve bytes **solo en
memoria**, sin Blob, sin descarga, sin archivo parcial y sin conexión a la
UI. Con PAT-1/PAT-2 `BLOQUEADA`, la ruta productiva termina en
`CONTRATO_PATAGONIA_BLOQUEADO` antes de serializar; `GENERADO` y los
fallos de serialización/inspección solo se alcanzan con mocks confinados
a `tests/**`. El golden es técnico, sintético y no homologado: demuestra
capacidad técnica, no habilitación productiva. La regla de entidad `034`
en conciliación sigue **congelada** por D-086: PAT-17 no autoriza
modificar `src/reconciliation/**` ni habilitar cuentas de otros bancos.
Los guardrails de `src/banks/patagonia-b2/**` y `src/run/**` impiden
importar internals, UI, importación, exportación, React o ExcelJS fuera
de lo permitido.

### Excepción sintética cerrada en `src/run` y UI (CP-F8-B/F8-C; modifica D-093)

`src/run/composicionHomologacionSintetica.ts` es un módulo puro y compatible con navegador que
centraliza la composición que antes vivía en D1-A bajo `tests/**`. Desde CP-F8-C, la aplicación
React lo alcanza únicamente mediante `preparacionDescargaHomologacionSintetica.ts` y
`ui/orquestacion.ts`. La API de preparación exige exactamente banco y variante sintética
enumerados; rechaza en runtime ausencia de argumentos, objetos, strings desconocidos y argumentos
extra.

El módulo:

- mantiene identidades, cuentas, importes, perfiles y selecciones ficticias dentro de un catálogo
  inmutable y generado internamente;
- no acepta `EstadoCorrida`, `ResultadoConciliacion`, archivos, perfiles, empleados, pagos, CUIL,
  CBU ni parámetros empresariales externos;
- depende solo de dominio, conciliación, APIs públicas bancarias y funciones `run` existentes;
- no importa `node:*`, `tests/**`, `scripts/**`, React, UI, exportación ni XLSX;
- no escribe, persiste, envía ni autoriza; devuelve bytes solo en memoria, marcados
  `productivo: false` y `homologado: false`;
- falla si `produccionBnaHabilitada()` o `produccionPatagoniaHabilitada()` dejan de ser `false`.

El panel `PanelDescargaHomologacionSintetica` no recibe props ni estado de corrida. Permite preparar
y descargar solo la variante cerrada `VALIDA` de BNA o Patagonia; muestra nombre, tamaño, SHA-256 e
inspección, exige una confirmación separada y recompone/recalcula la huella antes de crear el Blob.
Los nombres sugeridos son los mismos de D1-B. La descarga usa exclusivamente `downloadBytes`, sin
backend, red ni persistencia.

Esta excepción no habilita a la aplicación a convertir empleados cargados por RRHH. No se conecta
a `EstadoCorrida`, `ResultadoConciliacion`, perfiles, importaciones, fachadas productivas, pagos ni
datos de empleados. Cambiar, cargar o conciliar una corrida real no puede influir sobre los bytes
sintéticos. Las compuertas y contratos productivos permanecen sin cambios.

Limitación del navegador: `download` solo sugiere el nombre; la aplicación no controla ni puede
garantizar el directorio final, la política de colisiones o el nombre finalmente elegido por el
navegador. Tampoco puede releer el archivo ya guardado. Por eso la UI verifica los bytes antes del
Blob, mientras D1-B conserva por separado su verificación posterior a escritura y confinamiento de
ruta.

### Identificación de RecordSpec (D-070)

Los discriminadores se derivan de **todos** los campos con `fixedValue`
(no existe un matcher adicional). Todo `RecordSpec` alcanzado por la
estructura debe tener al menos un `fixedValue`
(`REGISTRO_SIN_DISCRIMINADOR`).

Identificación runtime, en orden:

1.  filtrar candidatos por `recordLength` igual a la longitud de la
    línea;
2.  comparar discriminadores (slices fijos byte a byte);
3.  0 coincidencias → `REGISTRO_DESCONOCIDO`;
4.  1 coincidencia → identificado;
5.  más de una → `REGISTRO_AMBIGUO` (defensa en profundidad).

Validación estática en `validarFileSpec`:

-   **Longitudes diferentes entre dos RecordSpec:** no se evalúan entre
    sí; la longitud los discrimina.
-   **Misma longitud:** distinguibles **solo si** existe al menos una
    posición restringida por `fixedValue` en **ambos** con bytes
    distintos. Una posición restringida por uno solo es *wildcard*, no
    conflicto. Si no existe una posición común restringida con bytes
    distintos → `DISCRIMINADOR_AMBIGUO`.

Ejemplos normativos (obligatorios en tests, docs/06):

| # | R1 | R2 | Resultado |
|---|---|---|---|
| 1 | pos 1 = `1` (misma longitud) | pos 1 = `2` | distinguibles |
| 2 | pos 1 = `1` (misma longitud) | pos 2 = `A` | `DISCRIMINADOR_AMBIGUO` |
| 3 | pos 1 = `1`, pos 2 = `A` (misma longitud) | pos 1 = `1` | `DISCRIMINADOR_AMBIGUO` |
| 4 | mismos `fixedValue` (misma longitud) | ídem | `DISCRIMINADOR_AMBIGUO` |
| 5 | pos 1 = `1` (misma longitud) | pos 1 = `1`, pos 2 = `A` | `DISCRIMINADOR_AMBIGUO` |
| 6 | pos 1 = `1`, longitud 10 | pos 1 = `1`, longitud 12 | no ambiguos: la longitud discrimina |

### No ambigüedad estructural (D-070)

La gramática debe probarse no ambigua **antes** del runtime. Para toda
`repeticion` R se verifica que los ids que pueden continuar R (los
alcanzables dentro de su `parte`) sean disjuntos de los ids que pueden
seguirla (formulación FIRST/FOLLOW equivalente:
`POSIBLES(parte) ∩ FOLLOW(R) = ∅`, con FOLLOW que incluye los hermanos
siguientes y la re-entrada de las repeticiones contenedoras). Si no,
`ESTRUCTURA_AMBIGUA`.

El runtime **no resuelve ambigüedad**: ni "continuar gana" ni "cerrar
gana" son reglas de desempate. Ejecuta una gramática ya demostrada no
ambigua, donde cada línea identificada tiene exactamente una transición
válida. No hay backtracking y nunca se cierra un marco de repetición sin
cumplir su `min`.

-   Aceptados: `1 2+ 3` · `0 (1 2+)+` ·
    `secuencia[registro A, repeticion{min:1} A]`.
-   Rechazados: `secuencia[repeticion{min:1} A, registro A]` ·
    `secuencia[repeticion{min:1} A, repeticion{min:1} A]` · anidamientos
    equivalentes donde el mismo recordId pueda significar
    simultáneamente continuar una repetición o avanzar en la estructura.

### Semántica del parser (RAW, D-071)

El parser observa bytes. **No** recorta (*trim*), no canonicaliza, no
elimina ceros ni espacios, no interpreta semántica bancaria. Preserva la
representación exacta: `02` permanece `02`; `0000` permanece `0000`; los
espacios interiores y finales se conservan; el slice es de **ancho
completo** por campo.

-   `N`: solo dígitos ASCII. Un slice de espacios en `N` es inválido,
    simétrico con el serializer.
-   `A`: ASCII printable admitido por el motor (D-074).
-   `fixedValue`: comparación exacta byte a byte.
-   Errores con posición (spec/registro/campo/línea/offset) y códigos,
    nunca con el contenido del registro.

### Round-trip (D-071)

-   **R-T1 · Fidelidad.** Para valores lógicos válidos `V`:
    `parse(serializar(V))` devuelve exactamente los slices/raw bytes que
    el serializer escribió, relleno incluido.
-   **R-T2 · Estabilidad.** Para todo registro crudo aceptado: parsear;
    tomar únicamente los slices de campos **sin** `fixedValue`;
    construir `ValoresPorCampo`; serializar — el serializer reconstruye
    los `fixedValue` desde la spec —; el resultado es byte a byte
    idéntico al registro original. El helper para probarlo es exclusivo
    de tests, sin API pública adicional.
-   **R-T3 · Limitación honesta.** Una mutación dentro de un campo
    variable que continúe siendo válida según su alfabeto no
    necesariamente puede detectarse genéricamente. Totales, consistencia
    y reglas semánticas son F5/F6, sobre el modelo parseado.

Reglas de valores del serializer: `N` vacío → error; `A` vacío →
espacios (`SPACE_RIGHT`); overflow → error; nunca truncar; dar valor a
un campo fijo → `VALOR_EN_CAMPO_FIJO`. Los espacios finales recibidos en
`A` son caracteres; cualquier semántica adicional es bancaria.

### `rutaRepeticiones` (D-070, D-073)

Cada registro de `ArchivoParseado` informa `rutaRepeticiones:
readonly number[]`: contadores **1-based** de las repeticiones anidadas,
de la **exterior a la interior**. `[]` fuera de repeticiones; `[3]`
tercera iteración exterior; `[3, 2]` tercera iteración exterior y
segunda interior. Con eso, F5/F6 implementan loteo, totales y
consistencias sin reescribir parser, serializer ni inspector.

### Aptitud vs capacidad técnica (D-075)

El motor puede serializar, parsear e inspeccionar **independientemente
de `ContractStatus`**: la capacidad técnica no es la autorización
productiva. `hallarBloqueosGeneracion` examina la spec y lista los
campos/separadores `BLOQUEADA`; la política de habilitación permanece en
la capa superior (readiness y condición 7 de docs/03 §G.3).
`BLOQUEADA` impide la generación productiva; `INTERPRETACION_PENDIENTE`
no se convierte silenciosamente en confirmada y la salida continúa
**PENDIENTE DE HOMOLOGACION**. La aplicación no está apta para pagos
reales hasta la homologación.

### Errores (convención)

`Result` explícito (sin excepciones como flujo normal, D-022); códigos
deterministas estilo `ErrorImporte`; se acumulan todos, ordenados
deterministamente. Borrador de códigos:

-   **Spec:** `ID_INVALIDO`, `ID_DUPLICADO`, `LONGITUD_DE_REGISTRO_INVALIDA`,
    `POSICION_INVALIDA`, `ORDEN_DE_CAMPOS_INVALIDO`, `HUECO_POSICIONES`,
    `SOLAPAMIENTO_POSICIONES`, `LONGITUD_DECLARADA_INCONSISTENTE`,
    `COBERTURA_INCOMPLETA`, `PADDING_INCOHERENTE`, `FIJO_INCOHERENTE`,
    `REGISTRO_SIN_DISCRIMINADOR`, `DISCRIMINADOR_AMBIGUO`,
    `ESTRUCTURA_AMBIGUA`, `ESTRUCTURA_INVALIDA`,
    `REGISTRO_INEXISTENTE_EN_ESTRUCTURA`, `REGISTRO_NO_ALCANZABLE`.
-   **Valor:** `VALOR_FALTANTE`, `VALOR_EN_CAMPO_FIJO`, `VALOR_DESCONOCIDO`,
    `VACIO_NO_PERMITIDO`, `CARACTER_INVALIDO`, `LONGITUD_EXCEDIDA`,
    `DIGITO_INVALIDO`.
-   **Parseo:** `LONGITUD_INVALIDA`, `CARACTER_NO_ADMITIDO`,
    `DIGITO_INVALIDO`, `VALOR_FIJO_INCORRECTO`.
-   **Archivo:** `ARCHIVO_VACIO`, `BOM_DETECTADO`, `SEPARADOR_MIXTO`,
    `SEPARADOR_FINAL_INVALIDO`, `LINEA_VACIA`, `LONGITUD_LINEA_INVALIDA`,
    `REGISTRO_DESCONOCIDO`, `REGISTRO_AMBIGUO`, `ORDEN_INVALIDO`,
    `REPETICION_INCOMPLETA`, `REGISTRO_FALTANTE`, `LINEA_DEMASIADO`.

`SPEC_INVALIDA` es una precondición técnica compartida. El serializer y el
parser de registro exigen una `RecordSpec` técnicamente válida (la
validación de `validarRecordSpec`); el serializer de archivo, el parser de
archivo y el inspector exigen un `FileSpec` técnicamente válido, cuya
validación (`validarFileSpec`) incluye además las `RecordSpec` contenidas.
Ante una especificación inválida devuelven `{ codigo: 'SPEC_INVALIDA' }`
sin procesar datos del registro/archivo. No pertenece simultáneamente a
las categorías Valor ni Parseo: es la misma señal documentada una sola vez.

Ningún error incluye el valor del registro.

### Invariantes verificadas por tests (sobre cada spec)

-   Posiciones contiguas, sin huecos ni solapamientos, desde 1 hasta
    `recordLength` (en bytes).
-   `end − start + 1` igual a `declaredLength`; si no coincide →
    `LONGITUD_DECLARADA_INCONSISTENTE` → la `RecordSpec` es técnicamente
    INVÁLIDA. `ContractStatus` no modifica esta conclusión.
-   **Validez técnica (A) ≠ estado contractual (B).** (A) Los puntos de
    esta lista son validez técnica de la spec: rangos, cobertura, huecos,
    solapamientos, `declaredLength`, padding/tipo, `fixedValue`,
    discriminadores, estructura; si falla, la spec es inválida. (B) El
    estado (`CONFIRMADA` / `INTERPRETACION_PENDIENTE` / `BLOQUEADA`)
    informa aptitud contractual/productiva; **no repara ni excusa** una
    spec técnicamente inválida. Es consecuencia de D-075: serializer,
    parser e inspector operan independientemente de `ContractStatus`, y
    `hallarBloqueosGeneracion` es el único componente que interpreta ese
    estado para informar aptitud productiva. Una discrepancia de la
    documentación bancaria puede justificar que una futura
    interpretación/layout permanezca contractualmente bloqueada (p. ej.
    PAT-1, sigue pendiente para F6), pero toda `RecordSpec` concreta que
    se entregue al motor debe ser internamente coherente para poder ser
    técnicamente válida.
-   Longitud real de cada valor serializado igual a la del campo.
-   Relleno coherente con el tipo; valores fijos exactos.
-   Solo caracteres 0x20–0x7E, sin BOM; longitud de cada registro =
    `recordLength` **bytes**.
-   Identificación determinista por discriminadores; gramática no
    ambigua demostrada estáticamente.
-   Round-trip R-T1/R-T2; el inspector rechaza mutaciones estructurales
    (charset, longitud, separadores, fijos, orden), construidas también
    sobre bytes a mano, sin pasar por el serializer.
-   Golden files **sintéticos** armados a mano: de F5/F6 para sus specs
    reales (los totales de los ejemplos BNA no son coherentes, BNA-3).

## Librerías

| Área | Elección | Estado |
|---|---|---|
| UI | React + TypeScript strict + Vite | Aprobada |
| Diseño | Tailwind CSS, componentes accesibles, sin fuentes ni CDN remotos | Aprobada |
| XLSX | ExcelJS 4.4.0 (bundle de navegador) + guarda previa del zip con fflate | **Aprobada** (D-040): confinada a `src/import/xlsx/`; el resto de la app depende solo del contrato del adaptador. Riesgo `uuid` aceptado (D-041). Plan B documentado: lector mínimo propio (unzip + DOMParser) |
| Validación | Validadores propios, hechos a mano, sin Zod ni dependencias de esquema (perfil, parámetros y filas del maestro); **no** para layouts fixed-width | Aprobada (D-051, D-058; reemplaza el Zod preciso en F1) |
| Tests | Vitest + React Testing Library + Playwright | Aprobada |
| Calidad | ESLint + Prettier + `tsc --noEmit` | Aprobada |
| Desktop | Tauri 2 o HTML único autocontenido | Se decide en F8 |

**Nota de empaquetado:** el MVP web puede abrirse en `localhost`
mediante servidor local de vista previa. Esto **no es un backend** ni
requiere Internet.

## Reglas de implementación

-   El parser XLSX no evalúa fórmulas. Celdas con fórmulas en datos
    usados → `BLOQUEANTE`, nunca cálculo implícito.
-   El lector no confía en la dimensión declarada del XLSX (Finnegans la
    escribe incorrecta, docs/03 §A.1).
-   CUIL, CBU, cuentas, documentos y legajos son **strings**; los
    legajos se comparan de forma exacta (D-017).
-   `Cents` = `bigint`. Conversión: valor leído → texto decimal mínimo de
    ida y vuelta → regex decimal estricta (máx. 2 decimales) → `bigint`.
    Prohibido `parseFloat`, `toFixed` o multiplicar por 100 en dominio y
    bancos.
-   Fechas civiles `YYYY-MM-DD` sin `Date` con zona horaria. No se
    calculan feriados: el operador ingresa las fechas; la app valida
    formato, orden y fines de semana.
-   CUIL y CBU con DV validado como validación externa (docs/04 §5).
    No se deriva la cuenta Patagonia del CBU ni el documento del CUIL.
-   Salida: bytes ASCII 0x20–0x7E construidos explícitamente (en ese
    rango coinciden ASCII, Windows-1252 "ANSI" y UTF-8 sin BOM).
    Separador de línea y salto final según `FileSpec` (hoy `I`).
-   Toda descarga pasa por el inspector, que es independiente del
    serializador.
-   Sin persistencia: nada en `localStorage`, `sessionStorage`,
    IndexedDB, cookies, service workers ni caché. Al cerrar o recargar,
    se vuelven a seleccionar los archivos. `autocomplete="off"` en los
    formularios.
-   Build de producción con CSP `connect-src 'none'`; ningún `fetch`,
    `XMLHttpRequest`, `WebSocket` ni `sendBeacon` en el código.
-   Sin logs de datos personales ni importes (`console` prohibido en
    `src/`, salvo un logger que no reciba datos de filas).
-   Límites de las capas reforzados con reglas de ESLint
    (`no-restricted-imports`): `ui/` no importa specs ni el motor; solo
    `import/xlsx/` importa la librería XLSX.

## Estructura de `src/`

``` text
src/
  domain/                  # Cuil, Cbu, Cents, CivilDate, Incidencia (puras)
  import/
    xlsx/                  # único adaptador que conoce la librería XLSX
    finnegans/             # encabezados, mapeo, errores por celda
    master/                # plantilla y lector del maestro
  profile/                 # perfil de empresa (validadores propios, import/export)
  reconciliation/          # join, reglas docs/03 §E, resumen, invariante
  banks/
    fixed-width/           # FieldSpec, RecordSpec, FileSpec, Serializer, Parser, Inspector
    trazabilidad.ts        # FieldSpecBancaria/RecordSpecBancaria, origen y fuente documental
    bna/                   # contrato, spec, aptitud, perfil v2, mapper, totales, serialización e inspector (CP-F5-B)
    patagonia-b2/          # spec (datos con fuente/estado) + mapper del modelo de pago (F6)
  export/                  # descarga de bytes, reporte XLSX, plantilla del maestro
  ui/                      # React: pasos del asistente, sin reglas de negocio
```
