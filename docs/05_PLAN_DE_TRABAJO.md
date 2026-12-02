# 05 · Plan de trabajo por etapas

**Hoja de ruta aprobada (D-028), 14-10-2026.** Prioridad: correctitud,
trazabilidad, conciliación, privacidad, pruebas y homologación, por
encima de la velocidad de implementación.

F1–F4 pueden avanzar aunque existan bloqueos bancarios. Ningún generador
se declara apto para producción hasta resolver sus ambigüedades y
completar la homologación (D-029).

| Fase | Nombre | Depende de bloqueos bancarios |
|---|---|---|
| F0 | Análisis y contratos | No |
| F1 | Base técnica + spike XLSX | No |
| F2 | Dominio, parsers, conciliación y readiness (D-044) | No (PAT-2 solo afecta la validación de un campo; el mapeo de liquidaciones queda vacío) |
| F3 | UI, perfil y parámetros de envío | No |
| F4 | Motor fixed-width genérico | No |
| F5 | Banco Nación | Sí, para habilitar la generación (BNA-1 y demás `I`) |
| F6 | Banco Patagonia | Sí (PAT-1, PAT-2 y demás `I`) |
| F7 | Homologación bancaria | Sí (iniciada en CP-F7-0) |
| F8 | Empaquetado / producción | Sí (requiere F7) |
| F9 | UI de flujo guiado | No |
| F10 | Cobertura de selección bancaria con filas reasignadas | No |
| F11 | Verificación técnica del generador Patagonia | No (documental) |
| F12 | Verificación y correcciones del generador BNA GT200 | Sí, para homologar |
| F13 | Homologación BNA | Sí |
| F14 | Pruebas controladas Patagonia B.2 | Sí, para la prueba de ingesta |

> **Nota (F14-D.7, 30-11-2026).** Las fases F9–F14 se agregan como registro
> retroactivo a partir de commits e informes del repositorio; no tuvieron plan
> previo en este documento. Donde el repositorio no documenta el alcance, se
> indica expresamente.

## F0 · Análisis y contratos — **cerrada documentalmente**

-   Análisis de los PDF BNA y Patagonia y del Excel real de Finnegans
    (solo agregados).
-   Matrices de campos con posición, fuente y estado (docs/04); contrato
    del maestro y reglas de conciliación (docs/03); decisiones y
    preguntas (docs/07).

**Salida:** documentación aprobada por el usuario. No se construyó
código.

## F1 · Base técnica + spike XLSX — **CERRADA: aprobada e integrada en `main` (20-10-2026)**

Rama `f1-base-tecnica` integrada en `main` con merge local (D-043), sin
remoto. T1–T11 aprobados (`docs/spikes/F1_XLSX.md`); ExcelJS aprobado
(D-040); riesgo `uuid` aceptado temporalmente (D-041, R-001); política
de literales con forma de CUIL/CBU (D-042).

-   Repositorio git local, `.gitignore` reforzado, hook de chequeo de
    datos sensibles.
-   React + TS strict + Vite + Tailwind; ESLint, Prettier, Vitest, RTL y
    Playwright.
-   Endurecimiento offline: CSP, prueba de cero requests, almacenamiento
    vacío.
-   Spike XLSX (ExcelJS candidato) con fixtures sintéticos que imitan la
    estructura de Finnegans, y verificación local con el archivo real
    (solo salida agregada).

**Salida:** `verify` en verde; informe del spike y decisión sobre D-007.
Sin lógica de negocio. El plan detallado se aprueba antes de empezar.

## F2 · Dominio, parsers, conciliación y readiness — **CERRADA e integrada en `main` (20-10-2026)**

Plan aprobado con ajustes el 20-10-2026 (D-044 a D-051); corrección final
D-056 y D-057. Rama `f2-dominio-conciliacion` integrada en `main` con
merge local `--no-ff`, sin remoto: merge técnico
`ba7eceda48aa115761327df3d690c8fc20360797`. Informe en
`docs/informes/F2_DOMINIO_CONCILIACION.md`. Siguen abiertos P-03, P-04,
P-05, P-08, P-09, P-10, P-14, P-17, P-18, P-19, P-20, P-21, P-22, P-23 y
P-28, y los riesgos R-001 a R-005 (docs/07 §2.2 y §6); en particular
P-18 (fuente oficial de los DV), P-09/P-10 (mapeo de liquidaciones) y
P-28 (regla 18, documento frente a CUIL, diferida).

-   Dominio: `Cuil` y `Cbu` (DV según D-024; fuente oficial pendiente,
    P-18), `Centavos` (`bigint` con signo, D-045), incidencias con los
    cuatro niveles (D-019) y alcance (D-032), `PayrollLine`,
    `MasterRecord`, `DescripcionLiquidacion` en estado
    `REGLA_PENDIENTE` (D-037), catálogos con fuente.
-   Normalización controlada de lista cerrada (D-046).
-   Parser Finnegans y parser del maestro con incidencias por
    hoja/fila/columna.
-   Plantilla `MAESTRO_CUENTAS_EMPLEADOS.xlsx` vacía y prellenada.
-   Cruce exacto por CUIL, control exacto de legajo, reglas de docs/03 §E
    (D-047, D-048), decisiones del operador como entrada pura,
    `GlobalReconciliationStatus`, `BnaReadiness` y `PatagoniaReadiness`.
-   Herramienta local de análisis de variantes de `Descripcion` (solo
    análisis, D-051).
-   **Checkpoint obligatorio** después del commit 10 (parser del maestro):
    aprobado el 20-10-2026 junto con T-F2-M1 (D-055); las correcciones
    del checkpoint van en un commit correctivo nuevo (D-052 a D-054).
-   **Checkpoint final** de F2 antes del merge a `main`: aprobado el
    20-10-2026; F2 integrada en `main`.

