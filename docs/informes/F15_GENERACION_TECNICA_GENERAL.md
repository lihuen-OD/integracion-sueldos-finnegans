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

- **Subpaso en curso:** **H0** (documental): implementado, **pendiente de revisión del
  usuario y sin commit**. Cambios: D-106 y P-05 en docs/07 §1/§2.2 y §5; fase F15 en
  docs/05; corrección de BNA-1 y §7 punto 4 en docs/04; notas de vigencia en docs/02, docs/03 y docs/06; este informe; fila del mapa en
  `AGENTS.md`. Sin cambios de código, golden, contratos de bytes ni compuertas.
- **Siguiente:** H1 (núcleo compartido, R3). **No iniciar sin instrucción explícita.**
- **Compuertas productivas:** ambas en `false`; D-106 prohíbe modificarlas o reutilizarlas
  con otro significado (§2).
- **Revisión de H0:** `/codex:review --scope working-tree` ejecutada por el usuario (R2 1 de 3):
  dos P2 documentales en docs/04 (§7 punto 1 y §2.2 campos 9–11 de R2 BNA), **corregidas**
  (§6.1). Las correcciones **no** recibieron otra revisión independiente posterior; entran en
  el diff acumulado de la revisión adversarial de H1, que **todavía no se realizó** y deberá
  comprobar también la coherencia de D-106 y de sus dependencias documentales (docs/02,
  docs/03, docs/04, docs/05, docs/06, docs/07 y este informe).
- **Cupo Codex de F15:** R2 1 de 3 usada (H0); adversarial R3 0 de 1. Reserva en §5.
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
