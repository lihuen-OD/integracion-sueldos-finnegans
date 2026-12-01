# F15 — Generación técnica general de TXT (BNA GT200 y Patagonia B.2)

**Fecha:** 01-12-2026 (H0).
**Rama:** `f15-generacion-tecnica-general`.
**Base:** `1938825` (HEAD local de `f14-pruebas-controladas-patagonia`, F14-E). F15
**depende de los commits de F14 no integrados en `main`**.
**Decisión:** D-106 (docs/07).

> Este informe **no homologa** ningún banco, **no autoriza producción** y **no** abre las
> compuertas `produccionPatagoniaHabilitada()` ni `produccionBnaHabilitada()`, que siguen
> devolviendo `false` por construcción. No contiene datos de empleados, importes, CUIL,
> cuentas ni nombres reales.

---

## Estado vigente

Resumen para retomar (actualizado 01-12-2026).

- **H0 cerrado** con commit local `7e60ce6` (documental; R2 1 de 3 usada, dos P2 corregidos).
- **H1 cerrado localmente** (R3, núcleo de generación técnica, §7; commit `f205777`, §7.10).
  Revisiones: adversarial R3 (1 de 1; HIGH y MEDIUM corregidos, §7.7), R2 #2 (P2 de vigencia,
  §7.8) y R2 #3 (P2 de `maestro.hallazgos`, §7.9); esa última corrección quedó dentro de la
  R2 #4 (`--base 7e60ce6`), que no encontró defectos en H1 (§8.8). Cambio posterior en H3:
  rechazo `PARAMETROS_INVALIDOS` para BNA, revisado en la R2 #5 sin hallazgos sobre él.
