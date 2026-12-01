# 06 · Estrategia de pruebas, privacidad y control

## Pruebas de entrada

-   Encabezados faltantes/alterados, hoja incorrecta, XLSX corrupto,
    filas vacías.
-   CUIL con guiones y sin guiones, inválido, duplicado, ausente. CUIL
    repetido en Finnegans → `BLOQUEANTE`, sin sumar ni fusionar (D-015).
-   Legajo duplicado o cambiado. Diferencia exacta (`007` vs `7`) →
    `REQUIERE_REVISION` mostrando ambos valores, sin normalizar (D-017).
-   CBU de 22 dígitos, inválido por checksum, faltante, banco diferente.
-   Patagonia: cuenta confirmada de 10 dígitos, tipo cuenta, sucursal,
    dependencia, documento y tipo liquidación.
-   Importes 0, negativos, con centavos, formato decimal argentino,
    overflow por layout, suma exacta.
-   Filas en Finnegans sin maestro (`BLOQUEANTE`), en maestro sin
    Finnegans (`INFORMACION`), nombres similares (nunca se cruzan).
-   Banco vacío con neto ≠ 0 (`REQUIERE_REVISION` hasta que el operador
    asigne destino), banco no soportado (`BLOQUEANTE`), banco
    incompatible con el maestro (`BLOQUEANTE`).
-   Neto 0: excluido, `INFORMACION`, contabilizado en la conciliación.
-   Descripción sin mapeo → bloquea la generación del banco
    correspondiente.
-   Nombre Patagonia: acentos, `ñ`, minúsculas, espacios extremos y más
    de 20 caracteres (D-021).

## Pruebas de conciliación

-   Invariante global: Finnegans = BNA + Patagonia + excluidos +
    pendientes, en cantidad y en centavos, con valores grandes y límites
    de cada layout; con pendientes = 0, Finnegans = BNA + Patagonia +
    excluidos.
-   La conciliación global no cierra con filas pendientes (banco vacío
    sin resolver, banco no soportado) ni con incidencias globales.
-   Readiness independiente (D-032): un bloqueo exclusivo de Patagonia
    deja BNA `LISTO_PARA_GENERAR` y viceversa; ningún banco se descarga
    con pendientes globales (P-24); dentro de un banco no hay
    exportaciones parciales.
-   Propiedades sobre 200 escenarios aleatorios con semilla fija contra
    un oráculo independiente: ninguna fila se pierde, cada una en un solo
    estado, invariantes de cantidad e importe (F2).
-   Integración de punta a punta desde bytes XLSX sintéticos hasta la
    readiness, con 300 y 5.000 filas (F2).
-   Pruebas locales opt-in con archivos reales (`npm run local:f2`), solo
    agregados y sin escribir archivos (F2).
-   Las decisiones del operador quedan registradas en el reporte y no
    modifican los archivos de entrada.

## Pruebas de salida

**Contrato de pruebas de F4 (plan v3, D-076/D-077):** la matriz siguiente
está implementada en T4-1…T4-12 sobre el motor genérico con specs
exclusivamente sintéticas. Los tests viven en
`tests/unit/banks/fixed-width/**` y `tests/guardrails/**`.

-   Longitud por registro **exactamente `recordLength` bytes** (con
    longitudes heterogéneas entre registros; 200 en las specs bancarias
    de F5/F6).
-   **Specs (validador):** válidas; hueco; solapamiento; start/end fuera
    de rango; `declaredLength` inconsistente; cobertura 1..recordLength
    incompleta; orden de campos; ids duplicados; `recordLength`
    inconsistente; `PADDING_INCOHERENTE`; fijo incoherente
    (`FIJO_INCOHERENTE`); registro sin discriminador;
    `REGISTRO_INEXISTENTE_EN_ESTRUCTURA`; registro no alcanzable.
-   **Estructura (estática):** aceptar `1 2+ 3`, `0 (1 2+)+` y
    `secuencia[registro A, repeticion{min:1} A]`; rechazar
    `secuencia[repeticion{min:1} A, registro A]`,
    `secuencia[repeticion{min:1} A, repeticion{min:1} A]` y anidamientos
    equivalentes (`ESTRUCTURA_AMBIGUA`).