**Fuera de F2:** TXT, `FieldSpec` y layouts bancarios; máximo de importe
por layout (F5/F6); mapeo de liquidaciones; extracción de período/tipo
(P-10); regla 18 (P-28); nombre Patagonia (F6); perfil de empresa,
`CivilDate`, parámetros de envío y UI (F3).

**Salida:** lectura, validación y conciliación de Finnegans y maestro con
fixtures sintéticos; readiness independiente por banco; cero TXT.

## F3 · UI, perfil y parámetros de envío — **CERRADA: aprobada e integrada en `main` (22-10-2026)**

**Cierre:** CP-F3-A/B/C aprobados por auditoría humana; rama
`f3-ui-operativa` integrada a `main` con merge `--no-ff`
(`e125d30435b2628242ebd6a93a59e622e2e20a4d`). Verify completo verde sobre
`main` tras el merge (628 unit+integration / 42 archivos; 23 e2e;
check:sensitive sin hallazgos; check:dist OK). Informe:
`docs/informes/F3_UI_OPERATIVA.md`. Rama `f3-ui-operativa` conservada
(sin borrar). Al cierre de F3, la fase siguiente (F4) aún no había sido
iniciada.

Plan aprobado el 21-10-2026 con decisiones D-058 a D-067 (docs/07). Rama
`f3-ui-operativa` desde `main` (`db79b52`), sin merge. Cumplimiento por
tres checkpoints con STOP obligatorio después de cada uno:

-   **CP-F3-A (T3-0…T3-7, dominio puro, sin UI):** acta documental;
    `CivilDate` canónico `YYYY-MM-DD` (D-044); CUIT de empresa con solo
    validación estructural (DV pendiente, P-18, D-061); CompanyProfile v1
    (`schemaVersion: "1"`, claves desconocidas rechazadas, sin
    migraciones; import por contenido con cualquier nombre de archivo;
    D-059/D-022/P-19 abierto entonces; P-19 se cerró el 26-10-2026), con
    importación y exportación; estado de
    corrida solo en memoria; `MasterRevisionFingerprint` separado de
    `FileFingerprint` (D-062); integración controlada con las decisiones
    del operador según la regla conservadora (D-063); tests y
    guardrails; `verify` verde. **STOP: no continuar automáticamente a
    UI.**
-   **CP-F3-B (T3-8…T3-10, UI base, tras aprobación de CP-F3-A):** carga
    de Finnegans, maestro y perfil; resumen, incidencias y agrupación con
    trazabilidad individual (D-067); decisiones; readiness e invariantes;
    datos sintéticos y e2e. STOP con revisión visual obligatoria.
-   **CP-F3-C (T3-11…T3-15, tras aprobación visual de CP-F3-B):** editor
    UPDATE-only del maestro (D-066) con re-conciliación; exportación del
    maestro nuevo XLSX con fecha/versión en el nombre; pruebas con 300
    filas y medición exploratoria con 5.000; accesibilidad final;
    guardrails finales; informe F3.

Límites de F3 (D-065, D-066, D-067): cero captura de parámetros de envío
de docs/03 §D.2 (se difieren con sus pendientes bancarias;
`CONFIGURACION_INCOMPLETA` es un estado válido y honesto); sin ADD ni
DELETE en el editor; identidad no editable; reporte descargable de
conciliación diferido (D-064, P-17 abierto); **F3 no genera TXT de
ningún banco** y el perfil NO decide destinos.

-   Perfil de empresa: esquema, importación y exportación (D-022, D-059,
    P-19).
-   `CivilDate` (D-044; D-044 pasó la implementación a F3).
-   Regla de extracción de período y tipo de liquidación (D-037, P-10):
    diferida fuera de F3; `LIQUIDACION_SIN_MAPEO` continúa por fila
    (P-29.9), la agrupación visual es presentación.
-   UI del asistente (CP-F3-B/C): carga, incidencias, decisiones del
    operador (asignación de destino, confirmación de revisiones), perfil,
    resumen de conciliación sobre el motor de conciliación de F2. La UI
    no conoce posiciones.
-   Edición temporal del maestro y exportación de una versión nueva.

**Salida:** recorrido completo con datos sintéticos; conciliación
cerrada o bloqueada correctamente según cada caso de docs/06.

## F4 · Motor fixed-width genérico — **COMPLETADA, APROBADA E INTEGRADA EN `main` (26-10-2026)**

Plan v3 aprobado por el humano el 22-10-2026. Contratos congelados por
escrito en docs/02 (D-068 a D-077). Rama `f4-motor-fixed-width` originada
desde `main` (`e7bfff9`). **Frontera definitiva (D-077):** F4 no
implementa ni prueba layouts bancarios reales (eso es F5/F6); usa specs
exclusivamente sintéticas.

Cumplimiento por tres checkpoints con STOP obligatorio después de cada
uno:

-   **CP-F4-A (T4-0, documental):** contratos definitivos del motor en
    docs/02 (FieldSpec/RecordSpec/EstructuraArchivo/FileSpec,
    identificación por discriminadores, parser RAW, round-trip
    R-T1/R-T2/R-T3, `rutaRepeticiones`, aptitud vs capacidad técnica);
    matriz de pruebas de F4 en docs/06; decisiones D-068 a D-077 en
    docs/07; corrección de la frontera en docs/05. **Sin código del
    motor.**
-   **CP-F4-B (T4-1…T4-6, módulo de registro, tras aprobación de
    CP-F4-A):** T4-1 tipos + validador de RecordSpec; T4-2 codec ASCII;
    T4-3 identificación de registros + validación estática (estructura,
    discriminadores); T4-4 `FixedWidthSerializer` de registro; T4-5
    `FixedWidthParser` RAW (independiente); T4-6 round-trip
    R-T1/R-T2/R-T3. Tests de la matriz de docs/06. **STOP.**