- **H2 y H3 cerrados localmente** (R2; §8 y §9; cierre técnico local, §9.13): H2 Patagonia
  (`054bbb0`, correcciones R2 #4 en `d8118c0`), H3 Banco Nación GT200 (`ef99bc3`) y las
  correcciones de las R2 #5, #6 y #7 en el commit de cierre (§9.13). La **R2 #8**
  (`/codex:review --scope working-tree`) terminó **sin hallazgos** sobre esas correcciones
  acumuladas. Las revisiones Codex son estáticas (no ejecutan pruebas) y no implican
  aceptación bancaria. **Homologación bancaria pendiente.**
- **H4 cerrado localmente** (pruebas integrales y cierre técnico, §10): E2E integral de ambos
  bancos aprobado; ayudas Patagonia sin offsets B.2; rótulo de exclusiones aclarado. Cambios
  de código solo de texto (R1): sin auditoría Codex adicional según las reglas vigentes,
  decisión del responsable (§10.7).
- **F15: cierre técnico local (01-12-2026, §10.7).** H1–H4 completados técnicamente; generación
  técnica disponible para ambos bancos con compuertas productivas cerradas. **No homologado:**
  sin aceptación bancaria ni autorización de presentación. Sin integrar a `main` (requiere
  autorización expresa).
- **Compuertas productivas:** ambas en `false`; D-106 prohíbe modificarlas o reutilizarlas
  con otro significado (§2).
- **Revisión de H0:** `/codex:review --scope working-tree` ejecutada por el usuario (R2 1 de 3):
  dos P2 documentales en docs/04 (§7 punto 1 y §2.2 campos 9–11 de R2 BNA), **corregidas**
  (§6.1). Sus correcciones entraron en el diff de la revisión adversarial de H1, cuyos dos
  hallazgos no se refieren a la documentación de H0.
- **Cupo Codex de F15:** ampliado a **5**, luego a **7** y luego a **8 R2** por autorización
  expresa del responsable (01-12-2026, D-106, §5). R2 **8 de 8** usadas (H0; correcciones R3 de H1;
  corrección final de H1; H1+H2; correcciones de H2 + H3; correcciones de la R2 #5;
  corrección de la R2 #6; correcciones acumuladas de las R2 #5–#7), **0** disponibles; adversarial R3
  **1 de 1** usada (H1). Distribución en §5.
- **Pendientes bancarios:** §3 (sin cambios de estado en H0, salvo la corrección documental
  de BNA-1, que ya era `CONFIRMADA` en el código desde F12-B).

---

## 1. Alcance y conceptos

F15 completa el circuito Excel → TXT descargable para ambos bancos desde **cualquier**
corrida válida, sin lista cerrada de huellas (D-106). Se mantienen separados:

| Concepto | Qué es | Dónde ocurre | Estado en F15 |
|---|---|---|---|
| Generación técnica | Construir el TXT desde una corrida válida, inspeccionarlo y emitir su manifiesto | Finnegans Haberes | Objetivo de H1–H3 |
| Homologación bancaria | El banco acepta el archivo y sus reglas | Banco | Pendiente (§3); fuera del alcance de código |
| Presentación operativa | Subir el archivo, autorizar y ejecutar pagos | Plataforma del banco, acto humano | Fuera de la aplicación |

Lo que ya existe y se reutiliza (auditoría inicial, verificado por lectura de código):
conciliación y readiness; selección explícita de liquidación (Patagonia C5-A/C5-B) y de
identificador de haberes (BNA-B1/B2); fachadas `generarPatagonia` y `generarBna` con
cobertura, mapeo, serialización e inspección; motor fixed-width; vista previa y parámetros
de Patagonia; panel y manifiesto de F14-E (limitados al escenario cerrado).

Lo que falta: camino general sin huellas registradas; manifiesto común; correspondencia
registro↔pago sobre bytes en tiempo de ejecución (hoy los inspectores verifican totales
declarados contra calculados, no cada registro contra su pago); parámetros, vista previa,
preparación y descarga de BNA en la interfaz; panel de preparación y descarga común a los
dos bancos.

## 2. Inventario de dependencias de las compuertas productivas

Requisito de D-106 antes de definir el control separado de H1.

| Ubicación | Uso | Sentido de la dependencia |
|---|---|---|
| `src/banks/patagonia-b2/autorizacion.ts`, `src/banks/bna/autorizacion.ts` | Definición; siempre `false` | — |
| `src/banks/*/index.ts` | Reexportación | — |
| `src/run/generacionPatagonia.ts` (evaluación técnica y `generarPatagonia`) | `autorizadoParaGenerar`; sin compuerta devuelve `HOMOLOGACION_PATAGONIA_PENDIENTE` sin bytes | Exige compuerta **abierta** para generar |
| `src/run/generacionBna.ts` (`generarBna`) | Sin compuerta devuelve `HOMOLOGACION_BNA_PENDIENTE` sin bytes | Exige compuerta **abierta** para generar |
| `src/run/composicionHomologacionSintetica.ts` (F8) | Rechaza si alguna compuerta está abierta | Exige compuerta **cerrada** |
| `src/run/txtSinteticoCorridaPatagonia.ts` (F14-E) | Rechaza si la compuerta está abierta (antes, durante y al devolver) | Exige compuerta **cerrada** |
| `vistaPreviaPatagonia.ts`, `parametrosEnvioPatagonia.ts`, `escenariosSinteticosAutorizados.ts` | Solo comentarios: no consultan la compuerta | — |
| 29 archivos de `tests/` | Afirman `false`, ramas sin bytes o simulan la compuerta abierta dentro del test (p. ej. equivalencia F14-E, ramas técnicas BNA/Patagonia) | Regresión |

**Consecuencia para H1:** abrir o redefinir las compuertas rompería a la vez la semántica
de `generar*` (producción) y las rutas sintéticas que exigen la compuerta cerrada. Por eso
la generación técnica necesita un control propio, que no consulte las compuertas para
habilitarse, y pruebas de regresión que fijen: compuertas en `false`, `generar*` sigue sin
bytes, F8 y F14-E sin cambios, y bytes de la ruta técnica idénticos a los del núcleo que
hoy usa `generar*` con la compuerta simulada abierta en test.

## 3. Pendientes bancarios (sin cambios de reglas)

Estados tomados de docs/04 §6 y de los documentos de homologación; H0 no resuelve ninguno.

### 3.1 Banco Patagonia B.2

| ID | Tema | Estado vigente | Qué falta |
|---|---|---|---|
| PAT-6 | Número de empresa = convenio | Equivalencia respondida por el banco; `I` | **Valor real** de la empresa (dato de la empresa, no del banco) |
| PAT-7 | Catálogo Anexo III (tipo de liquidación) | `I`; catálogo provisional D-095 | Confirmación del catálogo vigente |
| PAT-8 | Tipo de documento | `001` confirmado; `004`/extranjero `I` | Comportamiento de `004` y documentos extranjeros |
| PAT-9 | Apellido y nombre | `I` parcial; alfabeto confirmado; sin abreviación automática | Obligatoriedad (contradicción verde vs `a`) |
| PAT-10 | Nombre de archivo | `I`; regla conocida `ACRE` + convenio `.txt` | Cierre; en F15 se usa nombre de prueba (D-106) |
| PAT-12 | Caracteres del concepto | `I` parcial (PC-12) | Texto libre vs catálogo; ejemplo `HAB.05/00` contradictorio |
| PAT-14 | Encoding y fin de línea | `I`; hipótesis CRLF + CRLF final (D-101) | Confirmación por ingesta |
| PAT-17 | Código de banco del R2 / corresponsal | `I`; PC-17 no aplicada; D-086 congelada | Decisión sobre `034` y fecha diferida |
| — | Canal, acuse, entorno de prueba, aceptación de datos | Sin definir (P-21) | Gestión con el banco |

### 3.2 Banco Nación GT200

| ID | Tema | Estado vigente | Qué falta |
|---|---|---|---|
| BNA-1 | Tipo de documento | `CONFIRMADA` por diseño documental (F12-B C-4); corrección documental H0 | Aceptación en homologación; caso sin CUIL fuera de alcance |
| BNA-2 | CBU del beneficiario en R2 | `I` | Aceptación en homologación |
| BNA-5 | Convenio | `I`; 4 y 8 dígitos documentados | Consulta solo si el convenio real tiene 5–7 dígitos (P-23) |
| BNA-6 | Entidad/sucursal desde CBU | `I` | Aceptación en homologación |
| BNA-7 | Fecha de compensación | `I`; la informa el operador | Calendario de feriados (decisión interna) |
| BNA-8 | Alfabeto | `I`; se rechaza lo que no sea `A–Z`, `0–9`, espacio | Aceptación en homologación |
| BNA-9 | Fin de línea | `I`; hipótesis CRLF + salto final | Confirmación por ingesta |
| BNA-10 | Mismo CBU repetido | `I`; advertencia no bloqueante | Decisión interna |
| BNA-11 / P-17 | Campos libres | `I`; política provisional (D-106 punto 4) | Decisión formal o evidencia bancaria |
| — | Convenio real, canal y contacto | P-23, P-21 | Datos de la empresa |

Un TXT sintético generado correctamente **no** es aprobación bancaria. Ningún archivo de
F15 se declara homologado.

## 4. Riesgo de cada hito

| Hito | Riesgo | Motivo |
|---|---|---|
| H0 | R2 documental | Registra una decisión en docs/07 y corrige texto de docs/04; no cambia contratos de bytes, compuertas ni código |
| H1 | R3 | Habilita un camino nuevo que produce bytes descargables desde cualquier corrida, separado de las compuertas |
| H2 | R2 | Interfaz y fachada Patagonia sobre el núcleo de H1 |
| H3 | R2 | Interfaz y fachada BNA sobre el núcleo de H1 |
| H4 | Según cambios | Correcciones, documentación y cierre |

## 5. Metodología Codex

- F15 es una fase nueva por alcance (generación general para dos bancos, interfaz BNA),
  con rama, informe y decisión propios (D-106). Su cupo es ≤ 3 R2 y ≤ 1 R3 adversarial;
  **no** hereda ni reutiliza cupos de F14 ni la excepción D-105.
- Uso y reserva: R2 1 de 3 usada en H0 (01-12-2026, dos P2 corregidos). Adversarial R3
  sobre H1 (alcance: diff acumulado desde `1938825`, que incluye H0 y sus correcciones); R2
  sobre H2; R2 sobre H3. **No queda R2 reservada para correcciones:** antes de iniciar H2 se
  decide cómo cubrirlas (por ejemplo, una sola R2 sobre H2+H3 y la restante para
  correcciones). Cada revisión cubre el diff acumulado desde la
  anterior, de modo que las correcciones de una revisión quedan dentro de la siguiente.
- **Ampliación del cupo R2 (01-12-2026, autorización expresa del responsable; D-106):**
  máximo de F15 **5 R2** (antes 3); usadas 2, disponibles 3; R3 adversarial 1 de 1, sin
  cambios. *Justificación técnica:* F15 incorpora generación técnica general de archivos
  bancarios para BNA y Patagonia con controles críticos de integridad y privacidad; las
  revisiones ya detectaron defectos reales (§6.1, §7.7, §7.8) y el cupo inicial no alcanzaba
  para revisar las correcciones antes de cerrar cada hito. *Distribución prevista:* R2 #3
  corrección final de H1 (§7.8); R2 #4 H2 Patagonia; R2 #5 H3 Nación. Es una ampliación
  explícita para el alcance real de F15 (excepción prevista en la regla global de cupos),
  fijada antes de consumir revisiones adicionales: **no** reinicia cupos, **no** es
  retroactiva y **no** se aplica a otras fases ni proyectos. Los demás controles de
  `AGENTS.md` §Política Codex no cambian.
- **Segunda ampliación del cupo R2 (01-12-2026, autorización expresa del responsable, tras la
  R2 #5 y antes de consumir revisiones adicionales; D-106):** máximo de F15 **7 R2** (antes 5);
  usadas 5, disponibles 2; R3 adversarial 1 de 1, sin cambios. *Justificación técnica:* la
  R2 #5 detectó un defecto de integridad y recuperabilidad (pérdida de manifiestos de TXT ya
  entregados) y un desvío de la regla de capas (posiciones GT200 en React), cuyas correcciones
  deben revisarse antes de cerrar H3. Solo F15: no reinicia el contador, no es retroactiva y no
  altera la política global.
- **Tercera ampliación del cupo R2 (01-12-2026, autorización expresa del responsable, tras la
  R2 #7 y antes de consumir revisiones adicionales; D-106):** máximo de F15 **8 R2** (antes 7);
  usadas 7, disponible 1; R3 adversarial 1 de 1, sin cambios. *Justificación técnica:* la
  R2 #7 encontró un P3 por el que la interfaz podía informar que se había limpiado el historial
  de entregas aunque la limpieza hubiera sido rechazada; la corrección se implementó y se
  reprodujo con pruebas que fallaban antes y pasan después, y requiere revisión independiente
  antes de cerrar H2 y H3 (§9.11). Solo F15: no reinicia el contador, no es retroactiva y no
  altera la política global.
- Si una corrección queda sin revisión por falta de cupo, se detiene el trabajo y se
  informa; no se aplica una excepción por analogía.
- Antes de cada revisión: working tree sin archivos ajenos, `git diff --name-only` sin
  rutas prohibidas y `npm run check:sensitive` sin hallazgos (`AGENTS.md` §Política Codex).
- Los comandos los ejecuta el usuario.

## 6. H0 — cambios realizados (01-12-2026)

- docs/07: D-106; P-05 actualizada; fila en §5.
- docs/05: fase F15 con hitos H0–H4.
- docs/04: BNA-1 `B` → `C` por diseño documental en §2.2 (campo 10), §6.1, §7 (tabla y
  punto 1), con referencia a F12-B C-4 (`8cf3526`) y a
  `docs/informes/F12_MATRIZ_RESOLUCION_BNA_GT200.md` §BNA-1; §7 punto 4 (tres conceptos,
  nombres de prueba, CRLF provisional); fecha de actualización.
- docs/02 y docs/06: nota de vigencia de BNA-1 junto a las descripciones de estado de F5.
  Los registros históricos de checkpoints (docs/05 F5, docs/06 CP-F5-C y CP-F7-0-B) no se
  reescriben: describen el estado de su fecha.
- `AGENTS.md`: fila «Retomar F15» en el mapa de documentación.
- Este informe.

Sin cambios de código, tests, golden, fixtures, contratos de bytes ni compuertas.

### 6.1 Correcciones de la revisión Codex R2 de H0 (01-12-2026)

- **P2 — bloqueos contractuales vs. compuertas (docs/04 §7 punto 1).** El texto atribuía a
  `hallarBloqueosGeneracion()` y a la condición 7 la deshabilitación de los generadores.
  Verificado en código: el detector solo informa campos y separadores efectivamente
  `BLOQUEADA`; `aptitudBna`/`aptitudPatagonia` fijan `generadorHabilitado` por
  `bloqueos.length === 0`; la spec BNA no tiene `BLOQUEADA` y la Patagonia vigente
  tampoco (solo las hipótesis históricas `CEROS`/`NUMERICA`). La condición 7 hoy no
  deshabilita ningún generador; lo que impide bytes productivos son las compuertas, que no
  reciben argumentos ni dependen de BNA-1. Punto 3 ampliado con esa aclaración.
- **P2 — identificación del beneficiario BNA (docs/04 §2.2, campos 9–11 de R2).** Se separa
  el camino implementado (clase `1` y tipo `02` resueltos por
  `POLITICA_BNA_PRODUCTIVA.documento` en `src/banks/bna/politica.ts` y validados en
  `mapeo.ts`; número = `String(pago.cuil)` en `mapeo.ts`; campos `CONFIRMADA` sin
  `fixedValue` en `spec.ts`) de los antecedentes documentales no implementados (`2`, `96`,
  `000` + documento).
- **Coherencia:** notas mínimas en docs/03 (§C perfil BNA y dos aclaraciones de
  habilitación) donde BNA-1 figuraba como abierta o bloqueante. El registro histórico del
  CP-F7-0-B en docs/03 no se reescribe.
- Sin cambios de código ni de decisiones bancarias; compuertas en `false`.

## 7. H1 — núcleo de generación técnica (01-12-2026; R3; commit local `f205777`, condicionado)

### 7.1 Arquitectura

| Pieza | Ubicación | Qué hace |
|---|---|---|
| Correspondencia genérica | `src/banks/fixed-width/correspondencia.ts` | `campoDeSpec` y `representacionCruda`: valor RAW de ancho completo según el relleno declarado en la spec. Sin semántica bancaria |
| Correspondencia Patagonia | `src/banks/patagonia-b2/correspondencia.ts` | Relee los bytes con el parser F4 y compara R0, cada R1 (lote: cantidad e importe calculados desde los pagos) y cada R2 con su pago, en orden, campo por campo (14 por R2) |
| Correspondencia BNA | `src/banks/bna/correspondencia.ts` | Igual para R1/R2/R3 GT200 (12 campos por R2) y reconstruye el CBU completo desde entidad + sucursal + DV + bloque 2 (BNA-2) |
| Núcleo de bytes | `materializarPatagonia` / `materializarBna` en `src/run/generacion*.ts` | Serializa, inspecciona y verifica correspondencia. Lo comparten `generar*` (detrás de la compuerta) y `generarTecnico*` |
| Evaluación técnica | `evaluarGeneracionTecnica*` en `src/run/generacion*.ts` | Mismos controles que la evaluación productiva, sin consultar la compuerta |
| Conciliación de corrida | `src/run/conciliacionCorrida.ts` | Trasladada desde `src/ui/orquestacion.ts` (que la reexporta) para que la generación recalcule la conciliación sin depender de la UI |
| Orquestador | `src/run/generacionTecnica.ts` | `generarArchivoTecnico` (por banco), instantánea, manifiesto común, SHA-256, nombre de prueba, registro privado de bytes; contrato único de descarga para H2/H3: `autorizarDescargaTecnica` (integridad + vigencia, §7.8); `copiaBytesArchivoTecnico` solo para inspección y pruebas |

### 7.2 Separación entre generación técnica y compuertas

- `produccionPatagoniaHabilitada()` y `produccionBnaHabilitada()` **no cambian** (siguen sin
  parámetros y devolviendo `false`) y no se reutilizan con otro significado.
- `generarPatagonia`/`generarBna` siguen detrás de su compuerta, con la misma precedencia
  (Patagonia: después de la preparación; BNA: al final). La única diferencia es que su núcleo
  ahora también verifica la correspondencia registro ↔ pago, que solo puede **rechazar**.
- La generación técnica no importa ni consulta las compuertas (guardrail
  `tests/guardrails/generacionTecnica.test.ts`), no recibe parámetros, variables ni opciones
  que habiliten producción, y todo archivo sale `PENDIENTE_DE_HOMOLOGACION`,
  `productivo: false` y `aptoParaPresentacionBancaria: false`. Propiedades extra en la entrada
  se ignoran (test).
- Las rutas F8 y F14-E no se modificaron y siguen exigiendo la compuerta cerrada.

### 7.3 Formato físico, nombre y manifiesto

- Separadores fijos en el orquestador (no configurables): Patagonia con la fuente única
  D-103 (CRLF + CRLF final, PAT-1 `ESPACIOS`, PAT-2 `ALFANUMERICA`); BNA con
  `FORMATO_FISICO_TECNICO_BNA` (CRLF + CRLF final, hipótesis BNA-9). Golden sin cambios.
- Nombre de prueba: `PRUEBA_TECNICA_NO_HOMOLOGADA_<PATAGONIA_B2|BNA_GT200>_<SHA12>.TXT`
  (nunca `ACRE…`).
- Manifiesto: banco, formato, origen (huellas de los archivos y del contenido Finnegans,
  revisión del maestro, perfil, decisiones, selecciones y parámetros), parámetros
  estructurados por lista explícita (fechas y número de envío; los campos libres se omiten y
  solo quedan en la huella, §7.7), registros
  por tipo, pagos, importe total, lotes (Patagonia), exclusiones por neto cero, verificaciones
  (inspección, correspondencia, campos comparados, huella de los pagos serializados), tamaño,
  SHA-256 y estado de homologación con las interpretaciones pendientes que afectan bytes. Sin
  nombres, CUIL, CBU, cuentas, documentos ni importes individuales (test).

### 7.4 Instantánea y preparaciones obsoletas

- La instantánea resume con huellas todo lo que determina el archivo: archivo y contenido
  Finnegans, archivo, revisión y hallazgos de la lectura del maestro (§7.9), perfil,
  decisiones, selecciones de ambos bancos y parámetros. Los parámetros se copian y congelan
  al iniciar; la instantánea se recalcula al terminar y un cambio descarta el resultado.
- Contrato para H2/H3: el único camino a la descarga es `autorizarDescargaTecnica(archivo,
  control)` y su `entregar(descargar)` (§7.8), que revalidan la vigencia después de cada
  espera e inmediatamente antes de invocar la descarga. El panel aporta el control (lectores
  del estado vigente, contador de revisión y `AbortSignal` de desmontaje).

### 7.5 Pruebas

- Correspondencia (18): intercambio de importes, cuentas/CBU, identidades y registros completos
  con el mismo total —el inspector acepta, la correspondencia rechaza en el campo exacto—;
  pagos de la corrida intercambiados; cantidad distinta; bytes ilegibles; lotes múltiples;
  diagnósticos sin valores.
- Generación técnica (25): corridas no registradas A (5 Patagonia + 4 Nación) y B (12 + 2), que
  F14-E rechaza; manifiesto, SHA, nombre, privacidad; corridas inválidas (sin archivos, sin
  selección, parámetros inválidos, banco sin filas, perfil v2); independencia entre bancos
  (selección faltante, CBU inválido de un empleado de Nación) y bloqueo global (fila sin
  banco) que impide ambos; instantánea; compuertas en `false` y fachadas productivas sin bytes.
- Equivalencia (10): bytes técnicos = `generarPatagonia`/`generarBna` con la compuerta simulada
  abierta en test, para `TXT_PATAGONIA_01`, A y B; la generación técnica no depende de la
  compuerta; F14-E sigue rechazando con la compuerta abierta; `TXT_PATAGONIA_01` técnico =
  F14-E byte a byte (SHA `9e910529…`).
- Guardrail (11): separación técnica/compuertas.
- Unitarios de ramas de la correspondencia (26: Patagonia 16, BNA 10): política sin
  resolución, valores que no entran en su campo, loteo desordenado o incompleto, secuencia
  R1/R2 distinta (Patagonia), entidad BNA sin `0`, documento `004` sin provincia, errores
  inesperados que no se ocultan. En BNA no hay chequeo de secuencia separado: el parser F4
  impone R1 + R2+ + R3 y un registro de otro tipo falla en la comparación de campos.
- Ajuste de un test existente (`tests/unit/run/generacionBna.ramasTecnicas.test.ts`): su
  política simulada derivaba la cuenta del R2 desde el CBU de la **empresa**; la
  correspondencia la rechaza (BNA-2). El mock se alineó a la regla vigente C-3 y el caso
  anterior quedó como test negativo explícito.

### 7.6 Riesgo residual y pendientes

- La correspondencia compara contra los datos de la corrida y la política efectiva: un
  defecto común a la política y al mapper en un campo derivado por política (tipo de
  liquidación, nombre, comprobante, provincia, identificador de préstamo, campos P-17) no se
  detectaría; sí se detectan identidad, cuenta, importe, orden y cantidades, que se toman del
  pago. La reconstrucción del CBU BNA es independiente de la política.
- Parámetros BNA inválidos llegan como `GENERACION_FALLIDA` (error del mapper con `campoId`);
  la validación previa con mensajes por campo corresponde a H3.
- Pendientes bancarios sin cambios (§3). Nada de esto es homologación.

### 7.7 Revisión adversarial R3 de H1 y correcciones (01-12-2026)

`/codex:adversarial-review` ejecutada por el usuario sobre el diff acumulado desde `1938825`
(H0 + H1): **`needs-attention`**, dos hallazgos. Ambos corregidos; las correcciones **no**
tuvieron revisión Codex posterior y Codex no aprobó H1.

**HIGH — texto libre en el manifiesto exportable.** *Causa:* `manifiesto.parametros` era la
copia completa de los parámetros del envío (`copiaParametros`), incluidos los campos libres
BNA `infoCriterioEmpresa` y `referenciaUnivoca` (y, por la misma vía, el `concepto` de
Patagonia). Un identificador escrito ahí por el operador se publicaba en el JSON.
*Corrección:* `parametrosPublicos` arma una **lista explícita** (Patagonia: fechas y número de
envío; BNA: fecha de compensación y número de envío) más `camposLibresOmitidos`; los campos
libres solo quedan representados por `origen.huellaParametros`. La copia interna de
parámetros (`entradaFija`) es campo por campo, sin spread: propiedades extra del llamador no
se propagan ni alteran la huella. Errores de mapper, serializador y parser solo llevan
códigos y posiciones (revisado); los rechazos no incluyen parámetros.

**MEDIUM — bytes verificados ≠ bytes descargables.** *Causa:* `bytesCoincidenConManifiesto`
calculaba el SHA-256 de una copia interna de forma asíncrona mientras el llamador conservaba
el mismo `Uint8Array` (`archivo.bytes`), que podía mutarse antes de construir el Blob.
*Corrección:* el archivo técnico ya **no expone bytes** y está congelado en profundidad. Los
bytes se copian en el mismo turno en que la fachada los verificó y se guardan en un registro
privado (`WeakMap`); el SHA del manifiesto se calcula sobre esa copia privada.
`bytesCoincidenConManifiesto` se eliminó. La preparación del contenido (hoy interna,
`prepararBlobVerificado`) toma una copia exclusiva, recalcula SHA y tamaño, los compara con el
registro privado y con el manifiesto, y sin `await` intermedio construye un `Blob` inmutable
con esa misma copia. `copiaBytesArchivoTecnico` entrega copias desechables;
un objeto que imite un archivo técnico no es descargable.

**Contrato de integridad.** Se descarga solo el `Blob` verificado con su nombre y el manifiesto
JSON del mismo archivo; nunca un `Uint8Array`. *Superado por §7.8*: la API pública pasó a
`autorizarDescargaTecnica`, que además garantiza la vigencia.

**Pruebas de regresión** (`tests/integration/generacionTecnicaIntegridad.integracion.test.ts`,
9): reproducidas antes de corregir (2 de 2 fallaban: el CUIL sintético aparecía en el JSON y
el SHA del arreglo mutado no coincidía tras una verificación `true`). Después: CUIL y DNI
sintéticos en criterio, referencia y concepto no aparecen en el manifiesto, el archivo ni los
rechazos; la huella distingue parámetros sin publicarlos; propiedades extra no se propagan;
archivo y manifiesto congelados y sin bytes; mutar copias durante la verificación asíncrona o
después no cambia el Blob entregado (SHA y tamaño del manifiesto); un objeto imitado se
rechaza. Los tests de generación técnica y equivalencia se adaptaron al nuevo contrato.

**Riesgo residual.** (1) `huellaParametros` y `huellaPagosConciliados` son SHA-256 sin sal:
quien conozca los demás parámetros podría intentar adivinar un texto libre de baja entropía
por fuerza bruta; se conserva porque la trazabilidad pedida exige una huella reproducible.
(2) El texto libre forma parte de los bytes del TXT (es el contenido bancario); su protección
es la de cualquier archivo descargado. (3) El registro privado protege contra mutación
accidental dentro del proceso, no contra código malicioso con acceso al módulo.

**Revisión de las correcciones.** El usuario eligió la opción (a): `/codex:review` R2 (2 de 3)
sobre estas correcciones, con un hallazgo P2 nuevo (§7.8). Texto original de la decisión: el
cupo R3 de F15 está agotado (1 de 1) y quedan R2 2 de 3. D-106 establece que una corrección sin revisión por falta
de cupo detiene el trabajo y no admite una excepción por analogía (D-105 no se reutiliza).
Opciones legítimas según `AGENTS.md`: (a) usar ahora una R2 (`/codex:review`) sobre el
working tree de H1 con foco en ambas correcciones, dejando una R2 para H2+H3; (b) cerrar H1 y
que la R2 de H2 (diff acumulado) cubra estas correcciones, como se hizo con las de H0. Se
recomienda (a) por tratarse de privacidad e integridad de bytes.

### 7.8 Revisión R2 de las correcciones R3 y corrección del P2 de vigencia (01-12-2026)

`/codex:review` ejecutada por el usuario (R2 2 de 3 de F15) sobre las correcciones de §7.7:
**un hallazgo P2**. Corregido; la corrección **no** tuvo revisión Codex posterior.

**P2 — vigencia de la corrida durante la preparación del Blob.** *Causa confirmada:*
integridad y vigencia eran dos llamadas independientes. `instantaneaVigente` verificaba la
corrida y los parámetros; después `prepararDescargaTecnica` calculaba el SHA (otra espera) y
devolvía el `Blob` directamente. Entre la primera verificación y el uso del `Blob` había al
menos dos `await` (huellas de la instantánea y SHA-256): un cambio de corrida, perfil o
parámetros, o el desmontaje del panel, durante esas esperas no invalidaba el `Blob` ya
preparado, y nada obligaba al consumidor a revalidar después del último `await`.

*Corrección:* `prepararDescargaTecnica` dejó de ser pública (ahora `prepararBlobVerificado`,
interna). El único contrato de descarga es `autorizarDescargaTecnica(archivo, control)`:

1. `control` lo aporta la interfaz: `entradaActual()` y `revisionActual()` leen el estado
   **vigente en cada llamada** (no valores capturados antes del `await`), `revisionEsperada`
   es la revisión al iniciar y `senal` (`AbortSignal`) se aborta al cancelar o desmontar.
2. Antes de cualquier espera: cancelación, revisión y vigencia por huellas de la entrada
   actual contra la instantánea del archivo; tras esa espera, verificación sincrónica.
3. Preparación del `Blob` con integridad de bytes.
4. Después del último `await` de la preparación: nueva vigencia por huellas de la entrada
   ACTUAL y verificación sincrónica (cancelación, revisión, identidad de la corrida y
   parámetros campo por campo).
5. No expone el `Blob`: devuelve `AUTORIZADA` con `entregar(descargar)`, de uso único, que
   vuelve a verificar de forma **sincrónica** y solo entonces invoca `descargar` en el mismo
   turno con el TXT y el manifiesto del mismo archivo. Si algo cambió, no lo invoca
   (`NO_ENTREGADA`).

La corrida es inmutable y la interfaz la reemplaza en cada cambio; por eso la verificación
sincrónica compara la identidad del objeto y falla cerrado ante cualquier reemplazo, aunque el
contenido sea igual (la operación debe volver a autorizarse).

**Cómo se evita que H2/H3 omitan la revalidación.** Por diseño de la API, no por
documentación: (1) no existe otra exportación que entregue el `Blob` ni los bytes
descargables; (2) el `Blob` solo existe dentro de `descargar`, que únicamente se invoca tras
la verificación sincrónica final; (3) el control de vigencia es un parámetro obligatorio;
(4) guardrails: el módulo no exporta `prepararBlobVerificado`, `prepararDescargaTecnica` ni
`bytesCoincidenConManifiesto`, y `src/ui` no puede usar `copiaBytesArchivoTecnico`. Queda a
cargo de H2/H3 llamar a la descarga del navegador **dentro** de `descargar` (sin `await`) y
proveer lectores del estado vigente; esto se verificará en sus pruebas.

**Pruebas** (`generacionTecnicaIntegridad.integracion.test.ts`, 23 en total; 14 nuevas):
cambio de parámetros, texto libre, corrida y perfil mientras la autorización está pendiente;
reemplazo de la corrida por un objeto igual; cambio de revisión de la interfaz; cancelación o
desmontaje durante la espera; cancelada o con otra revisión al iniciar; corrida obsoleta desde
el inicio; cambio de parámetros, perfil, revisión o desmontaje **entre la autorización y la
entrega** (no invoca la descarga); entrega única. Guardrail ampliado (13).

**Riesgo residual.** (1) La garantía depende de que H2/H3 provean lectores del estado vigente
(no valores congelados) y no introduzcan un `await` dentro de `descargar`; se cubrirá con sus
pruebas. (2) La identidad de la corrida asume el contrato de inmutabilidad de `EstadoCorrida`.

**Situación metodológica.** Cupos de F15: R2 2 de 3 y R3 1 de 1. Queda una R2. D-106: una
corrección sin revisión detiene el trabajo; D-105 no se reutiliza. Opciones legítimas: (a) usar
ahora la última R2 sobre esta corrección, lo que deja H2 y H3 sin revisión Codex disponible en
F15 (sería un bloqueo posterior); (b) cerrar H1 y cubrir esta corrección con la R2 restante
sobre el diff acumulado de H2+H3, como ya se hizo con las correcciones de H0; cualquier
corrección posterior a esa revisión volvería a detener el trabajo. La decisión es del usuario.

*Decisión (01-12-2026):* el responsable amplía el cupo R2 de F15 a 5 (§5, D-106) y destina la
R2 #3 a esta corrección, con foco en: vigencia de la corrida tras operaciones asíncronas;
`autorizarDescargaTecnica` y su control obligatorio; entrega de uso único; protección ante
cambios de parámetros, perfil, corrida o desmontaje; privacidad del manifiesto; integridad de
bytes; compuertas productivas intactas. Ejecutada por el usuario: un P2 (§7.9).

### 7.9 Revisión R2 #3 y corrección del P2 de hallazgos del maestro (01-12-2026)

`/codex:review` ejecutada por el usuario (R2 **3 de 5** de F15) sobre la corrección de §7.8:
**un hallazgo P2**. Corregido; la corrección **no** tuvo revisión Codex posterior.

**P2 — la vigencia no incluía `maestro.hallazgos`.** *Causa confirmada:* la instantánea
resumía el maestro con la huella del archivo (`huellaMaestro`) y la huella de la revisión
lógica, que solo serializa los **registros** (`huellaRevisionMaestro`). La conciliación, en
cambio, usa además `maestro.hallazgos` (vía `lecturaMaestroVigente`): los globales se vuelven
incidencias globales y los de registro se asignan a sus filas. Otra lectura del maestro con
la misma huella de archivo y los mismos registros, pero con un hallazgo distinto (por ejemplo,
uno global `BLOQUEANTE`), producía la misma instantánea. *Reproducción* (antes de corregir,
Patagonia sintético): la generación con la corrida modificada devolvía `RECHAZADO`, pero el
TXT preparado antes se autorizaba (`AUTORIZADA`) y se entregaba (`ENTREGADA`); en las
pruebas de regresión, `instantaneaVigente` devolvía `true` para ambos bancos (5 pruebas
nuevas fallaban).

*Corrección* (`src/run/generacionTecnica.ts`): la instantánea incorpora
`huellaHallazgosMaestro = huellaCanonica(corrida.maestro.hallazgos)` y la incluye en la huella
total; `instantaneaVigente` y `autorizarDescargaTecnica` (que la usa antes y después de cada
espera) la aplican a ambos bancos. La huella es por contenido (no por identidad del objeto)
y cualquier cambio de hallazgos, bloqueante o no, invalida la preparación (falla cerrado). Al
manifiesto solo sale la huella SHA-256 (`origen.huellaHallazgosMaestro`), nunca códigos,
detalles ni referencias. Sin cambios de specs, mapeadores, serializadores, golden,
compuertas, F8 ni F14-E.

**Otros insumos de vigencia examinados.** Todo lo que lee la conciliación y la generación
desde la corrida: Finnegans (`huellaCanonica` de la lectura completa, que ya incluye sus
hallazgos); registros del maestro (revisión); perfil (completo, incluido el catálogo de
bancos); decisiones; selecciones de ambos bancos (también alimentan la política de
liquidaciones); huellas de conciliación (archivo Finnegans y revisión); parámetros. Única
omisión confirmada: `maestro.hallazgos`. `maestro.hoja` y `maestro.versionContrato` pasan por
`lecturaMaestroVigente` pero ni la conciliación ni la generación los leen (la falta de versión
compatible se expresa como hallazgo, ya cubierto); los registros de la lectura original no se
usan (los reemplaza la revisión). No se agregan.

**Pruebas** (`generacionTecnicaIntegridad.integracion.test.ts`, 33 en total; 10 nuevas): la
corrida con el hallazgo bloqueante no genera (ambos bancos); hallazgo bloqueante agregado
antes de autorizar, con la misma huella del Excel y la misma revisión: no autoriza (ambos);
hallazgo no bloqueante también invalida (ambos); cambio de hallazgos durante la espera: no
autoriza; copia estructural idéntica sigue vigente y el manifiesto publica solo la huella;
corrida vigente sin cambios: autoriza y entrega el mismo TXT (ambos). Las suites de
equivalencia de bytes y de correspondencia registro↔pago siguen en verde sin cambios.

**Riesgo residual.** Igual que §7.8. Un archivo preparado antes de esta corrección no existe
fuera de memoria (no hay persistencia), por lo que no hay preparaciones previas afectadas.

**Situación metodológica y opciones de cierre.** Cupos de F15: R2 3 de 5 y R3 1 de 1; quedan
dos R2, previstas para H2 y H3. La corrección es acotada (un campo de huella) y está cubierta
por regresiones. Opciones: (a) cerrar H1 con commit local tras revisión del usuario y cubrir
esta corrección con la R2 #4 sobre el diff acumulado de H2, como se hizo con H0; (b) usar ahora
la R2 #4 sobre esta corrección, lo que deja una sola R2 para H2+H3. La decisión es del usuario.

### 7.10 Cierre local condicionado de H1 (01-12-2026)

**Decisión del responsable:** cerrar H1 con commit local, condicionado a que la corrección del
P2 de la R2 #3 (§7.9) reciba una revisión independiente en la R2 #4, junto con H2.

**Hechos registrados.** (1) La R2 #3 detectó que la instantánea omitía `maestro.hallazgos`.
(2) La corrección se implementó y se probó (10 regresiones; `npm run verify` en verde: 2152
tests, 41 E2E). (3) **No hubo revisión Codex posterior a la corrección**: Codex no aprobó H1
y `npm run verify` no la sustituye. (4) La próxima R2 debe examinar explícitamente esa
corrección junto con H2. (5) El cierre de H1 es **local y condicionado** a esa revisión. (6)
No hay homologación bancaria ni autorización de presentación; compuertas productivas en
`false`.

**Compatibilidad con la metodología.** No es una corrección sin revisión por falta de cupo (D-106:
quedan R2 2 de 5), sino una revisión diferida dentro del diff acumulado, como se hizo con las
correcciones de H0 (§5: cada revisión cubre el diff acumulado desde la anterior). No se
reutiliza D-105 ni se modifica ninguna regla.

**Alcance de la R2 #4.** `/codex:review` no admite texto de foco: el alcance solo se fija por
rango. Con H1 en un commit, `--scope working-tree` vería solo H2 y **dejaría fuera** la
corrección. Por eso la R2 #4 debe ejecutarse como `/codex:review --base 7e60ce6`, que revisa
`7e60ce6...HEAD` (H1 completo, incluida la corrección, y H2). Ese modo compara commits: H2
debe estar en un commit local antes de la revisión, o el cambio no entra en el rango. Antes de
ejecutarla se comprueba que `git diff --name-only 7e60ce6...HEAD` contenga los archivos de la
corrección (`src/run/generacionTecnica.ts`,
`tests/integration/generacionTecnicaIntegridad.integracion.test.ts`) y los de H2, y que el
working tree esté limpio. Si la R2 #4 encuentra un defecto en H1, se corrige antes de cerrar H2.

---

## 8. H2 — descarga técnica general Patagonia (01-12-2026; R2; cerrado localmente, §9.13)

### 8.1 Alcance

El operador configura la empresa, importa Finnegans y maestro (cualquier par compatible, sin
lista de huellas), concilia, selecciona el tipo de liquidación Patagonia, completa los
parámetros de envío, consulta resultados e incidencias, prepara el TXT, revisa el resumen,
confirma y descarga TXT y manifiesto. Sin serializador ni fachada nuevos: la UI usa
`generarArchivoTecnico` y `autorizarDescargaTecnica` de H1 (reexportados en
`src/ui/orquestacion.ts`). El panel F14-E (`PanelTxtSinteticoCorridaPatagonia`) se conserva
sin cambios y sigue restringido a escenarios autorizados.

### 8.2 Archivos

| Archivo | Cambio |
|---|---|
| `src/ui/PanelGeneracionTecnicaPatagonia.tsx` | Nuevo panel: preparar, resumen, confirmación explícita, descarga, cancelar, cerrar |
| `src/ui/App.tsx` | Monta el panel en «Resultados y descargas» (con resultado vigente), antes del panel F14-E |
| `src/ui/orquestacion.ts` | Reexporta la API pública de `src/run/generacionTecnica.ts` |
| `src/export/download.ts` | `downloadBlob` (sincrónica; descarga un `Blob` ya verificado sin copiarlo); `downloadBytes` sin cambios |
| `tests/unit/ui/PanelGeneracionTecnicaPatagonia.test.tsx` | 13 pruebas con el núcleo real de H1 |
| `tests/guardrails/generacionTecnica.test.ts` | 2 guardrails del panel |
| `tests/e2e/f15-h2-generacion-tecnica-patagonia.spec.ts` | 4 E2E desde Excel |

Sin cambios en `src/banks/`, `src/run/`, serializadores, specs, golden, fixtures, compuertas,
F8 ni F14-E.

### 8.3 Control de vigencia aportado por la interfaz

- `entradaActual()` lee una `ref` con `{ banco, corrida, parámetros }` vigentes y
  `revisionActual()` un contador; ambos se actualizan en un `useLayoutEffect` sobre
  `[estado, parámetros]`, cuyo cleanup incrementa la revisión y aborta la descarga en curso
  (cambio de corrida, perfil, decisiones, selección o parámetros, y desmontaje). Al ser de
  layout, se aplican en el mismo commit del cambio.
- `revisionEsperada` es la revisión con que se preparó el archivo; `senal` es un
  `AbortController` por operación, abortado por «Cancelar» o por el cleanup.
- Tras `await autorizarDescargaTecnica(...)`, el panel descarta la operación si caducó (ticket,
  señal o revisión) y, si no, llama a `entregar(descargar)` sin `await` intermedio; `descargar`
  invoca `downloadBlob` solo para el TXT y conserva el `Blob` del manifiesto de esa misma
  entrega, que se descarga con un clic separado (§8.8). Uso único: tras la entrega no se
  ofrece otra descarga del TXT.
- La preparación y los avisos están atados a sus insumos: un cambio los retira de la vista.

### 8.4 Reglas bancarias y advertencias

Sin cambios de reglas de B.2: separador y PAT-14 según D-103/D-106; los campos pendientes
siguen como en H1 (interpretaciones pendientes listadas desde el manifiesto). El panel declara
«Generación técnica · pendiente de homologación bancaria», que no hay garantía de aceptación y
que la app no envía archivos ni autoriza ni ejecuta pagos; la confirmación explícita
(checkbox) lo repite. Antes de habilitar la descarga muestra destino, archivo, registros por
tipo, pagos y lotes, importe total, verificaciones (correspondencia registro ↔ pago), excluidas
por neto cero, fechas y envío, origen (huellas abreviadas, versión del maestro, decisiones),
bytes, SHA-256, formato e interpretaciones pendientes. El concepto (texto libre) no se muestra
en el manifiesto.

### 8.5 Pruebas

- **Unitarias del panel (13 en H2; 18 tras §8.8):** Excel no registrados → preparación, confirmación obligatoria,
  descarga de TXT + manifiesto con SHA y tamaño coincidentes, descarga única; el control lee
  entrada y revisión vigentes y se aborta al desmontar; error bloqueante (hallazgo global) y
  parámetros inválidos sin generar; parámetros cambiados durante la preparación; cambio de
  parámetros, texto libre, corrida, perfil o hallazgos del maestro durante la autorización (no
  descarga); desmontaje y cancelación durante la autorización; cambio tras preparar retira el
  resumen.
- **Guardrails (2):** el panel usa `autorizarDescargaTecnica`/`entregar` y no `downloadBytes`,
  copias de bytes, serializadores, fachadas, compuertas ni la ruta F14-E; las únicas dos
  llamadas a `downloadBlob` están dentro del callback de `entregar`, sin `await`.
- **E2E (4):** circuito completo desde Excel no registrados (escenario técnico B: 12 pagos
  Patagonia) con validación independiente de cuentas e importes por R2, total R0, SHA y
  tamaño contra el manifiesto, descarga única, compuerta productiva bloqueada y sin red
  externa; cambio de parámetro retira el resumen; parámetros incompletos; compatibilidad F14-E
  (el escenario autorizado produce por la ruta general el mismo TXT, SHA `9e910529…`, 1818
  bytes).
- Equivalencia de bytes y correspondencia registro ↔ pago: suites de H1 sin cambios, en verde.

### 8.6 Alcance de la R2 #4 (impedimento)

Requisito: revisar la corrección del P2 de H1 (§7.9, ya en `f205777`) y todo H2 (sin commit).
Comprobado en el plugin instalado (`codex` 1.0.6, `commands/review.md` y
`scripts/lib/git.mjs`): `/codex:review` admite `--base <ref>` y `--scope
auto|working-tree|branch`, sin texto de foco. `--base`/`branch` revisa solo `<base>...HEAD`
(commits); `working-tree` revisa solo cambios staged, unstaged y sin seguimiento respecto de
`HEAD`. Ninguna opción cubre a la vez el commit de H1 y H2 sin commit.

Alternativas: (a) **recomendada:** tras la revisión del usuario, commit local de H2 autorizado
expresamente y luego `/codex:review --base 7e60ce6` (H1 completo + H2; una R2); (b) dos
revisiones (`--base 7e60ce6` sobre H1 y `--scope working-tree` sobre H2): consume dos R2 y deja
H3 sin revisión; (c) `/codex:adversarial-review` (admite foco): no disponible, R3 agotada; (d)
deshacer localmente el commit de H1 (`git reset --soft`): reescribe historia, no recomendada.
Decisión del usuario.

### 8.7 Commit local para la revisión R2 #4 (01-12-2026)

El usuario eligió la alternativa (a) de §8.6 y autorizó un commit local de H2 **solo para
fijar el alcance de la revisión**: no es un cierre de H2 ni una aprobación. La R2 #4 se ejecuta
con `/codex:review --base 7e60ce6` (opción verificada en el plugin instalado) y cubre el rango
`7e60ce6...HEAD`: H1 completo, incluida la corrección de `maestro.hallazgos` (§7.9, sin
revisión Codex hasta ahora), y todo H2. Si la revisión encuentra defectos, se corrigen sobre
este commit y se registran; el cierre de H1 (§7.10) y el de H2 quedan sujetos a su resultado.
Sin push, PR ni merge.

### 8.8 Revisión R2 #4 y corrección de dos P2 (01-12-2026)

`/codex:review --base 7e60ce6` ejecutada por el usuario (R2 **4 de 5** de F15) sobre
`7e60ce6...054bbb0` (H1 completo, incluida la corrección §7.9, + H2): **dos hallazgos P2** en
`src/ui/PanelGeneracionTecnicaPatagonia.tsx`. La revisión **no** aprueba H2. Ambos se
corrigieron sin commit y **sin revisión Codex posterior**; ningún hallazgo se refirió a H1.

**P2 — entrega parcial del manifiesto.** *Causa:* `descargar` iniciaba dos descargas
programáticas seguidas (TXT y manifiesto) dentro de un mismo clic; un navegador puede permitir
la primera y bloquear la segunda, y el panel anunciaba ambas como iniciadas. *Decisión:* se
descartó el ZIP y se adoptaron **clics explícitos separados**. `fflate` (dependencia directa
aprobada, D-039) permitiría empaquetar sin agregar dependencias, pero: (1) `src/run` no puede
importar paquetes externos ni `src/export` (`eslint.guardrails.js`, regla `run/destino-permitido`),
por lo que el núcleo no puede armar el ZIP sin cambiar los guardrails; (2) la interfaz solo
recibe `Blob`, cuya lectura es asíncrona, y armar el ZIP después rompería la regla de no
esperar entre la verificación final y la descarga; (3) exponer bytes a la UI revertiría la
corrección R3 MEDIUM; (4) un serializador ZIP propio en el núcleo agregaría un formato nuevo en
la ruta crítica. *Corrección:* `entregar(descargar)` inicia **una** descarga (el TXT) y conserva
el `Blob` del manifiesto recibido en esa misma entrega; el panel muestra «TXT técnico
solicitado al navegador» (nombre, bytes, SHA-256) con «Descargar manifiesto» (clic explícito,
repetible, mismo `Blob`, sin regenerar la corrida ni depender de su vigencia, porque describe ese
TXT por nombre y SHA). Los mensajes dicen «se solicitó al navegador la descarga», sin afirmar
que el archivo se guardó. El núcleo H1 no cambia.

**P2 — operación asíncrona sin limpieza.** *Causa:* `preparar` y `confirmar` no capturaban
rechazos de `generarArchivoTecnico` ni de `autorizarDescargaTecnica` (p. ej. Web Crypto): la
operación quedaba registrada y el panel, ocupado. *Corrección:* `try`/`catch`/`finally` en ambas;
`finally` siempre retira la operación propia (y la señal de aborto); solo una operación vigente
(mismo ticket y revisión, no abortada) informa un error genérico, sin el texto del error; una
caducada no toca el estado. Si falla la autorización no se entregó nada y la misma preparación
queda disponible para reintentar a mano. Si falla `entregar` (p. ej. el navegador lanza al
iniciar la descarga), la entrega de un solo uso ya se consumió: se retira la preparación y se
pide preparar de nuevo, sin reintento automático.

**Pruebas.** Unitarias del panel 18 (5 nuevas y el flujo normal reescrito): TXT con una única
descarga por clic, manifiesto con clic separado y repetible (mismo `Blob`) aun tras cambiar
parámetros, SHA y tamaño coincidentes con el manifiesto; falla de Web Crypto al preparar
(panel liberado, aviso sin datos, reintento correcto); falla durante la autorización (panel
liberado, reintento descarga una sola vez); preparación y autorización obsoletas que fallan no
modifican el estado vigente; falla del navegador al iniciar la descarga (sin reintento
automático). Se mantienen cancelación, desmontaje y cambios de vigencia. Guardrail ajustado: el
callback de `entregar` descarga solo el TXT, las únicas llamadas a `downloadBlob` son la del
TXT y la del manifiesto conservado, y el panel no construye `Blob`. E2E: el TXT llega con la
confirmación y sin segunda descarga automática; el manifiesto con su botón. E2E de F14-E sin
cambios y en verde.

**Riesgo residual.** El manifiesto requiere un segundo clic del operador (la interfaz lo indica
y lo mantiene disponible hasta cerrar). La entrega del TXT sigue sujeta a la política de
descargas del navegador; la app no puede comprobar que el archivo se guardó.

**Situación metodológica.** Cupos: R2 4 de 5 y R3 1 de 1; queda una R2, prevista para H3. Las
correcciones de §8.8 no tienen revisión Codex posterior. Opciones: (a) cerrar H2 con commit
local condicionado a que la R2 #5 cubra estas correcciones junto con H3 (rango desde
`054bbb0`, o desde `7e60ce6` si se quiere todo F15); (b) usar ahora la R2 #5 sobre estas
correcciones, lo que deja H3 sin revisión R2. La decisión es del usuario.

### 8.9 Cierre local condicionado de H2 (01-12-2026)

**Decisión del responsable:** opción (a) de §8.8. Cerrar H2 con un commit local de corrección,
**condicionado** a que la R2 #5 revise las dos correcciones P2 de §8.8 junto con todo H3.

**Comprobaciones previas al commit.** Rama `f15-generacion-tecnica-general`, HEAD `054bbb0`;
siete archivos modificados, todos de §8.8 (panel Patagonia, su prueba unitaria, guardrail,
E2E de H2, docs/06, docs/07 y este informe); sin archivos sin seguimiento ni rutas protegidas
(golden, SHA, fixtures sintéticos, `references/`, datos reales). `npm run verify` en verde:
2172 tests, 45 E2E, `check:sensitive` sin hallazgos.

**Hechos registrados.** (1) Los dos P2 de la R2 #4 están corregidos y probados. (2) **No
tienen revisión Codex posterior**: Codex no aprobó H2. (3) El commit no es aprobación
independiente ni homologación bancaria. (4) La R2 #5 (última del cupo de F15) debe cubrir las
correcciones de §8.8 y H3. Compuertas productivas en `false`.

---

## 9. H3 — descarga técnica general Banco Nación GT200 (01-12-2026; R2; cerrado localmente, §9.13)

Autorizado por el usuario el 01-12-2026 junto con el cierre condicionado de H2 (§8.9). Sin
commit hasta la revisión del usuario; pendiente de la R2 #5.

### 9.1 Alcance

El operador configura la empresa, importa Finnegans y maestro (cualquier par compatible, sin
lista de huellas), aplica el identificador de haberes Nación, concilia, completa los cuatro
parámetros de envío Nación, prepara el TXT, revisa el resumen verificable (destino,
registros por tipo, pagos, importe total, correspondencia registro ↔ pago, excluidas por neto
cero, fecha y envío, origen, bytes, SHA-256, formato e interpretaciones pendientes), confirma
y descarga el TXT; el manifiesto se descarga con un clic separado. Usa el contrato de H1 sin
cambios de serializadores, specs, golden ni compuertas: `generarArchivoTecnico` y
`autorizarDescargaTecnica` con el mismo control de vigencia que Patagonia.

### 9.2 Archivos

| Archivo | Cambio |
|---|---|
| `src/ui/PanelGeneracionTecnica.tsx` | **Nuevo.** Panel común extraído del panel H2 sin cambiar su máquina de estados ni su control de vigencia; textos y filas por banco como datos (`PRESENTACION`). `detalleRechazoTecnico`: estado, motivo, códigos de incidencias y puntos sin resolver, sin valores |
| `src/ui/PanelGeneracionTecnicaPatagonia.tsx` | Envoltorio del panel común (mismos props, textos y `data-testid` de H2) |
| `src/ui/PanelGeneracionTecnicaBna.tsx` | **Nuevo.** Envoltorio Nación (`data-testid` `…-tecnico-nacion`) |
| `src/ui/PanelParametrosTecnicosBna.tsx` | **Nuevo.** Captura de fecha de compensación, número de envío, información criterio empresa y referencia unívoca; mensajes por campo |
| `src/run/parametrosTecnicosBna.ts` | **Nuevo.** Evaluación de los cuatro parámetros con los validadores públicos vigentes de BNA (los del mapeo); sin valores por defecto ni transformación de texto |
| `src/run/generacionTecnica.ts` | `generarBnaTecnico` rechaza con `PARAMETROS_INVALIDOS` antes del mapeo (antes terminaba como `GENERACION_FALLIDA`); no cambia qué corridas producen bytes |
| `src/ui/App.tsx` | Estado de parámetros Nación (solo memoria; se reinicia con la corrida), panel de captura en el paso 5 y panel de generación tras el de Patagonia |
| `src/ui/orquestacion.ts` | Reexporta tipos y la evaluación de parámetros Nación |
| `tests/unit/ui/PanelGeneracionTecnicaBna.test.tsx` | **Nuevo.** 29 pruebas con el núcleo real de H1 |
| `tests/unit/ui/PanelParametrosTecnicosBna.test.tsx`, `tests/unit/run/parametrosTecnicosBna.test.ts` | **Nuevos.** Captura y equivalencia con los validadores vigentes |
| `tests/integration/decodificadorBnaIndependiente.ts` | **Nuevo.** Decodificador de prueba con posiciones transcriptas de docs/04 §2.2 |
| `tests/integration/generacionTecnica.integracion.test.ts` | Parámetros Nación inválidos → `PARAMETROS_INVALIDOS`; 8 casos de equivalencia evaluación ↔ generación |
| `tests/guardrails/generacionTecnica.test.ts` | Guardrails del panel H2 trasladados al panel común; envoltorios sin descarga, núcleo ni compuertas; parámetros Nación solo con la API pública de BNA |
| `tests/e2e/f15-h3-generacion-tecnica-nacion.spec.ts` | **Nuevo.** 5 E2E desde Excel |

Sin cambios en `src/banks/`, serializadores, specs, golden, fixtures sintéticos, compuertas ni
F14-E. El E2E y las 18 pruebas unitarias de H2 pasan sin modificaciones sobre el panel común.
Cambio visible menor en ambos bancos: la fila «Registros» muestra `R0 1 · R1 1 · R2 12` en lugar
de los identificadores internos (`RPAT_R0 …`).

### 9.3 Control de vigencia e integridad

Idéntico a H2 (§8.3 y §8.8), ahora en el panel común y para ambos bancos: entrada y revisión
leídas por `ref` en cada verificación y actualizadas en `useLayoutEffect` sobre
`[banco, corrida, parámetros]`, cuyo cleanup incrementa la revisión y aborta; `AbortSignal` por
operación (cancelar y desmontar); `try`/`catch`/`finally` en preparar y confirmar (Web Crypto),
con limpieza de la operación propia y reintento manual; una operación caducada no toca el
estado; una sola descarga programática por clic (el TXT, dentro de `entregar`), manifiesto con
clic separado y repetible sobre el `Blob` de la misma entrega; uso único; mensajes de descarga
«solicitada al navegador». La UI no recibe bytes: solo `Blob` dentro de `descargar`. Los cuatro
parámetros Nación (incluidos los textos libres) participan de la instantánea y de la vigencia;
los textos libres no salen al manifiesto.

### 9.4 Reglas bancarias y advertencias

Sin reglas nuevas. Parámetros: fecha AAAAMMDD de calendario real (`validarFechaCompensacionBna`;
día hábil **no** verificado, BNA-7), número de envío de dígitos hasta 6 posiciones
(`validarNumeroEnvioBna`), información criterio empresa y referencia con alfabeto
A–Z/0–9/espacio y longitud de la spec (`validarTextoBna`; sin transformar, BNA-8); vacíos
admitidos por el validador vigente (referencia: C-1; criterio: BNA-11 pendiente). Formato
físico CRLF + CRLF final según D-106 (BNA-9 pendiente). Convenio (BNA-5), entidad/sucursal
(BNA-6) y bloque 2 del CBU (BNA-2) siguen como en H1; el resumen lista las interpretaciones
pendientes que informa la aptitud. El panel declara generación técnica pendiente de
homologación, sin garantía de aceptación, y que la app no envía archivos ni ejecuta pagos.

### 9.5 Pruebas

- **Unitarias del panel Nación (29):** flujo completo con Excel no registrados (escenario A, 4
  pagos): resumen, confirmación obligatoria, una descarga por clic, manifiesto separado y
  repetible (mismo `Blob`), SHA y tamaño coincidentes, textos libres ausentes del manifiesto, y
  **validación independiente** de cada R2 (CBU, importe y CUIL contra su fila de origen), total
  del R3 y R1 (`SUE`, clase `1`, fecha); control de vigencia y aborto al desmontar; textos
  libres vacíos; error bloqueante; sin identificador de haberes (estado de la fachada visible);
  6 parámetros inválidos; detalle del rechazo solo con códigos; cambios de parámetros, textos
  libres, corrida, perfil o hallazgos durante preparación o autorización; desmontaje y
  cancelación; Web Crypto al preparar y al autorizar con reintento manual; operaciones
  obsoletas que fallan; falla del navegador al iniciar la descarga; ambos paneles juntos.
- **Parámetros:** 3 pruebas del panel de captura y 15 de la evaluación (incluida la
  equivalencia con los validadores bancarios en una muestra de valores).
- **Integración:** `PARAMETROS_INVALIDOS` tipado y 8 casos «genera ⇔ los validadores vigentes
  aceptan los parámetros».
- **E2E (5):** circuito completo con los escenarios A y B (no registrados) con validación
  independiente de CBU, importe, CUIL y referencia por R2, totales del R3, SHA y tamaño contra el
  manifiesto, manifiesto sin textos libres, descarga única, compuerta productiva bloqueada y
  sin red externa; Nación y Patagonia en la misma corrida; cambio de parámetro retira el
  resumen; parámetros inválidos. E2E de H2 y F14-E sin cambios, en verde.
- `npm run verify` en verde (01-12-2026): 2230 tests (156 archivos), 50 E2E,
  `check:sensitive` sin hallazgos, `check:dist` OK.

### 9.6 No implementado y riesgos

- No hay una vista previa registro por registro de Nación equivalente a
  `PanelVistaPreviaPatagonia`: la vista previa verificable es el resumen del manifiesto
  (cantidades, totales, correspondencia, SHA). Si se requiere, es trabajo adicional.
- El manifiesto requiere un segundo clic; la app no puede comprobar que el navegador guardó
  los archivos (igual que H2).
- El rechazo `PARAMETROS_INVALIDOS` toca el núcleo de H1 (una comprobación previa con los
  mismos validadores del mapeo); cubierto por la prueba de equivalencia.
- Homologación: BNA-2, BNA-5, BNA-6, BNA-7, BNA-9 y BNA-11 siguen abiertos; ningún TXT es apto
  para presentación sin homologación y autorización del banco.

### 9.7 Alcance de la R2 #5 (verificado en el plugin)

Comprobado en `codex` 1.0.6 (`commands/review.md`, `scripts/lib/git.mjs`): `/codex:review`
admite `--base <ref>` (revisa `<ref>...HEAD`, solo commits) y `--scope
auto|working-tree|branch` (`working-tree`: solo cambios sin commit), sin texto de foco. Las
correcciones de H2 están en `d8118c0` y H3 sin commit: ninguna opción cubre ambas a la vez.
Recomendado: tras la revisión del usuario, commit local de H3 autorizado expresamente y luego
`/codex:review --base 054bbb0` (rango `054bbb0...HEAD`: correcciones de H2 + H3, incluido el
panel común completo). La R2 #5 es la última del cupo de F15 (5 de 5): cualquier corrección
posterior quedaría sin revisión y requeriría una ampliación autorizada y documentada antes de
consumirla (§5).

### 9.8 Commit local para la revisión R2 #5 (01-12-2026)

El usuario autorizó un commit local de H3 **solo para fijar el alcance** de la R2 #5
(alternativa recomendada en §9.7): no es aprobación de Codex, cierre definitivo de H3 ni
homologación bancaria. **H3 queda pendiente de auditoría independiente.** La revisión se
ejecuta con `/codex:review --base 054bbb0` sobre `054bbb0...HEAD` (correcciones P2 de H2 en
`d8118c0` + H3). Foco esperado (el comando no admite texto de foco; se registra para el triage):
independencia entre bancos, ausencia de regresiones en Patagonia por el panel común,
imposibilidad de autorizar descargas obsoletas, correspondencia exacta de TXT y manifiesto con
la corrida validada, validación BNA sin efecto en bytes y sin aceptar parámetros inválidos,
liberación de controles ante errores asíncronos y no exposición de datos personales o
bancarios. Sin push, PR ni merge; H4 no iniciado.

### 9.9 Revisión R2 #5 y correcciones P2 y P3 (01-12-2026)

`/codex:review --base 054bbb0` ejecutada por el usuario (R2 **5** de F15) sobre
`054bbb0...ef99bc3` (correcciones de H2 + H3). La revisión **no** aprueba H3. El usuario
autorizó corregir ambos hallazgos y ampliar el cupo R2 de F15 a 7 (§5, D-106). Las
correcciones están **sin commit y sin revisión Codex posterior**.

**P2 — pérdida de manifiestos entregados** (`src/ui/PanelGeneracionTecnica.tsx`). *Causa:* el
`Blob` del manifiesto de un TXT ya solicitado al navegador se guardaba en el estado del panel
de generación. Ese panel se monta solo con un resultado de conciliación vigente: al cargar otra
liquidación u otro maestro (o cualquier cambio que invalide la conciliación) se desmontaba y el
manifiesto se perdía; además, una segunda entrega lo reemplazaba. Como el TXT es de un solo
uso, el manifiesto de un archivo ya descargado quedaba irrecuperable. *Corrección:* historial de
entregas de la sesión, en memoria, en un proveedor de contexto montado en la raíz de `App`
(`src/ui/historialEntregasTecnicas.tsx`) y un panel propio fuera del condicional de resultado
(`src/ui/PanelEntregasTecnicas.tsx`). El panel de generación registra la entrega en el mismo
turno en que `entregar` solicitó el TXT, solo si la entrega fue efectiva; ya no guarda estado
de entrega propio. Cada entrada tiene un `id` secuencial que nunca se reutiliza (ni tras
limpiar), banco, nombre del TXT, SHA-256, tamaño, nombre del manifiesto y el `Blob` del
manifiesto de esa entrega; **no** contiene el TXT ni sus bytes, de modo que el historial no
puede volver a descargar un TXT ni reutilizar una autorización consumida. Se copia campo por
campo y se congela. Acciones: descargar el manifiesto (clic explícito, repetible), descartar
una entrada y limpiar el historial (con confirmación). Sin localStorage, IndexedDB, cookies ni
red. Sin proveedor, el panel de generación no puede montarse (falla en lugar de descartar en
silencio). El historial se conserva al reiniciar la corrida, cargar la demo o cambiar insumos;
solo se vacía por acción explícita o al cerrar la aplicación.

**P3 — offsets GT200 en React** (`src/ui/PanelParametrosTecnicosBna.tsx`). *Causa:* las ayudas
de los cuatro parámetros citaban registros y posiciones del layout, contra la regla de que la UI
no conoce posiciones. *Corrección:* textos funcionales sin registros ni posiciones. Sin cambios
en `FieldSpec`, `RecordSpec`, serializadores ni validadores. *Observación fuera de alcance:* el
panel de parámetros Patagonia de F14-D (`PanelParametrosEnvioPatagonia.tsx`) también cita
posiciones B.2 en sus ayudas; no se modificó (pendiente a decidir).

**Pruebas.** Nueva `tests/unit/ui/PanelEntregasTecnicas.test.tsx` (13): ids no reutilizados,
copia sin TXT ni propiedades extra, proveedor obligatorio; manifiesto disponible tras
desmontar el panel de generación y tras cambiar la corrida; dos entregas del mismo banco con el
mismo nombre y con nombres distintos sin sobrescribirse, cada una con SHA, tamaño y nombre de
su TXT; Nación y Patagonia coexistiendo; descartar una entrada conserva las demás; limpieza con
confirmación; el historial solo descarga manifiestos (un TXT consumido no se repite); falla del
navegador, falla de Web Crypto y cancelación no registran entregas. P3: prueba del panel de
parámetros y guardrail de fuente sin posiciones ni specs (ambas fallan con la versión anterior).
Guardrails: el panel común solo descarga el TXT y registra la entrega; el historial no
referencia TXT, bytes, autorización ni almacenamiento persistente. Suites H2/H3 adaptadas a los
`data-testid` del historial (`entrega-tecnica-<id>`, `descargar-manifiesto-<id>`,
`descartar-entrega-<id>`) sin reducir aserciones. E2E nuevo: descargar el TXT Nación, cargar
otra liquidación (el panel de generación se desmonta) y recuperar el manifiesto, que coincide en
nombre, tamaño y SHA con el TXT. E2E de H2, H3 y F14-E en verde.

**Próxima revisión.** R2 #6 de 7 sobre estas correcciones. Como son el único cambio sin commit
sobre `ef99bc3` (H3 ya revisado por la R2 #5), `/codex:review --scope working-tree` (cambios
staged, unstaged y archivos sin seguimiento respecto de `HEAD`, opción verificada en el plugin
1.0.6) cubre exactamente su alcance sin necesidad de commit. Queda una R2 (#7) para lo que
surja de esa revisión.
`npm run verify` en verde tras las correcciones: 2246 tests (157 archivos), 51 E2E,
`check:sensitive` sin hallazgos, `check:dist` OK.

### 9.10 Revisión R2 #6 y corrección del P2 de la confirmación de limpieza (01-12-2026)

`/codex:review --scope working-tree` ejecutada por el usuario (R2 **6 de 7** de F15) sobre las
correcciones de §9.9 (sin commit). Un hallazgo **P2** en `src/ui/PanelEntregasTecnicas.tsx`.
La revisión **no** aprueba las correcciones de la R2 #5; la corrección de este P2 está **sin
commit y sin revisión Codex posterior**.

**Causa exacta.** La confirmación de «Limpiar historial» era un booleano local del panel
(`confirmandoLimpieza`) sin relación con el contenido del historial. Al descartar la última
entrega, el panel seguía montado (por el aviso) con el booleano en `true`; los botones se
ocultaban solo porque la lista estaba vacía. Al registrar otro TXT, la lista volvía a tener
elementos y reaparecía «Sí, limpiar», que llamaba a `limpiar()` sin condición y borraba el
manifiesto nuevo, que el operador nunca había pedido limpiar. Lo mismo ocurría si se agregaba o
descartaba una entrega con la confirmación abierta.

**Reproducción.** Tres pruebas de `tests/unit/ui/PanelEntregasTecnicas.test.tsx` fallaron con el
código anterior: abrir la confirmación, descartar la última entrega y registrar otra (la
confirmación reaparecía); abrir la confirmación y registrar otra entrega (Nación + Patagonia);
abrir la confirmación y descartar una entrega.

**Corrección.** El historial lleva una `version` que aumenta con cada alta, descarte efectivo o
limpieza y nunca vuelve atrás. Al pedir la limpieza, el panel guarda la versión que ve el
operador; la confirmación se muestra solo mientras esa versión sea la actual (se oculta en el
mismo render en que cambia el historial, sin `useEffect`). `limpiar(versionConfirmada)` compara
la versión **dentro del actualizador de estado**, sobre el historial vigente al aplicar la
acción: si cambió, devuelve el historial intacto y no borra nada; hace falta una nueva
solicitud explícita. Descartar un id inexistente no cambia la versión.

**Pruebas.** Además de las tres de reproducción: versión estrictamente creciente con cada
cambio; limpieza pura con versión obsoleta que no borra (tras descartar la última y registrar
otra); la misma situación ejecutando `limpiar` directamente por el contexto (conserva el
manifiesto nuevo; con la versión actual, limpia); limpieza sin cambios intermedios; descargas y
descartes individuales y coexistencia Nación/Patagonia siguen cubiertos.

**Próxima revisión.** R2 #7, la **última** del cupo de F15. Si encuentra defectos, sus
correcciones quedarían sin revisión independiente: se detiene el trabajo y se informa (§5); una
nueva ampliación requeriría autorización y justificación previas.

### 9.11 Revisión R2 #7 y corrección del P3 del aviso de limpieza (01-12-2026)

`/codex:review --scope working-tree` ejecutada por el usuario (R2 **7 de 7** de F15, última del
cupo) sobre las correcciones de §9.9 y §9.10 (sin commit). Un hallazgo **P3** en
`src/ui/PanelEntregasTecnicas.tsx`. La corrección está **sin commit y sin revisión Codex
posterior**: Codex no la revisó ni la aprobó.

**Causa exacta.** El proveedor ya rechazaba una limpieza con versión obsoleta (§9.10), pero el
manejador de «Sí, limpiar» llamaba a `limpiar()` y, a continuación y sin condición, fijaba el
aviso «Se limpió el historial». Si una entrega se registraba entre la apertura de la confirmación
y la aplicación efectiva de la limpieza (por ejemplo, en el mismo lote de actualizaciones de
React), el historial conservaba todas las entregas pero la interfaz anunciaba un éxito falso.

**Corrección.** El actualizador puro `limpiarHistorialEntregasTecnicas(historial, versión,
solicitud)` deja en el estado del historial el resultado efectivo de esa solicitud
(`ultimaLimpieza: { solicitud, resultado: 'LIMPIADO' | 'RECHAZADA' }`); en el rechazo conserva
entregas, versión y contador. `limpiar(versión)` asigna el número de solicitud en el manejador
(fuera del actualizador) y lo devuelve. El panel guarda ese número y deriva el aviso del estado
ya aplicado: «Se limpió el historial…» solo con `LIMPIADO` para su solicitud; con `RECHAZADA`,
«No se eliminó ninguna entrega: el historial cambió… volvé a solicitar la limpieza». Sin efectos
dentro de actualizadores (React puede ejecutarlos dos veces) ni `useEffect`; los mensajes no
incluyen datos de la corrida. Las demás acciones del panel (descargar manifiesto, descartar)
reemplazan el aviso de limpieza. Se mantiene la protección de §9.10.

**Pruebas.** Dos pruebas nuevas fallaron con el código anterior (aviso «Se limpió» con las
entregas intactas) y pasan ahora: alta de una entrega Nación con la confirmación abierta y
confirmación aplicada en el mismo lote (no borra nada, informa el rechazo, conserva Patagonia y
Nación); y nueva solicitud explícita tras el rechazo (limpia e informa el éxito). Además: limpieza
exitosa con mensaje correcto; pruebas puras del rechazo (entregas, versión y contador intactos,
resultado registrado por solicitud), del éxito y de la pureza del actualizador.

**Situación metodológica.** Cupo R2 de F15 agotado (7 de 7; R3 1 de 1). D-106 y §5 establecen
que, si una corrección queda sin revisión por falta de cupo, se detiene el trabajo y se informa,
sin excepciones por analogía; `AGENTS.md` admite ampliaciones solo por autorización expresa,
justificada y fijada antes de consumirlas. Por lo tanto, cerrar H2/H3 con esta corrección sin
revisión independiente **no** está permitido por las reglas vigentes sin una decisión expresa y
documentada del responsable: (a) ampliar el cupo de F15 a 8 R2 con justificación y revisar esta
corrección (`/codex:review --scope working-tree`); o (b) modificar documentadamente, para este
caso, la regla de D-106, aceptando el riesgo residual de una corrección P3 de interfaz sin
revisión (cambio documental R2 sobre una decisión de docs/07).

### 9.12 Tercera ampliación del cupo y alcance de la R2 #8 (01-12-2026)

**Autorización expresa del responsable** (01-12-2026), conforme a la excepción de la regla
global de cupos y a `AGENTS.md` §Política Codex: máximo R2 de F15 **8** (antes 7); usadas **7**,
disponible **1**; R3 adversarial **1 de 1**. Justificación técnica en §5. Se fija antes de
consumir la revisión adicional; no reinicia el contador, no es retroactiva ni se extiende a
otras fases o proyectos.

**Estado de las correcciones.** Las correcciones posteriores a la R2 #5 (§9.9: historial de
entregas y offsets GT200), a la R2 #6 (§9.10: confirmación de limpieza ligada a la versión) y a
la R2 #7 (§9.11: aviso de limpieza según el resultado real) **no tienen aprobación de Codex**.
Están sin commit sobre `ef99bc3`.

**Alcance de la R2 #8.** `/codex:review --scope working-tree` revisa los cambios staged,
unstaged y los archivos sin seguimiento respecto de `HEAD` (`ef99bc3`; opción verificada en el
plugin `codex` 1.0.6). Comprobado: el working tree contiene exactamente las correcciones de
§9.9–§9.11, sus pruebas y su documentación (código: `historialEntregasTecnicas.tsx`,
`PanelEntregasTecnicas.tsx`, `PanelGeneracionTecnica.tsx`, `PanelParametrosTecnicosBna.tsx`,
`App.tsx`; pruebas: `PanelEntregasTecnicas.test.tsx`, `arnesEntregasTecnicas.tsx`, suites
unitarias de los paneles H2/H3 y de parámetros Nación, guardrails y E2E de H2/H3), sin archivos
ajenos, rutas protegidas ni datos sensibles. Si la R2 #8 encuentra defectos, sus correcciones
quedarían sin revisión: se detiene el trabajo y se informa (§5).

### 9.13 Revisión R2 #8 y cierre local de H2 y H3 (01-12-2026)

**Auditoría.** `/codex:review --scope working-tree` ejecutada por el usuario (R2 **8 de 8** de
F15; R3 **1 de 1**) sobre las correcciones acumuladas posteriores a las R2 #5 (§9.9), #6
(§9.10) y #7 (§9.11), sin commit sobre `ef99bc3`: **sin hallazgos**. Es una revisión estática
del código: Codex no ejecutó pruebas. No implica aceptación bancaria de los archivos.

**Cadena de revisión.** H1 y H2 (R2 #4, `7e60ce6...054bbb0`); correcciones de H2 y todo H3
(R2 #5, `054bbb0...ef99bc3`); correcciones de la R2 #5 (R2 #6); de la R2 #6 (R2 #7); y las
correcciones acumuladas de las R2 #5–#7 (R2 #8, sin hallazgos). Ninguna corrección queda sin
revisión independiente posterior.

**Decisión del responsable (01-12-2026):** cierre **técnico local** de H2 y H3, sujeto a las
comprobaciones finales: rama `f15-generacion-tecnica-general`, HEAD `ef99bc3`; cambios
pendientes limitados a las correcciones auditadas y su documentación; sin archivos inesperados,
datos sensibles ni cambios en specs, serializadores, golden o compuertas productivas;
`npm run verify` completo en verde sobre el estado final. Commit local único
`fix(finnegans): cerrar correcciones auditadas F15-H2-H3`. Sin push, PR ni merge.

**Lo que el cierre no significa.** No hay homologación bancaria ni autorización de
presentación: los TXT son técnicos, `PENDIENTE_DE_HOMOLOGACION`, `productivo: false`; las
compuertas productivas siguen en `false`; BNA-2, BNA-5, BNA-6, BNA-7, BNA-9, BNA-11, PAT-14 y
los demás pendientes de §3 siguen abiertos. Pendiente fuera de alcance: las ayudas del panel de
parámetros Patagonia (F14-D) citan posiciones B.2 (§9.9). H4 (correcciones, pruebas finales,
documentación y cierre de F15) no se inicia sin instrucción explícita; F15 no tiene cupo Codex
disponible.

---

## 10. H4 — pruebas integrales y cierre técnico (01-12-2026; sin commit)

Autorizado por el usuario el 01-12-2026 sobre `54853ef`. Objetivo: comprobar de punta a punta
la generación técnica de ambos bancos desde Excel sintéticos hasta los TXT y sus manifiestos,
sin funcionalidades nuevas.

### 10.1 Pruebas integrales

Nuevo `tests/e2e/f15-h4-integral.spec.ts` (4 E2E, build de producción, datos sintéticos
generados en ejecución; variantes armadas en memoria con los constructores existentes, sin
modificar `tests/fixtures/synthetic/`):

1. **Ambos bancos desde la misma corrida, con netos cero.** Escenario A no registrado con la
   primera fila de cada banco en neto cero (componentes coherentes con la regla 17):
   importación, selecciones, conciliación cerrada, parámetros de ambos bancos, TXT Nación y TXT
   Patagonia. Por banco: decodificación independiente (docs/04 §2.2 y §3) y correspondencia de
   cada R2 con su fila de origen (Nación: CBU, importe y CUIL; Patagonia: cuenta, importe y tipo
   de liquidación); filas con neto cero ausentes; cantidades y totales (R3 Nación, R0 Patagonia)
   iguales a la suma de los R2 y al manifiesto; ASCII, 200 posiciones por registro, CRLF y CRLF
   final, tamaño = registros × 202; SHA-256, tamaño y nombre del manifiesto iguales al TXT;
   `productivo: false`, `PENDIENTE_DE_HOMOLOGACION`; manifiestos sin CUIL, CBU, cuentas ni
   apellidos de la corrida. La suma de ambos TXT es exactamente el neto de las filas pagadas.
   Compuertas productivas bloqueadas. Luego se carga otra liquidación: los paneles de
   generación se retiran y el historial conserva ambas entregas, cuyos manifiestos se recuperan
   idénticos; el historial no ofrece TXT. Sin tráfico externo.
2. **Bloqueante solo en Nación** (CBU inválido de un empleado Nación): Nación informa errores
   bloqueantes y no genera; Patagonia genera desde la misma corrida.
3. **Cancelación y parámetros cambiados antes de confirmar:** sin descargas ni entregas.
4. **Falla de Web Crypto en el navegador** (`crypto.subtle.digest` rechaza una vez): aviso de
   error interno, panel liberado, sin entrega; el reintento manual genera y descarga.

Los errores asíncronos y las descargas obsoletas durante la autorización (cambio de corrida,
perfil, hallazgos o parámetros; desmontaje) siguen cubiertos por las pruebas unitarias de H2/H3
con el núcleo real; las validaciones de CUIL, CBU, cuentas e importes, por las suites de
conciliación, generación e integración de H1.

### 10.2 Revisión de interfaz

Las ayudas de `src/ui/PanelParametrosEnvioPatagonia.tsx` (F14-D) citaban registros y
posiciones B.2 («R0, posiciones 14–21», etc.), contra `AGENTS.md` (la UI no conoce posiciones).
Se reescribieron sin offsets y con el mismo significado funcional. Se conservan «Concepto del R1»
(rótulo del campo) y «tipo de liquidación (R2)», nombre del concepto en toda la interfaz y
exigido por las pruebas de F14-D. Sin cambios en `FieldSpec`, `RecordSpec`, serializadores ni
validadores. Prueba nueva en `tests/unit/ui/PanelParametrosEnvioPatagonia.test.tsx` (falla con
el texto anterior, pasa con el nuevo).

### 10.3 Hallazgo H4-1 — alcance del conteo de exclusiones (presentación)

*Reproducción:* la prueba integral esperaba `exclusiones.netoCero = 1` en cada manifiesto (una
fila por banco) y obtuvo `2`. *Causa:* las fachadas cuentan todas las filas `EXCLUIDA` de la
corrida; una fila con neto cero se excluye antes de asignarle banco, por lo que el conteo no es
atribuible a un banco. El manifiesto ya documentaba el campo como «filas de la corrida
excluidas» (`src/run/generacionTecnica.ts`): el dato es correcto. El defecto era el rótulo del
resumen de cada banco, «Excluidas (neto cero)», que podía leerse como «de este archivo».
*Corrección acotada:* rótulo «Excluidas de la corrida (neto cero)» en
`src/ui/PanelGeneracionTecnica.tsx`; sin cambios en el manifiesto, la conciliación ni las
fachadas. La prueba integral verifica rótulo y valor (2) en el resumen y en ambos manifiestos.

### 10.4 Validación técnica frente a aceptación bancaria

Las pruebas demuestran que los TXT se construyen desde la corrida, cumplen el layout documentado
en `references/` (docs/04) según las interpretaciones vigentes y corresponden registro por
registro a los pagos conciliados. **No** demuestran que el banco los acepte: siguen abiertos
BNA-2, BNA-5, BNA-6, BNA-7 (día hábil), BNA-9 (fin de línea) y BNA-11, y PAT-14 y los demás de
§3. Ningún TXT es apto para presentación sin homologación y autorización del banco.

### 10.5 Revisión independiente

Los cambios de código de H4 son solo textos de la interfaz (ayudas Patagonia y un rótulo), sin
lógica, importes, bytes ni compuertas: **R1** según `AGENTS.md`, que no prevé Codex para R0/R1.
Las pruebas nuevas no alteran golden. El cupo R2 de F15 está agotado (8 de 8).

### 10.6 Verificación

`npm run verify` en verde (01-12-2026): 2256 tests (157 archivos), 55 E2E (incluidos los 4
integrales de H4), `check:sensitive` sin hallazgos, `check:dist` OK.

### 10.7 Cierre técnico local de F15 (01-12-2026)

**Decisión del responsable:** cierre técnico local de H4 y de F15. H4 se clasifica **R1** (solo
textos de interfaz cubiertos por pruebas) y no requiere nueva auditoría Codex según `AGENTS.md`
(nada en R0/R1), siempre que su alcance sea el informado: comprobado antes del commit (rótulo de
exclusiones en `PanelGeneracionTecnica.tsx` y ayudas de `PanelParametrosEnvioPatagonia.tsx`; sin
cambios en `src/banks`, `src/run`, specs, serializadores, golden, fixtures ni compuertas).

**Estado de F15.** H1 (núcleo, R3), H2 (Patagonia, R2), H3 (Nación, R2) y H4 (pruebas
integrales, R1) completados técnicamente. Pruebas integrales aprobadas para Banco Nación GT200 y
Banco Patagonia B.2 (§10.1). Revisiones Codex: R2 **8 de 8** (ampliaciones autorizadas en
D-106) y R3 **1 de 1**; la última revisión (R2 #8) sin hallazgos. La generación técnica queda
disponible desde cualquier par de Excel compatibles, con las compuertas productivas en `false`.

**Definición de terminado (docs/06).**

| Criterio | Estado |
|---|---|
| `typecheck`, `lint`, unit, e2e, `build` (`npm run verify`) | Cumplido (§10.8) |
| Validación independiente de TXT | Cumplido: decodificadores independientes (docs/04 §2.2 y §3) contra el origen, por registro (§10.1) |
| Matriz trazable | Cumplido para el layout: docs/04 §2.2/§3 (documento, página, estado) y `tests/unit/banks/{bna,patagonia-b2}/trazabilidad.test.ts` |
| Sin bloqueantes abiertos del banco para ese generador | **No cumplido (bancario):** interpretaciones pendientes BNA-2, BNA-5, BNA-6, BNA-7, BNA-9, BNA-11 y PAT-14 y demás de §3; sin campos `BLOQUEADA` que impidan la generación técnica |
| Reporte de riesgos | Cumplido (§9.6, §10.4 y este apartado) |
| Evidencia de homologación antes de producción | **Pendiente (bancario):** no hay homologación; producción no habilitada |

Los criterios técnicos están cumplidos. Los bancarios siguen abiertos por diseño (D-106): los
TXT son técnicos y **no** están homologados ni aptos para presentación. Excepción conocida y
aceptada: la confirmación de que el navegador guardó el archivo no es verificable por la app.

**Pendientes.** Homologación con cada banco (archivos de prueba, respuesta y evidencia); pruebas
manuales en el navegador del operador con datos sintéticos; integración a `main` con
autorización expresa; fuera de alcance de F15: vista previa registro por registro de Nación.

### 10.8 Verificación final de F15

`npm run verify` completo tras los cambios documentales de cierre (01-12-2026): **en verde**.
2256 tests (157 archivos), 55 E2E —incluidos los 4 integrales de H4 (Nación y Patagonia) y los
10 de H2/H3—, `check:sensitive` sin hallazgos (407 archivos), `check:dist` OK.