-   **Identificación de registros (matching):** una coincidencia;
    ninguna (`REGISTRO_DESCONOCIDO`); más de una (`REGISTRO_AMBIGUO`);
    discriminador inválido; los 6 casos estáticos de
    `DISCRIMINADOR_AMBIGUO` documentados en docs/02 (incluido que
    longitudes distintas no se evalúan entre sí y que una posición
    restringida por uno solo es wildcard, no conflicto).
-   **Serializer:** `N` (relleno, valor exacto, no numérico, vacío →
    error); `A` (relleno, vacío → espacios); overflow sin truncar;
    charset (límites 0x20/0x7E, tab/LF/CR, Unicode multibyte); campos
    fijos (`VALOR_EN_CAMPO_FIJO`); determinismo; campos/separadores
    `BLOQUEADA` son técnicamente serializables (D-075).
-   **Parser RAW:** preservación de ceros iniciales (`02`, `0000`),
    espacios interiores y finales, slices de ancho completo; fijo
    alterado; errores con posición y sin contenido del registro.
-   **Round-trip:** R-T1 (fidelidad) y R-T2 (estabilidad re-serializando
    solo campos sin `fixedValue`, con helper exclusivo de tests);
    serializer y parser independientes; bytes construidos a mano;
    mutación de un byte, de longitud y de discriminador.
-   **Archivo:** estructura correcta/incorrecta; `\n` y `\r\n`;
    separador mixto; trailing requerido/prohibido; BOM (`BOM_DETECTADO`);
    línea vacía; archivo vacío; orden inválido; repetición sin cumplir
    `min`; registro faltante; línea de más; `rutaRepeticiones` (1-based,
    exterior → interior: `[]`, `[3]`, `[3, 2]`).
-   **Inspector:** detección de mutaciones estructurales sin usar el
    serializer (R-T3: mutaciones internas de alfabeto no son objetivos
    genéricos; totales/consistencias son F5/F6, docs/02 D-073).
-   **Aptitud:** `BLOQUEADA` listada por `hallarBloqueosGeneracion`;
    `INTERPRETACION_PENDIENTE` no bloquea el motor; el motor funciona
    con cualquier `ContractStatus`.
-   **Guardrails:** `banks/fixed-width/` solo depende de `src/shared`
    (prohibidos `ui/`, React, ExcelJS, `import/`, `reconciliation/`,
    `export/` y los módulos bancarios hermanos).
-   **Cobertura:** >= 95 % para `src/banks/fixed-width/**` en `verify`.
-   Posiciones 1-based exactas de todos los campos; ceros/espacios sin
    corrimiento.
-   Archivo bancario con registro de cabecera, detalles y cierre/lotes
    correctos según cada banco (F5/F6); en F4 la estructura se prueba
    con specs sintéticas.
-   Totales y cantidades exactas frente a los empleados incluidos:
    reglas bancarias de F5/F6 sobre el modelo parseado; sin DSL de
    totales en el motor (D-073).
-   Saltos de línea y codificación documentados; solo caracteres
    admitidos.
-   Inspector independiente capaz de rechazar un archivo
    intencionalmente alterado (mutaciones estructurales).
-   Tests snapshot/golden basados en **datos ficticios**, nunca en el
    reporte real.

## Pruebas end-to-end

-   Cargar 2 XLSX ficticios → conciliación → configurar → descargar →
    inspeccionar bytes.
-   Abrir app sin Internet y confirmar que no hace peticiones de red.
-   Reiniciar/cerrar y verificar que no quedan datos en almacenamiento
    del navegador.
-   Archivo con 150--300 empleados, rendimiento aceptable en equipo
    típico de RRHH.
-   Mensajes de error precisos y navegación con teclado.

## CP-F5-A · contrato, spec y aptitud BNA

Pruebas mínimas del núcleo contractual (sin mapper ni TXT productivo):

-   **Geometría:** 3 `RecordSpec`, 47 campos (15 + 19 + 13), cada uno de
    200 bytes, cobertura exacta 1..200, sin huecos ni solapamientos,
    `declaredLength` coherente, ids únicos, tipos/rellenos correctos,
    `fixedValue` confirmados y ceros de cantidad de ancho completo.
-   **Estructura:** `1`, `2+` (mínimo 1) y `3`; discriminadores `1`/`2`/`3`;
    `validarFileSpec`/`validarRecordSpec` en verde con ambas hipótesis de
    separador.
-   **Trazabilidad:** cada campo tiene `origin` válido, `source.doc = BNA`,
    al menos una página y solo los issues BNA documentados.