-   **CP-F4-C (T4-7…T4-12, archivo e integración, tras aprobación de
    CP-F4-B):** T4-7 serialización de archivo (estructura,
    separadores, trailing); T4-8 parseo de archivo (con
    `rutaRepeticiones`); T4-9 inspector; T4-10 aptitud
    (`hallarBloqueosGeneracion`); T4-11 guardrails (solo `src/shared`)
    y cobertura >= 95 % para `src/banks/fixed-width/**`; T4-12 `verify`
    completo + informe `docs/informes/F4_MOTOR_FIXED_WIDTH.md` + cierre
    documental. **STOP → revisión humana → merge `--no-ff`.**

**Estado final (26-10-2026):** CP-F4-A, CP-F4-B y CP-F4-C completados
en la rama `f4-motor-fixed-width`, con auditoría humana final aprobada.
El motor, sus tests, los guardrails y el umbral de cobertura de
`src/banks/fixed-width/**` están integrados en `verify`; el informe final
está en `docs/informes/F4_MOTOR_FIXED_WIDTH.md`.

-   HEAD F4 aprobado: `7dcdbd83474c7a252e825c9d0205f73e136c4aa3`.
-   Merge `--no-ff` a `main`:
    `ab6f394c9523bee5fc81098a8de9e3b70387e5e4`; integración auditada en
    GitHub.
-   `npm run verify` post-merge: verde.
-   Tests fixed-width: 161 en 11 archivos.
-   Tests de guardrails: 98.
-   Suite total: 833 tests en 53 archivos.
-   Playwright: 23/23.
-   Cobertura fixed-width: statements 99.22 %, branches 95.71 %,
    functions 100 %, lines 99.18 %.

F4 **no implementa layouts bancarios reales**: F5/F6 son responsables de
los layouts bancarios. La aplicación sigue **NO apta para pagos reales**
hasta la homologación; F5 **técnicamente implementada (CP-F5-A/B/C)**,
**NO homologada**.

**Fuera de F4 (D-072, D-073, D-074):** padding `CUSTOM`; DSL de
totales/cantidades/loteo; restricciones de charset bancarias; catálogo
de documentos bancarios; orígenes y trazabilidad documental de campos.

**Salida:** motor probado de forma independiente de los bancos, con
specs sintéticas y un harness de invariantes reutilizable (los layouts
reales de F5/F6 lo aplicarán).

## F5 · Banco Nación — **TÉCNICAMENTE IMPLEMENTADA (CP-F5-A/B/C); NO HOMOLOGADA**

Plan aprobado con correcciones humanas (D-078 a D-085). F5 no toca
Patagonia ni modifica F4. Se ejecuta en tres checkpoints con STOP
obligatorio después de cada uno:

-   **CP-F5-A · Contrato, spec y trazabilidad (completado):**
    documentación D-078…D-085; extensión genérica de trazabilidad
    bancaria; contrato BNA (ids, estados, issues, metadata documental);
    spec de los 47 campos en 3 registros de 200 bytes; `crearSpecBna`
    con hipótesis explícita de separador; `aptitudBna` compatible con
    D-075; contrato documental de perfil v2 congelado (D-079, docs/03
    §C.1); tests de geometría, estados, BNA-1/BNA-9, D-075 y guardrails;
    cobertura >= 95 % para `src/banks/bna/**`. **Sin mapper, sin perfil
    v2 funcional, sin totales, sin serialización productiva, sin
    fachada ni UI.**
-   **CP-F5-B · Perfil v2, mapper y totales (completado y aprobado por
    auditoría humana, 26-10-2026):** contrato y APIs versionadas v1+v2
    sin migración silenciosa; modelo puro `PagoBna`/`ParametrosEnvioBna`/
    `PerfilBna`; política productiva sin resolución para BNA-1, BNA-2,
    BNA-6, P-09/P-10 y BNA-11/P-17; mapper BNA puro y determinista;
    `NETO_EXCEDE_LAYOUT`; totales/cantidades exactos en `Centavos`;
    serialización vía API pública F4 con LF/CRLF y salto final
    explícitos; inspector independiente que relee bytes; rechazo de
    convenio de 5–7 dígitos; sin defaults que resuelvan B/I. No toca UI,
    conciliación, `run`, Patagonia ni F4. Requiere aprobación de
    CP-F5-A y STOP humano antes de CP-F5-C.
-   **CP-F5-C · Integración y salida (completado, corregido tras
    auditoría y aprobado por auditoría humana, 26-10-2026):** fachada
    `src/run/generacionBna.ts` para que la UI no importe `banks/**`;
    composición de la readiness existente (sin una segunda readiness);
    perfil v2 → `PerfilBna` copiando solo los cuatro datos BNA;
    `PagoBna[]` derivado de la conciliación, en orden, con `SourceRef`,
    solo pagos BNA incluidos, positivos, conciliados y con identidad/CBU
    válidos; parámetros de envío explícitos; compuertas de conciliación
    global, registros, bloqueos BNA, revisiones, contrato BNA-1, política
    productiva, serializer e inspector. **La entrada pública expone solo
    `perfil`, `conciliacion` y `parametros`; no admite política, aptitud,
    serializer ni inspector.** La fachada usa siempre
    `aptitudBna(crearSpecBna(parametros))`, `POLITICA_BNA_PRODUCTIVA`,
    `serializarBna` e `inspeccionarBna`; las hipótesis sintéticas quedan
    confinadas a `tests/**` (composición directa de capas técnicas o
    `vi.mock` controlado). Mientras BNA-1 siga bloqueada, `GENERADO`,
    `SERIALIZACION_FALLIDA` e `INSPECCION_BNA_FALLIDA` son inalcanzables
    desde la API pública y se prueban por capas. Unión discriminada de
    resultados con errores estructurados, sin excepciones de flujo
    normal, sin Blob, sin descarga y sin bytes parciales. Golden técnico
    100 % sintético con etiqueta **NO HOMOLOGADO POR BANCO NACIÓN**,
    comparación byte a byte y SHA-256, generado por composición directa
    de las capas técnicas (no por un bypass de la fachada). Guardrail de
    `src/run/**` limitado a los entry points públicos de BNA y umbral
    >= 95 % para la fachada. No toca UI, conciliación, Patagonia ni F4.
    Requiere aprobación de CP-F5-B.