-   **Estados:** BNA-1 `BLOQUEADA`; BNA-2/5/6/7/8/9/11 `I` que afectan
    bytes; BNA-10 `I` sin impacto; BNA-3 documentada; BNA-4 confirmada.
    *(Estado de F5. Desde F12-B C-4, BNA-1 es `CONFIRMADA` por diseño
    documental, sin homologación; los CP posteriores que mencionan BNA-1
    bloqueando describen su fecha: docs/04 §6.1; nota F15-H0.)*
-   **D-075:** un test elimina el único `B` y comprueba que las `I`
    siguen informadas, el generador queda habilitado por ausencia de B y
    la homologación sigue `PENDIENTE_DE_HOMOLOGACION`. `I` nunca se
    convierte en `B`.
-   **BNA-1:** el tipo de documento no tiene `fixedValue` `02`/`96` ni
    default. Los valores de la contradicción solo pueden aparecer en
    documentación/tests, no como elección productiva.
-   **BNA-9:** se construyen especificaciones con LF y con CRLF **sin
    default**; ambas quedan `INTERPRETACION_PENDIENTE` y los tests no
    declaran que el banco acepte ninguna.
-   **Privacidad:** no se usan CUIL/CBU ni PII reales; no hay golden BNA
    en CP-F5-A. `check:sensitive` sigue vigente.
-   **Guardrail:** `src/banks/bna/**` no importa UI, React, ExcelJS,
    importación, conciliación, `run`, exportación ni Patagonia; sí puede
    usar fixed-width, trazabilidad, domain/shared y su subárbol.
-   **Cobertura:** >= 95 % de statements, branches, functions y lines para
    `src/banks/bna/**`, sin excluir ramas para alcanzar el umbral.

## CP-F5-B · perfil v2, mapper, totales, serialización e inspector

Pruebas mínimas del contrato ejecutado; no habilitan producción ni
resuelven BNA-1, BNA-2, BNA-6, P-09/P-10 ni BNA-11/P-17:

-   **Perfil v2:** claves exactas, `nombreEmpresa` requerido (puede ser
    `null`), CUIT/CBU canónicos, moneda `0`/`1`, convenio de 4 u 8
    dígitos, rechazo explícito de 5–7 (BNA-5), claves desconocidas y
    `mapeosLiquidacion` no vacío rechazados. Sin defaults.
-   **Versiones:** `"1"` valida exclusivamente v1 y conserva todas sus
    APIs; `"2"` valida exclusivamente v2; otra versión da
    `SCHEMA_VERSION_INCOMPATIBLE`. No hay fallback, conversión ni
    reinterpretación. Import por bytes acepta el tipo unión; export es
    determinista y conserva la versión real (v1 nunca sale como v2).
-   **Modelo y política:** `PerfilBna`, `PagoBna` y
    `ParametrosEnvioBna` no contienen `Date` ni inferencias. La política
    productiva devuelve ausencia de resolución para BNA-1, BNA-2,
    BNA-6, P-09/P-10 y BNA-11/P-17. Las políticas sintéticas de test no
    alteran `ISSUES_BNA`, la spec ni el estado de producción.
-   **Mapper:** usa solo la geometría de la spec y produce
    `EntradaRegistro`/`ValoresPorCampo`; no inventa `02`/`96`,
    `0000`/`0003`, entidad/sucursal ni textos libres. BNA-8 rechaza
    minúsculas, `ñ`/`Ñ`, acentos, tabs, CR/LF y no ASCII sin
    transformarlos. Convenio de 4 → `00` + 4 + `0000`; de 8 → `00` +
    8; 5–7 es error BNA-5; el campo final mide exactamente 10 bytes.
    Fecha, envío, moneda y referencias son entradas explícitas; no hay
    calendario ni día hábil inferido (BNA-7 abierta).
-   **Totales/límites:** `NETO_EXCEDE_LAYOUT` para importe R2 mayor a
    `9.999.999.999` centavos; total R3 máximo `999.999.999.999.999`;
    cantidad máxima `9.999.999`. Sumas exactas con `Centavos`/`bigint`,
    sin `Number`, float, truncamiento ni redondeo. R2 y R3 usan la misma
    lista de pagos.
-   **Serialización:** llama a la API pública F4, exige LF o CRLF y
    `trailingSeparator` explícitos (BNA-9), produce 3 registros de 200
    bytes y es determinista. Un error de mapeo o de serialización no
    devuelve bytes parciales. No hay separador por defecto.