**Reglas de alcance (D-078/D-079/D-084):** BNA-1 sigue `B` y mantiene el
generador deshabilitado. Las `I` no se convierten en `B`. `aptitudBna`
informa por separado las `I` que afectan bytes y las que no; la
homologación sigue pendiente. P-09/P-10 producen
`LIQUIDACION_SIN_MAPEO` **BLOQUEANTE por fila** en conciliación, no un
`ContractStatus` de la spec. El perfil v1 (D-059) no se modifica ni se
migra; BNA F5 queda `CONFIGURACION_INCOMPLETA` hasta un perfil v2
explícito. `sucursalEmpresa` no se agrega como dato estable mientras
BNA-6 siga abierto. Los goldens son 100 % sintéticos y no se declaran
aceptados por el banco; LF/CRLF son hipótesis técnicas sin default.

**Estado final de F5 (26-10-2026):** CP-F5-A, CP-F5-B y CP-F5-C
completados y aprobados por auditoría humana; F5 **cerrada e integrada
en `main`** con merge técnico `--no-ff`
`1ea3b1d8a2ef2ad662cfed5667a7361989a46e12` (padres: `main`
`0e3653252d89ccca2affc379d42bcfa262d3b9d6` y `f5-banco-nacion`
`4803919db30970fa727ba843cd349e64e278b756`). Informe de cierre:
`docs/informes/F5_BANCO_NACION.md`. Verify post-merge verde: 1077 tests
en 65 archivos, 23 e2e, `check:sensitive` sin hallazgos, build y
`check:dist` OK; cobertura de la fachada 100 % en statements, branches,
functions y lines. F5 queda **NO homologada**: BNA-1 sigue `BLOQUEADA`,
la generación productiva devuelve `CONTRATO_BNA_BLOQUEADO`,
BNA-2/BNA-6/BNA-11/P-09/P-10/P-17 y el resto de las preguntas BNA siguen
abiertas, y la aplicación **NO es apta para pagos reales**. El golden es
técnico, sintético y no declarado aceptado por el banco; demuestra
capacidad de las capas inferiores, no habilitación productiva. No hay UI
ni descarga conectadas en este checkpoint. La rama `f5-banco-nacion` se
conserva local y remota.

**Salida esperada de F5:** generador completo salvo campos bloqueados;
marcado PENDIENTE DE HOMOLOGACION. La aplicación sigue **NO apta para
pagos reales** hasta F7.

## F6 · Banco Patagonia — **TÉCNICAMENTE IMPLEMENTADA, CERRADA E INTEGRADA EN `main`; NO HOMOLOGADA**

**CP-F6-A — APROBADO por auditoría humana en `f6-banco-patagonia`
(27-10-2026).** Implementó únicamente contrato, trazabilidad, spec técnica y
aptitud contractual. PAT-1 y PAT-2 siguen `BLOQUEADA`; PAT-17 queda
`INTERPRETACION_PENDIENTE`. La spec exige hipótesis explícitas para PAT-1
(`ESPACIOS`/`CEROS`, geometría 93 y 96 solo documental), PAT-2
(`NUMERICA`/`ALFANUMERICA`) y PAT-14 (`lineSeparator`/`trailingSeparator`), sin
defaults. No se implementó mapper, totales, loteo productivo, serialización,
inspector, fachada run, golden, perfil V3 ni parámetros de envío.

**CP-F6-B — ejecutado y APROBADO por auditoría humana en
`f6-banco-patagonia` (27-10-2026).** Base aprobada inicial:
`b267c7feeae0629932d9eb8ba52a857bf5a2f494`. Correctivo final del mapper:
`b3e3a60f07b6b28f6d6fe42822843b5909552809`, también auditado y aprobado.
Implementó la capa técnica pura de Patagonia B.2 y el perfil V3, sin cerrar
ninguna pregunta bancaria:

-   `CompanyProfileV3` (`src/profile/**`): misma configuración BNA que v2 más
    `patagonia.numeroEmpresa`; v1 y v2 quedan exactamente intactos, sin
    migración, fallback ni defaults; la exportación conserva la versión
    declarada. `numeroEmpresa` se persiste exactamente como 1–4 dígitos ASCII,
    sin relleno ni normalización. `mapeosLiquidacion` sigue vacío y las claves
    desconocidas se rechazan. El único cambio en `src/run/**` es la ampliación
    de tipo de `perfilVersion` a `'3'`.
-   Modelo puro (`modelo.ts`): pagos ya conciliados, dinero `Centavos`/`bigint`,
    sin CBU/CUIL/datos de alta ni decisiones escondidas.
-   Política (`politica.ts`): toda decisión abierta pasa por
    `PoliticaPatagonia`. La política productiva devuelve `SIN_RESOLUCION` para
    P-20, PAT-4, PAT-7/P-09/P-10, PAT-9/P-14, PAT-15 y PAT-16. Las resoluciones
    sintéticas viven solo en `tests/**`.
-   Nombre (`nombre.ts`): aplica únicamente mayúsculas, eliminación de
    acentos/diéresis y Ñ→N; orden, separador, recorte, colapso y truncamiento
    exigen una `DecisionNombrePatagonia` explícita. No hay truncamiento
    silencioso.
-   Validaciones (`validacion.ts`): formas técnicas, catálogos Anexo I/II,
    longitudes de la spec y fechas AAAAMMDD sin `Date` ni calendario. PAT-5
    solo aplica la prohibición PAT-DR de `99`; no impone 1–70 ni decide `00`.
    PAT-7 valida forma de 3 dígitos sin imponer catálogo DR/XL.
-   Totales y loteo (`totales.ts`, `loteo.ts`): límites derivados de la
    geometría, máximos 999 detalles por lote y 9999 lotes, validación técnica
    separada de la estrategia y cobertura por identidad/orden de los mismos
    pagos. No hay estrategia de loteo por default.
-   Mapper (`mapeo.ts`): `EntradaRegistro[]` puro con R0 + (R1 + R2*)+; PAT-4
    solo exige provincia para el tipo documental `004`; PAT-8 usa Anexo I
    PAT-DR; PAT-17 toma el código de banco del dato para R2 y mantiene `034`
    fijo solo en R0. No serializa bytes, no genera TXT, no descarga, no usa
    inspector, golden, UI ni fachada `run`.
-   PAT-1 y PAT-2 siguen `BLOQUEADA`; PAT-17 sigue
    `INTERPRETACION_PENDIENTE`; P-30 y las demás preguntas siguen abiertas.

Verificación de CP-F6-B: `npm run verify` verde con **1263 tests en 78
archivos** y **23 e2e**; `check:sensitive` sin hallazgos y `check:dist` OK.
Patagonia B.2: **133 tests en 11 archivos**; cobertura agregada
`src/banks/patagonia-b2/**` 96,78 % statements / 95,01 % branches / 100 %
functions / 96,75 % lines. En ese momento, CP-F6-C y F7 no estaban iniciados;
la app sigue **NO apta para pagos reales**.

El correctivo `b3e3a60f07b6b28f6d6fe42822843b5909552809` —commit
`fix(f6): preservar ocurrencias de pagos en mapper Patagonia`— fue auditado y
**APROBADO**. Corrigió la deduplicación accidental de ocurrencias cuando el
mismo objeto `PagoPatagonia` aparecía más de una vez; la solución preserva las
ocurrencias por posición/índice. No queda pendiente.

**CP-F6-C — APROBADO por auditoría humana (27-10-2026). HEAD final auditado
de la rama: `5bae56c5369bbd4c28a49a95f041561e19fb47d2`; la ejecución técnica
inicial quedó en `3d689f9338f86993dc15d58a9c508e9786a6015b`.** Conecta la capa
técnica de Patagonia sin homologar el banco ni habilitar pagos reales:

-   `serializacion.ts` compone mapper → `crearSpecPatagoniaB2` →
    `serializarArchivo` de la API pública F4; no duplica fixed-width,
    posiciones, padding ni defaults, no hace I/O y no devuelve bytes parciales
    ante error.
-   `inspeccion.ts` recibe solo bytes y configuración técnica, usa la
    inspección pública F4 y reconstruye cantidades, importes, lotes, EMPRESA y
    envío sin confiar en el mapper ni en los modelos de generación. Las
    interpretaciones pendientes no se convierten en errores.
-   `src/run/generacionPatagonia.ts` acepta exclusivamente `perfil`,
    `conciliacion` y `parametros`; usa siempre la política productiva, la
    aptitud contractual, el serializer y el inspector públicos. No admite
    bypasses por política, aptitud, mapper, spec, callbacks ni opciones
    equivalentes.
-   El perfil debe ser `CompanyProfileV3`; v1/v2 devuelven
    `CONFIGURACION_INCOMPLETA` y solo se copia
    `{ numeroEmpresa: perfil.patagonia.numeroEmpresa }`. La readiness se
    reutiliza con Patagonia como banco evaluado y BNA no configurado/no
    habilitado.
-   Estados cubiertos: configuración incompleta, conciliación ausente/global
    pendiente/global bloqueada, sin registros, bloqueantes/revisiones
    Patagonia, contrato bloqueado, mapeo no resuelto, fallo de serialización,
    fallo de inspección y generado. P-09/P-10 se consumen como
    `LIQUIDACION_SIN_MAPEO`; `tipoLiquidacion()` productivo sigue
    `SIN_RESOLUCION`.
-   Compuerta crítica: con PAT-1/PAT-2 `BLOQUEADA`, una entrada válida devuelve
    `CONTRATO_PATAGONIA_BLOQUEADO` antes de serializar. Por la política
    productiva actual, `GENERADO`, `SERIALIZACION_FALLIDA` e
    `INSPECCION_PATAGONIA_FALLIDA` solo se alcanzan con mocks de test.
-   Golden 100 % sintético en `tests/fixtures/synthetic/golden/`, con 2 pagos,
    2 lotes, PAT-1 `ESPACIOS`, PAT-2 `NUMERICA`, LF sin salto final, total
    `84000050`, 1004 bytes, SHA-256
    `36f55f2a0aee04e944c5347ecde62f6c8722418f8b0bca86ebf1a408848a7ade` y la
    etiqueta `GOLDEN TÉCNICO SINTÉTICO — NO HOMOLOGADO POR BANCO PATAGONIA.`.
    No pasa por la fachada productiva.
-   Guardrail de `run` ampliado solo para las APIs públicas de BNA y Patagonia,
    con tests de internals, traversals y bypasses.

Verificación de CP-F6-C: **1332 tests en 84 archivos** y **23 e2e**;
`npm run verify` verde con typecheck, lint, format, `check:sensitive`, build y
`check:dist`. Cobertura `src/banks/patagonia-b2/**`: **96,98 % statements /
95,22 % branches / 100 % functions / 96,95 % lines**; fachada
`generacionPatagonia.ts`: **97,58 / 96,62 / 100 / 97,50**. CP-F6-C **APROBADO
por auditoría humana**.