-   **Inspector:** usa primero el parser F4 y luego verifica total,
    cantidad, límite de total y alfabeto sobre valores RAW. Detecta
    mutaciones de importe, total y cantidad; eliminación de R1/R2/R3;
    truncamiento; byte extra; BOM; minúsculas y bytes no ASCII/tabs/CR/LF;
    separador distinto. BNA-10 emite una advertencia no bloqueante por
    cuentas repetidas, sin deduplicar ni reinterpretar CBU.
-   **Privacidad:** fixtures 100 % sintéticos, sin CUIL/CBU/CUIT reales,
    sin PII y sin afirmar aceptación bancaria. No se agregan XLSX ni
    goldens productivos. `check:sensitive` sigue vigente.
-   **Cobertura:** >= 95 % de statements, branches, functions y lines para
    `src/banks/bna/**`; el perfil v2 se cubre con sus tests propios.

## CP-F5-C · fachada run, integración y golden técnico

Pruebas de la fachada `src/run/generacionBna.ts`; no habilitan producción
ni resuelven BNA-1, BNA-2, BNA-6, P-09/P-10 ni BNA-11/P-17:

-   **Perfil y configuración:** v1 sigue válido históricamente pero BNA
    devuelve `CONFIGURACION_INCOMPLETA`; perfil ausente y parámetros
    ausentes tampoco se completan por default. Solo v2 + parámetros
    explícitos pasan a la evaluación BNA.
-   **Conciliación:** sin conciliación, global pendiente, global
    bloqueada, pago sin destino y banco sin registros con global cerrada
    se distinguen con estados estructurados. Una incidencia exclusiva de
    Patagonia no bloquea BNA (D-032); bloqueos BNA distintos de P-09/P-10
    y revisiones BNA sin resolver no generan.
-   **P-09/P-10:** `LIQUIDACION_SIN_MAPEO` ya informado por F2 se
    consume tal cual y produce `MAPEO_NO_RESUELTO`, sin inferir
    descripciones, regex, códigos ni un `ContractStatus` nuevo.
-   **Contrato y política:** la entrada pública solo expone `perfil`,
    `conciliacion` y `parametros`. BNA-1 produce
    `CONTRATO_BNA_BLOQUEADO` con referencia a BNA-1 y sin llamar al
    serializer. La fachada usa siempre la aptitud contractual real y
    `POLITICA_BNA_PRODUCTIVA`; un test con `vi.mock` confinado a
    `tests/**` demuestra que sustituir la aptitud no habilita la
    política: BNA-1, BNA-2, BNA-6, P-09/P-10 y BNA-11/P-17 siguen sin
    resolución y el resultado es `MAPEO_NO_RESUELTO`. Los defaults de
    BNA-2, BNA-6 y BNA-11/P-17 se verifican en la capa BNA.
-   **Pagos:** `PagoBna[]` preserva orden y `SourceRef`; descarta filas
    Patagonia, sin maestro, con CBU inválido, neto no positivo o con
    incidencia bloqueante. No lee XLSX ni reimplementa F2.
-   **Bytes:** ningún error devuelve bytes, Blob ni descarga; un
    `SERIALIZACION_FALLIDA` no llama al inspector y un
    `INSPECCION_BNA_FALLIDA` no devuelve archivo. Mientras BNA-1 siga
    bloqueada, estas ramas y `GENERADO` son inalcanzables desde la API
    pública; se prueban por capas con `vi.mock` de aptitud/política
    exclusivamente bajo `tests/**`, sin abrir un bypass productivo.
-   **Golden:** `tests/fixtures/synthetic/golden/bna-tecnico-sintetico.json`
    es 100 % sintético, con etiqueta **GOLDEN TÉCNICO SINTÉTICO — NO
    HOMOLOGADO POR BANCO NACIÓN**, LF, sin salto final, dos pagos, total
    `84000050` centavos, hex auditable separado por espacios y SHA-256.
    El test compone directamente perfil/mapeo + `serializarBna` +
    `inspeccionarBna` con política sintética de test: **no atraviesa la
    fachada productiva**. Compara byte a byte y verifica la huella; no es
    un archivo aceptado por el banco ni una habilitación productiva.
-   **Privacidad:** no se agregan XLSX, datos reales, CUIL/CBU
    literales ni goldens productivos; `check:sensitive` sigue vigente.