**Estado final de F6 (27-10-2026):** CP-F6-A, CP-F6-B y CP-F6-C
**APROBADOS**. F6 **técnicamente implementada, cerrada e integrada en
`main`** con merge `--no-ff`
`d7070ecd638ef96bcc729801fe469080d01631de` (padres:
`927b8b4d3214b680023a8fd884158778b363449a` y
`5bae56c5369bbd4c28a49a95f041561e19fb47d2`; 19 commits de la rama).
Verify post-merge verde: **1332 tests / 84 archivos + 23 e2e**;
`check:sensitive` sin hallazgos (254 archivos), build y `check:dist` OK.
La rama `f6-banco-patagonia` se conserva local y remota. F6 sigue **NO
homologada**: PAT-1/PAT-2 siguen `BLOQUEADA`, PAT-17 sigue
`INTERPRETACION_PENDIENTE`, P-30/P-20 siguen abiertas y PAT-4,
PAT-7/P-09/P-10, PAT-9/P-14, PAT-15 y PAT-16 siguen pendientes. El golden
sigue siendo **GOLDEN TÉCNICO SINTÉTICO — NO HOMOLOGADO POR BANCO
PATAGONIA.**, sin cambios de bytes ni SHA. La aplicación sigue **NO apta para
pagos reales** y F7 no se inicia.

-   Spec B.2 (docs/04 §3) como datos, con trazabilidad documental
    (`origin`/`source`, D-068); loteo; mapper; golden files; inspector.
    Aplica el harness de invariantes de F4 (D-077).
-   Generación deshabilitada mientras PAT-1 y PAT-2 sigan `B`.
-   Nombre Patagonia (docs/03 §F, reglas 15–16) y control de importe
    máximo derivado del layout (9 enteros + 2 decimales, PAT-DR p.9),
    diferidos desde F2 (D-044, D-047). Regla 18 solo si se resuelve P-28.

**Salida:** generador completo salvo campos bloqueados; marcado
PENDIENTE DE HOMOLOGACION.

## F7 · Homologación bancaria — **iniciada (CP-F7-0)**

F5 y F6 siguen **técnicamente cerradas e integradas**, pero **ninguna está
homologada**. La aplicación sigue **NO apta para pagos reales** y F8 no se
inicia.

F7 distingue dos niveles que no deben mezclarse:

-   **Resolución contractual:** un `B`/`I` pasa a regla confirmada con
    evidencia suficiente (documentación bancaria oficial, respuesta escrita
    del banco o decisión humana autorizada). No exige un archivo aceptado por
    cada campo.
-   **Homologación bancaria:** etapa posterior e integral. Un único archivo
    aceptado puede validar muchas reglas a la vez.

Cadena explícita: resolver contrato **≠** generar archivo **≠** inspeccionar
**≠** enviar **≠** archivo aceptado **≠** banco homologado **≠** autorización
interna para producción.

| Checkpoint | Alcance | Estado |
|---|---|---|
| **CP-F7-0** | Saneamiento y decisiones internas: arquitectura v2/v3, separación contrato/homologación, política de evidencia y datos, diseño del harness, readiness y checkpoints | **Ejecutado y aprobado** (auditoría humana) |
| **CP-F7-0-B** | Implementación de G-1: BNA admite v2 y v3; motivo de versión incompatible; tests v1/v2/v3 | **Aprobado** (auditoría humana) |
| **CP-F7-A** | Paquete de consultas BNA y Patagonia + matriz de trazabilidad pregunta ↔ BNA/PAT/P | **Ejecutado**; pendiente de auditoría humana; STOP antes de enviar |
| **CP-F7-B** | Incorporación de respuestas BNA | No iniciado; requiere respuestas reales |
| **CP-F7-C** | Incorporación de respuestas Patagonia | Reemplazado por C0–C3; PAT-17 no autoriza tocar conciliación |
| **CP-F7-C0** | Registro documental de respuestas Patagonia, evidencia y matriz corregida | **Completado** (aprobado por auditoría humana) |
| **CP-F7-C1** | Consolidación documental: contrato, propuestas `PC-*`, contradicciones, diseño de compuerta y plan C2 | **Completado**; pendiente de auditoría humana |
| **CP-F7-C2.0** | Compuerta de autorización productiva cerrada por construcción (`HOMOLOGACION_PATAGONIA_PENDIENTE`) | **Completado** |
| **CP-F7-C2.1** | Validación de PAT-8 en el flujo (solo `001`) y guardrail del serializador de bajo nivel | **Completado** |
| **CP-F7-C2.2** | Aplicación de PC-01: PAT-1 `ESPACIOS`, 93 posiciones (104–196) | **Completado**; pendiente de auditoría humana |
| **CP-F7-C2.3** | Aplicación de PC-02: PAT-2 `ALFANUMERICA`, 15 posiciones (85–99), alfabeto `A-Z`/`a-z`/`0-9` | **Completado**; pendiente de auditoría humana |
| **CP-F7-C2.4** | Continuación de la corrección contractual (`PC-*` restantes) y cierre de C2 | Pendiente; no iniciado |
| **CP-F7-C3** | Verificación y cierre técnico Patagonia | No iniciado |
| **CP-F7-D1** | Harness sintético en memoria (D1-A) y materialización local controlada (D1-B) | **Completado técnicamente**; CP-F8-B comparte el compositor browser-safe |
| **CP-F7-D2** | Envío controlado | No iniciado; acto humano |
| **CP-F7-E** | Evidencia de aceptación/rechazo, iteraciones y cierre | No iniciado; requiere evidencia bancaria real |