-   **Guardrail:** `src/run/**` solo importa su subárbol, perfil,
    conciliación, **los entry points públicos de BNA**
    (`../banks/bna`, `../banks/bna/index`, `../banks/bna/index.ts`),
    huella del maestro, domain o shared; rechaza internals de BNA
    (`modelo`, `spec`, `mapeo`, `politica`, `serializacion`,
    `inspeccion`) y sus traversals, además de internals de fixed-width,
    Patagonia, UI, exportación, XLSX, React, ExcelJS y builtins. La UI
    sigue sin poder importar `banks/**`; la fachada no está conectada a
    la UI ni a una descarga.
-   **Cobertura:** >= 95 % de statements, branches, functions y lines
    para `src/run/generacionBna.ts`, sin excluir ramas artificialmente.

## Plan de pruebas F7 (CP-F7-0)

F7 no sustituye la homologación por pruebas automatizadas. Los tests
verifican contrato, bytes y regresiones; la aceptación bancaria solo se
acredita con evidencia externa.

-   **CP-F7-0 (docs-only, aprobado):** no agregó ni modificó tests de
    código; `npm run verify` se ejecutó como regresión de que nada cambió.
-   **CP-F7-0-B (aprobado):** tests de perfil v1/v2/v3. v1 da
    `PERFIL_VERSION_INCOMPATIBLE`; v2 conserva su comportamiento exacto; v3
    atraviesa la compuerta y **no** habilita generación por sí solo. Se prueba
    la equivalencia BNA v2/v3, la independencia de `patagonia.numeroEmpresa` y
    que BNA-1 sigue bloqueando.
-   **CP-F7-A (docs-only, ejecutado; pendiente de auditoría):** prepara el
    paquete de consultas y la matriz de trazabilidad. No agrega ni modifica
    tests de código; `npm run verify` se ejecuta como regresión. Las preguntas
    no son respuestas y no cambian estados `B`/`I`/`C`.
-   **CP-F7-B / CP-F7-C:** cada respuesta bancaria que cambie una regla debe
    producir o ajustar tests contractuales (spec, política, validaciones,
    totales) en el mismo checkpoint. Una respuesta que no cambie bytes no
    exige test nuevo, pero sí registro documental.
-   **CP-F7-C0 (docs-only, aprobado):** registra la evidencia Patagonia y la
    matriz corregida. No agrega tests; `npm run verify` se ejecuta como
    regresión. No cambia estados ni genera TXT.
-   **CP-F7-C1 (docs-only, ejecutado; pendiente de auditoría):** consolida
    `docs/04` §3.5 y diseña la compuerta. No agrega ni modifica tests de
    código; `npm run verify` se ejecuta como regresión. El plan de pruebas C2
    queda documentado en `docs/04` §3.5.7.
-   **CP-F7-C2 (previsto):** primero implementa y prueba la compuerta
    `HOMOLOGACION_PATAGONIA_PENDIENTE`; después aplica las `PC-*` aprobadas.
    Debe cubrir:
    -   tabla de verdad de la compuerta, incluido el caso “PAT-1/PAT-2 en `C`
        + autorización pendiente ⇒ bloqueo sin bytes”;
    -   PAT-1: 93 espacios en 104–196 y EMPRESA en 197–200;
    -   PAT-2: `A`, 15, izquierda, espacios a la derecha;
    -   PAT-5: `01`/`97` aceptados; `00`/`99` rechazados; mismo número en R0
        y R1;
    -   PAT-6: mismo número de empresa en R0/R1/R2, sin `2416`/`2614`
        hardcodeados;
    -   PAT-8: `001` aceptado; `004` y códigos no confirmados rechazados;
    -   PAT-10: nombre `ACRE` + convenio del perfil + `.txt`;
    -   PAT-12: alfabeto qwerty; rechazo de Ñ, acentos y signos;
    -   PAT-13: conteos R0/R1 y R1/R2; lote `0000` rechazado;
    -   PAT-15/PAT-16: 8 espacios y ceros cuando no se informa;
    -   PAT-17: `034` en R2 sin tocar `src/reconciliation/**`;
    -   regresión de goldens sin cambios de bytes ni SHA.
-   **CP-F7-C2.0 / C2.1 / C2.2 / C2.3 (ejecutados):** compuerta cerrada por
    construcción, validación de PAT-8, PC-01 y PC-02. C2.2 agrega tests de
    contrato (PAT-1 `CONFIRMADA`, PAT-2 `BLOQUEADA` en ese checkpoint), de spec
    (104–196 = 93 espacios, 197–200 = EMPRESA, registro de 200), de aptitud
    (`ESPACIOS` no bloquea; `CEROS` sí) y de golden (bytes y SHA sin cambios).
    C2.3 agrega tests de contrato (PAT-2 `CONFIRMADA`, `NUMERICA` histórica
    `BLOQUEADA`), de spec (85–99 = 15, `A`/`SPACE_RIGHT`, registro de 200), de
    validación (solo letras `A-Z`/`a-z` y dígitos `0-9`; rechazo de guiones,
    guiones bajos, espacios internos, `Ñ`, acentos, vacío y longitud >15), de
    fachada (rechazo `HIPOTESIS_PAT2_NO_CONFIRMADA` sin bytes; con datos
    válidos, `HOMOLOGACION_PATAGONIA_PENDIENTE`), de origen desde el maestro
    (sin default) y de golden nuevo (1004 bytes y SHA verificado). El golden
    anterior conserva su SHA-256.
-   **CP-F7-D1 / CP-F8-B (composición sintética):** tests propios, sin PII, que verifican que
    D1-A y D1-B consumen el mismo compositor `src/run/composicionHomologacionSintetica.ts`, que la
    API solo admite variantes cerradas y rechaza objetos/argumentos extra, y que ninguna ruta
    productiva recibe la política sintética. Se compara byte a byte compositor ↔ plan D1-B y se
    conservan las huellas previas de D1-A. Un build ESM en memoria verifica que el grafo de
    navegador no contiene `node:*`, `tests/**` ni `scripts/**`. Las pruebas ordinarias del
    compositor no materializan TXT; las pruebas históricas de escritura D1-B usan únicamente un
    directorio temporal descartable.
-   **CP-F8-C (descarga sintética en navegador):** pruebas de preparación BNA/Patagonia, nombres
    controlados, vista previa, confirmación/cancelación, invalidación al cambiar de banco,
    recomposición y SHA-256 inmediatamente antes del Blob. Se compara byte a byte con el compositor
    D1-A/D1-B, se carga una corrida RRHH sintética para demostrar que no influye en los bytes y se
    ejecutan E2E de ambas descargas sobre el build de producción. Un build ESM del panel falla ante
    cualquier `node:*`, `tests/**` o `scripts/**` en el grafo browser. Las compuertas productivas
    continúan en `false`.
-   **F14-E (TXT de prueba desde Excel sintéticos autorizados, D-104):** determinismo del
    escenario `TXT_PATAGONIA_01` y de su registro de huellas; integración Excel → TXT con el
    adaptador XLSX de la UI; decodificador independiente por posiciones de docs/04 §3 (sin
    importar la spec); correspondencia R0 = R1 = Σ R2 y de cada R2 con su fila importada;
    rechazos (Finnegans, maestro o perfil no autorizados, maestro editado, contenido distinto
    bajo una huella copiada, parámetros inválidos, selección faltante, compuerta abierta);
    equivalencia byte a byte con `generarPatagonia` con la compuerta simulada abierta solo en
    el test; guardrail del serializador; E2E de descarga en el build de producción que compara
    el archivo con su manifiesto y verifica que otra nómina no ofrece la acción. Tras la
    revisión R2: filas adulteradas bajo la huella autorizada (importes intercambiados, suma
    conservada, identidad, legajo, banco, descripción), pagos alterados antes del serializador,
    decisiones del operador; carreras de la UI (cambio de corrida o parámetros y desmontaje
    durante la confirmación o la preparación) y manifiesto disponible tras descargar el TXT.