CP-F7-0 fue **docs-only**: no modificó `src/**`, `tests/**`, `references/**`
ni `docs/04`, no cambió estados `B`/`I`/`C`, no contactó bancos y no generó
archivos bancarios. CP-F7-0-B implementó D-089 en `src/run/generacionBna.ts`
y sus tests: BNA acepta v2 y v3, v1 da `PERFIL_VERSION_INCOMPATIBLE` y la
sección Patagonia no se lee; fue **aprobado** por auditoría humana. CP-F7-A
preparó el paquete de consultas y la matriz de trazabilidad en
`docs/informes/F7_CONSULTAS_BANCARIAS.md`; está **ejecutado y pendiente de
auditoría humana**. Ninguna consulta fue enviada. CP-F7-C0 **registró y
clasificó** las respuestas Patagonia y fue aprobado por auditoría humana.
CP-F7-C1 **consolidó** esa evidencia en `docs/04` §3.5, con la matriz final
PAT-1…PAT-17, las propuestas `PC-01`…`PC-17`, las contradicciones, el diseño de
la compuerta `HOMOLOGACION_PATAGONIA_PENDIENTE` y el plan de pruebas C2; está
**completado y pendiente de auditoría humana**. C1 no aplicó estados, no tocó
`src/**`, `tests/**`, `main`, goldens ni `references/**` y no generó TXT.
CP-F7-C2.0 **implementó** la compuerta cerrada por construcción; C2.1 **validó**
PAT-8 en el flujo (solo `001`) y agregó el guardrail del serializador; C2.2
**aplicó** PC-01 (PAT-1 `ESPACIOS`, 93 posiciones) y C2.3 **aplicó** PC-02
(PAT-2 `ALFANUMERICA`, 15 posiciones y alfabeto `A-Z`/`a-z`/`0-9`). Con C2.3 no
quedan issues `BLOQUEADA`, pero la fachada sigue devolviendo
`HOMOLOGACION_PATAGONIA_PENDIENTE` sin bytes. **C2.4 no se inició**: resta la
corrección de las `PC-*` pendientes y el cierre de C2. El detalle operativo vive
en `docs/informes/F7_HOMOLOGACION.md`.

**Salida de F7:** aceptación documentada de cada banco, con evidencia
registrada y autorización interna. Sin ambas, no hay habilitación productiva.

## F8 · Empaquetado / producción

| Checkpoint | Alcance | Estado |
|---|---|---|
| **CP-F8-B** | Compositor sintético cerrado y browser-safe compartido por D1-A/D1-B | **Completado**; pendiente de auditoría independiente |
| **CP-F8-C** | Panel React para vista previa y descarga exclusivamente sintética, independiente de la corrida RRHH | **Completado técnicamente**; pendiente de auditoría independiente |

-   E2E final, accesibilidad, robustez, rendimiento con 150–300
    empleados (y 10× como margen).
-   Manual de RRHH, instructivo de respaldo del maestro y del perfil,
    checklist de doble control.
-   Empaquetado según P-08: Tauri 2 o HTML único autocontenido.

**Salida:** release candidata; **producción solo con aprobación
bancaria e interna**.

## F9 · UI de flujo guiado — **integrada en `main` (PR #1, merge `221f8d4`, 12-11-2026)**

Rama `f9-ui-flujo-guiado`. Commit principal `4b23e69` (11-11-2026): modernización
del flujo guiado y correcciones funcionales. Sin informe propio en `docs/informes/`.

## F10 · Cobertura de selección bancaria — **integrada en `main` (PR #1)**

F10-B, commit `1db8e3f` (11-11-2026) en la rama `f9-ui-flujo-guiado`: resuelve la
cobertura de la selección bancaria para empleados reasignados. Sin informe propio.

## F11 · Verificación técnica del generador Patagonia — **cerrada; integrada en `main` (PR #1)**

Verificación documental sin cambios de código (commit `c52f2e2`). Informe:
`docs/informes/F11_VERIFICACION_GENERADOR_PATAGONIA.md` (11-11-2026). No homologa.

## F12 · Generador BNA GT200 — **verificado y corregido (F12-B); integrado en `main` (PR #1); NO HOMOLOGADO**

Verificación (`d1d6f53`) y correcciones C-1 a C-5 (`8cf3526`). Informes:
`docs/informes/F12_VERIFICACION_GENERADOR_BNA_GT200.md`,
`docs/informes/F12_MATRIZ_RESOLUCION_BNA_GT200.md` y
`docs/homologacion/BNA_REQUISITOS_PARA_HOMOLOGACION.md` (12-11-2026).

## F13 · Homologación BNA — **estado no documentado en el repositorio**

La rama `f13-homologacion-bna` apunta a `221f8d4` (igual que `main`) y no tiene
commits propios ni informe en `docs/informes/`. `AGENTS.md` menciona paquetes
sintéticos externos `../PAQUETE_F13_*` (rutas protegidas). Alcance y resultado:
pendientes de confirmar con el usuario.

## F14 · Pruebas controladas Patagonia B.2 — **en curso en `f14-pruebas-controladas-patagonia`; NO HOMOLOGADA**

Desde `main` `221f8d4`. Implementados y con commit: F14-A vista previa de solo
lectura, F14-B diagnóstico de nombres, F14-C/C.1/C.2 nombre bancario alternativo,
simulación y abreviación, F14-D.1 a D.4 parámetros de envío, evaluación, concepto R1
y formato físico, y F14-D.6 paquete sintético PAT-14 (`87eb7d4`). F14-D.5 fue una
auditoría de solo lectura. F14-D.7 prepara la documentación de la primera prueba de
ingesta (`docs/homologacion/PATAGONIA_REQUISITOS_PARA_HOMOLOGACION.md`). Detalle y
estado vigente: `docs/informes/F14_PRUEBAS_CONTROLADAS_PATAGONIA.md`. Las compuertas
productivas siguen en `false`.

## F15 · Generación técnica general de TXT (BNA GT200 y Patagonia B.2) — **cierre técnico local en `f15-generacion-tecnica-general` (01-12-2026), sin integrar a `main`; NO HOMOLOGADA** (D-106)

Rama creada desde `1938825` (HEAD local de `f14-pruebas-controladas-patagonia`): **depende
de los commits de F14 no integrados en `main`**. Objetivo: desde cualquier par de Excel
compatibles, generar, inspeccionar y descargar el TXT de cada banco y su manifiesto cuando
la corrida cumple sus validaciones, reutilizando conciliación, selección, fachadas, motor
fixed-width, serializadores e inspectores existentes. La aplicación no ejecuta pagos ni
abre las compuertas productivas; cada archivo queda **pendiente de homologación**.