-   **F15-H1 (núcleo de generación técnica, D-106):** correspondencia registro ↔ pago sobre
    bytes para ambos bancos (`tests/integration/correspondenciaRegistroPago.integracion.test.ts`):
    importes, cuentas/CBU, identidades y registros completos intercambiados con el mismo total
    —que el inspector acepta— se rechazan en el campo exacto; lotes múltiples; diagnósticos sin
    valores. Generación técnica (`generacionTecnica.integracion.test.ts`): corridas no
    registradas A y B (la ruta F14-E las rechaza), manifiesto y SHA, nombre de prueba,
    privacidad del manifiesto, corridas inválidas, independencia entre bancos (error de datos de
    un banco; bloqueo global), instantánea obsoleta y compuertas en `false`. Equivalencia byte a
    byte con `generarPatagonia`/`generarBna` (compuertas simuladas abiertas solo en el test) y
    con F14-E (`9e910529…`) (`generacionTecnicaEquivalencia.integracion.test.ts`). Guardrail de
    separación técnica/compuertas (`tests/guardrails/generacionTecnica.test.ts`) y unitarios de
    ramas (`tests/unit/banks/*/correspondencia.test.ts`). Correcciones R3
    (`generacionTecnicaIntegridad.integracion.test.ts`): identificadores sintéticos en campos
    libres no aparecen en manifiesto, archivo ni rechazos; los bytes verificados son los del
    `Blob` entregado aunque se muten copias durante la verificación. Corrección R2 (vigencia):
    cambios de corrida, perfil, parámetros, revisión de la interfaz o desmontaje durante la
    preparación o entre la autorización y la entrega impiden la descarga. Corrección R2 #3
    (hallazgos del maestro): otra lectura con la misma huella de archivo y los mismos
    registros pero otros hallazgos (bloqueantes o no) invalida la preparación en ambos bancos,
    antes o durante la autorización; el manifiesto publica solo su huella. Los golden técnicos
    no cambian.
-   **F15-H2 (descarga técnica general Patagonia, D-106):** panel
    `PanelGeneracionTecnicaPatagonia` con el núcleo real de H1
    (`tests/unit/ui/PanelGeneracionTecnicaPatagonia.test.tsx`): Excel no registrados, confirmación
    obligatoria, TXT + manifiesto con SHA y tamaño coincidentes, descarga única; errores
    bloqueantes y parámetros inválidos; cambios de parámetros, corrida, perfil o hallazgos,
    cancelación y desmontaje durante la preparación o la autorización sin descarga. Guardrails del
    panel (`tests/guardrails/generacionTecnica.test.ts`). E2E desde Excel
    (`tests/e2e/f15-h2-generacion-tecnica-patagonia.spec.ts`): validación independiente de cuentas
    e importes, compatibilidad F14-E (SHA `9e910529…`), compuertas bloqueadas y sin red.
    Correcciones R2 #4: una sola descarga programática por clic (TXT) y manifiesto con clic
    separado (mismo `Blob`); fallas de Web Crypto al preparar o autorizar liberan el panel y
    permiten reintentar a mano; operaciones obsoletas que fallan no cambian el estado.
-   **F15-H3 (descarga técnica general Banco Nación GT200, D-106):** panel común
    `PanelGeneracionTecnica` (extraído de H2; las pruebas y el E2E de H2 pasan sin cambios) y
    envoltorio Nación (`tests/unit/ui/PanelGeneracionTecnicaBna.test.tsx`, núcleo real de H1):
    Excel no registrados, confirmación obligatoria, una descarga por clic y manifiesto separado,
    SHA y tamaño coincidentes, validación independiente de CBU, importe y CUIL por R2
    (`tests/integration/decodificadorBnaIndependiente.ts`, posiciones de §2.2 de docs/04),
    errores bloqueantes, parámetros inválidos, cambios de parámetros (incluidos textos libres),
    corrida, perfil o hallazgos, cancelación, desmontaje, fallas de Web Crypto y del navegador,
    y convivencia con Patagonia. Parámetros Nación evaluados solo con los validadores vigentes
    (`tests/unit/run/parametrosTecnicosBna.test.ts`) y rechazo `PARAMETROS_INVALIDOS`
    equivalente (`tests/integration/generacionTecnica.integracion.test.ts`). E2E desde Excel
    (`tests/e2e/f15-h3-generacion-tecnica-nacion.spec.ts`): escenarios A y B, ambos bancos en la
    misma corrida, compuertas bloqueadas y sin red. Correcciones R2 #5: historial de entregas
    de la sesión en memoria (`tests/unit/ui/PanelEntregasTecnicas.test.tsx`): manifiestos
    disponibles tras desmontar el panel o cambiar de liquidación, sin sobrescribirse (mismo
    banco, mismo nombre o bancos distintos), descarte individual, limpieza explícita, sin TXT ni
    persistencia, operaciones fallidas sin registro; ayudas de parámetros Nación sin posiciones
    del layout. Corrección R2 #6: una confirmación de limpieza abierta antes de un alta o un
    descarte deja de mostrarse y, aun ejecutada, no borra nada (versión del historial). Corrección
    R2 #7: el aviso de limpieza refleja el resultado efectivo (limpiado o rechazado).
-   **F15-H4 (prueba integral, D-106):** `tests/e2e/f15-h4-integral.spec.ts` sobre el build de
    producción con Excel sintéticos no registrados: TXT Nación y Patagonia desde la misma corrida
    con netos cero excluidos, decodificación independiente y correspondencia por registro con el
    origen (CBU/cuenta, importe, CUIL), cantidades, totales, 200 posiciones, CRLF, SHA-256,
    tamaño y nombre contra el manifiesto, manifiestos sin datos personales, recuperación desde el
    historial tras cambiar de liquidación, bloqueante solo en Nación, cancelación, parámetros
    cambiados y falla de Web Crypto en el navegador; compuertas cerradas y sin red. Es validación
    técnica: no acredita aceptación bancaria. Cierre técnico de F15 (01-12-2026): criterios
    técnicos de la Definición de terminado cumplidos; «sin bloqueantes abiertos del banco» y
    «evidencia de homologación» siguen pendientes (informe F15 §10.7).
-   **F16-A (catálogo de mensajes, D-107):** `tests/unit/ui/mensajesIncidencia.test.ts` cubre
    todos los `CodigoIncidencia` y los códigos propios de la vista previa Patagonia: texto
    humano sin código ni valores observados, empleado solo por identidad exacta de fila,
    globales sin empleado, edición solo en campos editables con registro y decisión solo si el
    motor la marcó resoluble.
-   **F16-B (navegación de tres pasos, D-107):** `tests/unit/ui/AppF16B.test.tsx`,
    `PanelProblemas.test.tsx`, `estadoDescarga.test.ts` y `tests/e2e/f16-b-operador.spec.ts`
    (recorrido del operador en el build de producción: error → empleado → «Corregir» →
    conciliar → TXT y manifiestos de ambos bancos → historial al navegar → aviso al salir con
    trabajo). Las pruebas existentes navegan por pasos (`tests/e2e/navegacion.ts`) sin cambiar
    aserciones de bytes, golden, SHA, manifiestos, vigencia, un solo uso ni compuertas.
-   **CP-F7-D2 / CP-F7-E:** no hay test automatizado que pruebe aceptación
    bancaria. La evidencia es el acuse, la respuesta y el hash del archivo
    enviado.

Los goldens técnicos existentes permanecen intactos. Un fixture contractual
confirmado solo se agrega si cumple la política de evidencia (D-091): 100 %
sintético, seguro, con aprobación explícita y `check:sensitive` limpio.

## Privacidad y seguridad

-   Archivos y datos solo en memoria; no persistencia automática, no
    telemetría.
-   Evitar logs de datos personales o importes.
-   `.gitignore`: `*.xlsx`, `*.xls`, `*.txt` en carpetas de datos
    reales; usar fixtures sintéticos versionables en carpeta separada.
-   No usar servicios de IA con datos reales sin autorización expresa;
    compartir estructuras o ejemplos anonimizados.
-   Sin scripts remotos, CDNs, fuentes externas ni endpoints en runtime.
-   XLSX maestro es sensible aunque no haya base de datos: RRHH debe
    restringir acceso, mantener copia de respaldo protegida y controlar
    versiones.
-   Evitar exportar fórmula ejecutable al Excel (CSV/XLSX formula
    injection); escribir entradas de usuarios como texto.
-   La app no certifica titularidad de CBU ni valida que el banco acepte
    el pago; exige doble revisión operativa.
-   Playwright corre sin trazas, capturas ni videos. Ante una falla
    genera `test-results/**/error-context.md` con el árbol de
    accesibilidad de la página (ignorado por git): por eso los e2e usan
    solo datos sintéticos y la UI nunca muestra valores de celdas.
-   La prueba con el Excel real (T10) es local, opcional
    (`T10_FINNEGANS_PATH`), fuera de `npm test`, y solo imprime y compara
    agregados.

## Definición de terminado

`typecheck` + `lint` + `unit` + `e2e` + `build` en verde; validación
independiente de TXT; matriz trazable; sin bloqueantes abiertos del
banco para ese generador; reporte de riesgos y evidencia de homologación
antes de producción.

La parte técnica se ejecuta con `npm run verify`, que incluye
`typecheck`, `lint`, `format:check`, `check:sensitive`, `test:coverage`
(suite Vitest completa), `build`, `check:dist` y `test:e2e`. Los demás
criterios de esta sección se mantienen sin cambios.