| Hito | Alcance | Riesgo | Criterio de salida |
|---|---|---|---|
| H0 | D-106, fase e hitos, inventario de dependencias de compuertas, corrección BNA-1, pendientes bancarios. Solo documentación | R2 documental | Revisión del usuario; `/codex:review` ejecutada (R2 1 de 3, dos P2 corregidos); correcciones incluidas en la revisión adversarial de H1 |
| H1 | Núcleo compartido de generación técnica (control separado de las compuertas), manifiesto común, correspondencia registro↔pago sobre bytes, instantánea inmutable y vigencia. **Cerrado localmente (01-12-2026), condicionado:** la corrección del P2 de la R2 #3 se revisa en la R2 #4 junto con H2 (informe F15 §7.10) | R3 | Tests de equivalencia byte a byte, intercambio de importes con igual total, datos obsoletos, compuertas en `false`; `npm run verify`; `/codex:adversarial-review` (R3 1 de 1) y `/codex:review` (R2 #2 y #3) |
| H2 | Descarga general Patagonia desde cualquier Excel compatible; F14-E como regresión; escenario sintético nuevo. **Cerrado localmente (01-12-2026):** correcciones de la R2 #4 en `d8118c0`, revisadas en la R2 #5; cadena de revisión completa hasta la R2 #8 sin hallazgos (informe F15 §9.13) | R2 | Integración, integridad, descarga, negativos y E2E desde Excel; `npm run verify`; `/codex:review` |
| H3 | Parámetros, vista previa y descarga general BNA con el mismo núcleo; escenario sintético. **Cerrado localmente (01-12-2026):** `ef99bc3` y correcciones de las R2 #5–#7 revisadas en la R2 #8 sin hallazgos; homologación pendiente (informe F15 §9.13) | R2 | Ídem H2 para BNA; independencia entre bancos; `/codex:review` |
| H4 | Correcciones, pruebas finales, docs/06, informe y cierre. **Cerrado localmente (01-12-2026):** E2E integral de ambos bancos aprobado, ayudas Patagonia sin offsets, rótulo de exclusiones; R1, sin auditoría Codex adicional (informe F15 §10) | según cambios | `npm run verify`; cobertura de correcciones a decidir antes de H2 (no queda R2 reservada) |

Cupo Codex de F15: ≤ 3 R2 y ≤ 1 R3 (D-106), sin trasladar cupos de F14 ni aplicar D-105.
Ampliado el 01-12-2026 por autorización expresa del responsable a ≤ 5, ≤ 7 y ≤ 8 R2 (R3
sigue ≤ 1; no retroactivo, solo F15; D-106). Usadas: R2 8 de 8, R3 1 de 1.
Detalle y estado vigente: `docs/informes/F15_GENERACION_TECNICA_GENERAL.md`.

## F16 · UX operativa — **cerrada localmente en `f16-ux-operativa` (desde `9812093`; cierre 02-12-2026); sin integrar a `main`** (D-107)

Objetivo: simplificar el uso operativo (Cargar → Revisar y corregir → Descargar), con errores
comprensibles y corregibles desde la aplicación, conciliación automática tras corregir y
protección ante recargas, **sin modificar el motor bancario** de F15.

| Etapa | Alcance | Riesgo | Criterio de salida |
|---|---|---|---|
| A | Catálogo centralizado de mensajes de incidencia y destinos de corrección. **Cerrado localmente (`f5facbc`)** | R1 | Pruebas de todos los códigos y destinos; `npm run verify` |
| B | Navegación de tres pasos, tarjeta por banco, avisos deduplicados, detalles plegables, confirmación antes de descartar trabajo, aviso de salida. **Cerrado localmente (commit de cierre de F16-B); R2 #1–#5 con hallazgos corregidos y auditoría propia; las correcciones de R2 #4, la auditoría y R2 #5 tienen pruebas satisfactorias pero no revisión independiente** | R1/R2 | E2E adaptados sin pérdida de aserciones; `npm run verify`; `/codex:review` |
| C | Corrección directa desde la incidencia, conciliación automática con ticket, ficha por `SourceRef`, confirmación solo con el resultado nuevo. **Cerrado localmente (02-12-2026)** | R2 | Pruebas de carrera, reubicación e invalidación de TXT; `npm run verify`; `/codex:review` |
| D | Archivo de avance sin datos personales. **Cerrado localmente por decisión del responsable (02-12-2026); R3 hecha y hallazgos corregidos; correcciones posteriores sin revisión independiente** | R3 | Decisión documentada; `/codex:adversarial-review` |
| E | Pruebas de operador Excel → corrección → TXT y manifiestos de ambos bancos, avance y recuperación. **Cerrado localmente (02-12-2026)** | R1 | `npm run verify` |

Cupo Codex de F16: ≤ 3 R2 y ≤ 1 R3 (D-107); **ampliado a ≤ 5 y luego a ≤ 7 R2** el 01-12-2026 por autorización expresa del responsable (R3 sigue ≤ 1; solo F16, no retroactivo). Usadas: 5 R2 (R2 #1: cinco P2; R2 #2: dos P2 y un P3; R2 #3: dos P2 y dos P3; R2 #4: dos P2 y un P3; R2 #5: dos P2 y un P3; todos corregidos) y 1 R3 (F16-C/D/E: un HIGH y dos MEDIUM, corregidos). Disponibles: 2 R2, 0 R3 (informe F16 §4.12 y §6.3).
**En pausa desde el 02-12-2026** a la espera de las respuestas de BNA y Banco Patagonia sobre los TXT técnicos enviados (Patagonia incluye la abreviación automática D-108); pagos reales no homologados.
Detalle y estado vigente: `docs/informes/F16_UX_OPERATIVA.md`.

## Ritmo de trabajo

Una fase por vez; plan detallado aprobado antes de cada fase; commits
pequeños; revisión humana de documentación y código; sin agentes
concurrentes editando la misma rama. Si se paraleliza, ramas/worktrees
aislados y revisión de integración.
