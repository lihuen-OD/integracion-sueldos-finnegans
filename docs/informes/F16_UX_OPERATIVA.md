# F16 · UX operativa

Rama `f16-ux-operativa`, creada desde `9812093` (cierre técnico local de F15). Decisión de
fase: D-107 (`docs/07`). Objetivo: que el operador cargue los Excel, entienda y corrija los
errores y descargue los TXT y manifiestos de ambos bancos con un flujo de tres pasos, **sin
modificar el motor bancario** (contratos, serializadores, golden/SHA, validaciones bancarias,
reglas de importes y compuertas productivas de F15 quedan intactos).

## Estado vigente

Resumen para retomar (actualizado 02-12-2026).

- **PROYECTO EN PAUSA (02-12-2026, decisión del responsable)** a la espera de las respuestas de
  los bancos; no se desarrollan funcionalidades nuevas. Estado al pausar:
  - **BNA GT200:** TXT técnico generado y probado localmente.
  - **Patagonia B.2:** TXT técnico generado y probado localmente, con abreviación automática
    de nombres (D-108, §9).
  - Según el responsable, ambos archivos fueron **enviados a los bancos para validación
    técnica**.
  - **Pendiente:** recibir las respuestas, confirmar criterios (incluida la aceptación de las
    abreviaciones, PAT-9) y definir el procedimiento de importación en cada banco.
  - La generación para **pagos reales sigue sin homologar**; compuertas productivas cerradas.
  - Punto de recuperación: commit de pausa en `f16-ux-operativa`, publicado en GitHub; sin PR
    ni merge a `main`.

- **F16-A cerrado localmente** con commit `f5facbc` (§3; R1, sin revisión Codex).
- **F16-B cerrado localmente** (§4) con un único commit local autorizado por el responsable
  el 01-12-2026 (sin push, PR ni merge), con `npm run verify` en verde. Revisiones R2 #1–#5
  sobre F16-B, todos sus hallazgos corregidos (§4.8–§4.12), más una auditoría propia integral
  (§4.11.2). Las correcciones de la R2 #4, la auditoría y la R2 #5 tienen **pruebas
  satisfactorias pero no revisión independiente**; la R2 #5 cerró con una revisión propia
  acotada a las interacciones modificadas (§4.12.3). La conciliación sigue siendo explícita.
- **F16-C, F16-D y F16-E cerrados localmente** (02-12-2026) con un único commit local
  autorizado por el responsable (sin push, PR ni merge): conciliación automática (§5), archivo
  de avance sin datos personales (§6) y pruebas integrales (§7), con `npm run verify` en verde.
  Revisión adversarial R3 (1 de 1): tres hallazgos en F16-D, corregidos (§6.3). Las
  correcciones posteriores a la R3 tienen **pruebas satisfactorias pero no revisión
  independiente adicional** (decisión del responsable: sin otra revisión antes del commit).
- **F16 cerrada localmente**; sin integrar a `main`. Pendiente de evaluación futura: §5.2.
- **Cupo Codex F16:** ≤ **7** R2 (ampliado de 3 a 5 y de 5 a 7 el 01-12-2026 por autorización
  expresa del responsable, §4.10.3 y §4.11.4) y ≤ 1 R3. Usadas: **5 R2** (R2 #1–#5 sobre
  F16-B) y **1 R3** (F16-C/D/E). Disponibles: **2 R2**, 0 R3.
- **D-108 implementado sin commit** (02-12-2026, decisión expresa del usuario, §9): los
  nombres Patagonia de más de 20 posiciones se abrevian automáticamente y se escriben en el
  TXT técnico para la prueba de homologación; vista previa, resumen previo a la descarga y
  bytes usan la misma función. `npm run verify` en verde. Sin revisión Codex (pendiente de
  decisión del usuario; el cupo R3 de F16 está agotado).
- **Pendiente:** revisión del usuario de D-108; evaluación futura de §5.2; integración a
  `main` solo con autorización.

---

## 1. Alcance y decisiones (D-107)

Autorizado por el responsable el 01-12-2026, tras la auditoría UX inicial:

1. Rama `f16-ux-operativa` desde `9812093`; F15 no se altera.
2. Flujo de tres pasos: **Cargar → Revisar y corregir → Descargar**.
3. Conciliación automática después de guardar correcciones o decisiones, reutilizando los
   controles de vigencia y obsolescencia existentes.
4. Navegación directa desde una incidencia al empleado y al campo editable.
5. Aviso de salida con trabajo pendiente, como protección básica: **no garantiza
   recuperación** (el navegador puede omitirlo y no cubre cierres forzados).
6. Archivo de sesión exportable/restaurable: solo **diseño** (§6); implementación sujeta a
   evaluación de privacidad, decisión documental específica y revisión de seguridad.
7. Cupo Codex F16: ≤ 3 R2 y ≤ 1 R3; ampliaciones solo con justificación y autorización
   expresa.
8. Se conservan contratos, validaciones bancarias, serializadores, golden y compuertas de F15.

Etapas: A (catálogo de mensajes) → B (navegación) → C (corrección directa y conciliación
automática) → D (sesión, condicionada) → E (pruebas operador Excel→TXT). Una etapa por vez.

Riesgo por etapa: A R1; B R1 con partes R2 (paneles de descarga y confirmación); C R2
(conciliación y vigencia); D R3 si se implementa el archivo de sesión; E R1.

## 2. Diagnóstico que motiva la fase (resumen)

Causas reales relevadas sobre `9812093` (detalle en la entrega de auditoría):

- Página única con cinco secciones ancladas y bloque sintético (`src/ui/App.tsx`).
- Guardar una corrección invalida la conciliación (`resultado = null`) y desmonta la tabla y
  la ficha del empleado; hay que volver a conciliar a mano y reencontrar al empleado.
- Incidencias sin camino a la corrección: `PanelIncidencias` no ofrece acciones; la ficha no
  vincula `incidencia.campo` con el campo editable; los rechazos de generación muestran
  códigos internos.
- Aviso de homologación repetido en seis lugares; parámetros, estado, vista previa,
  generación e historial por banco dispersos.
- Recarga: se pierde todo, sin aviso. Reemplazar Finnegans descarta selecciones y reemplazar
  el maestro descarta ediciones sin advertencia previa.

## 3. F16-A — catálogo de mensajes de incidencia (implementado)

### 3.1 Archivos

| Archivo | Cambio |
|---|---|
| `src/ui/mensajesIncidencia.ts` | Nuevo. Catálogo y funciones puras. |
| `tests/unit/ui/mensajesIncidencia.test.ts` | Nuevo. 89 casos. |

Sin cambios en `src/run`, `src/banks`, `src/reconciliation`, `src/domain`, golden ni
paneles existentes.

### 3.2 Contrato

- `mensajeIncidencia(incidencia, filas)` → `MensajeIncidencia` para cada incidencia de
  conciliación (`CodigoIncidencia`, 30 códigos en `CATALOGO_INCIDENCIAS`, exhaustivo por tipo
  y por prueba).
- `mensajeProblemaPatagonia(problema, filas)` para los códigos **propios** de la vista previa
  Patagonia que no son `CodigoIncidencia` (`CATALOGO_PATAGONIA`, 24 códigos: nombre bancario,
  campos de cuenta, provincia, incidencias que frenan el pago, neto ausente, tipo de
  liquidación, loteo). Los problemas de la vista previa con código de conciliación se
  muestran con el catálogo principal a través de su `incidenciaId`.
- `MensajeIncidencia`: `gravedad` (`BLOQUEA`, `REVISAR`, `INFORMACION`, `RESUELTA`),
  `titulo`, `consecuencia`, `solucion`, `banco`/`etiquetaBanco`, `alcance`, `campo`,
  `empleado`, `ubicacion`, `correccion`, `etiquetaAccion` y `tecnico` (código, motivo,
  detalle del motor: solo para «Detalles técnicos»).
- `DestinoCorreccion`: `EDITAR_CAMPO` (refFila + campo), `DECIDIR` (incidenciaId + tipo de
  decisión), `CONFIGURAR_TIPO_HABERES` (banco), `VER_INCIDENCIA`, `REEMPLAZAR_ARCHIVO`
  (archivo + instrucción con hoja/fila/columna) y `SIN_ACCION`.

### 3.3 Garantías (cubiertas por pruebas)

1. **Nada se recalcula:** nivel, alcance, resolubilidad y resolución vienen del motor. La
   gravedad visible es una traducción del nivel; la consecuencia, del nivel y el alcance.
2. **Empleado solo por identidad exacta de fila:** una ref de Finnegans debe coincidir en
   archivo, hoja y fila con la línea; una ref del maestro, con el registro cruzado de esa
   línea. Nunca por nombre, CUIL ni índice. Sin coincidencia → `NINGUNO`; varias filas →
   `VARIOS` sin elegir una. La referencia devuelta es la `SourceRef` de la línea (estable).
3. **Incidencias globales sin fila** no se asocian a empleados ni ofrecen edición.
4. **Edición solo si existe:** `EDITAR_CAMPO` únicamente para `CAMPOS_EDITABLES_MAESTRO` y
   `PAT_NOMBRE_BANCARIO` (D-066, D-096, F14-C) y solo si la fila única tiene registro del
   maestro. Identidad (CUIL, legajo) nunca editable. Si no, se indica el Excel a corregir.
5. **Decisión solo si el motor la admite:** `DECIDIR` solo con `incidencia.resoluble`
   presente y sin `resolucion`. Sin `resoluble`, la solución no sugiere confirmar ni elegir
   banco.
6. **Sin valores observados:** ningún texto incluye `valores` (CUIL, CBU, importes); solo
   etiquetas y ubicaciones (regla 10).
7. **Coherencia de acción:** hay botón si y solo si hay destino; si no hay edición, la
   solución no remite a la ficha del empleado.

### 3.4 Matriz de destinos

| Código | Destino |
|---|---|
| `CBU_FALTANTE`, `CBU_INVALIDO`, `DATO_PATAGONIA_FALTANTE`, `DATO_PATAGONIA_INVALIDO` | `EDITAR_CAMPO` (campo de la incidencia); sin registro o campo no editable → reemplazar maestro |
| `BANCO_VACIO`, `LEGAJO_NO_COINCIDE`, `NETO_NO_CUADRA_COMPONENTES` | `DECIDIR` si `resoluble`; si no, reemplazar Finnegans o maestro |
| `LIQUIDACION_SIN_MAPEO` | `CONFIGURAR_TIPO_HABERES` del banco del alcance; global → sin acción |
| `ESTRUCTURA_INVALIDA`, `COLUMNA_DESCONOCIDA`, `FORMULA_EN_CELDA`, `CELDA_NUMERICA_EN_TEXTO`, `TIPO_CELDA_INVALIDO`, `CAMPO_REQUERIDO_FALTANTE`, `CUIL_INVALIDO` | Reemplazar el archivo de la ref |
| `VERSION_MAESTRO_NO_SOPORTADA`, `CUIL_REPETIDO_MAESTRO`, `LEGAJO_REPETIDO_MAESTRO`, `SIN_MAESTRO` | Reemplazar maestro |
| `CUIL_REPETIDO_FINNEGANS`, `IMPORTE_INVALIDO`, `NETO_NEGATIVO`, `BANCO_NO_SOPORTADO`, `BANCO_INCOMPATIBLE_MAESTRO`, `LEGAJO_NOMBRE_INCONSISTENTE` | Reemplazar Finnegans |
| `FILAS_VACIAS_IGNORADAS`, `HOJA_FINNEGANS_OCULTA`, `NETO_CERO`, `MAESTRO_SIN_LIQUIDACION`, `DECISION_NO_APLICADA` | Sin acción (informativos o se resuelven en la incidencia original) |
| Nombre Patagonia (`NOMBRE_*`, `DECISION_REQUERIDA`, `DECISION_INVALIDA`) | `EDITAR_CAMPO` `PAT_NOMBRE_BANCARIO`; sin registro → reemplazar maestro |
| `CAMPO_PATAGONIA_*`, `PROVINCIA_INCOMPATIBLE` | `EDITAR_CAMPO` (campo o provincia); sin campo → reemplazar maestro |
| `INCIDENCIA_*`, `INCIDENCIA_RESOLUBLE` | `VER_INCIDENCIA` |
| `TIPO_LIQUIDACION_SIN_SELECCION` | `CONFIGURAR_TIPO_HABERES` Patagonia |
| `NETO_AUSENTE` | Reemplazar Finnegans |
| `LOTEO_PATAGONIA_SIN_RESOLUCION` | Sin acción (consultar al responsable técnico) |

`BANCO_INCOMPATIBLE_MAESTRO` se dirige al Excel y no a la edición aunque el campo sea
bancario: no está demostrado que editar el maestro lo resuelva (criterio conservador).

### 3.5 Riesgos de F16-A

- El catálogo no está conectado: hasta F16-B/C el operador sigue viendo los textos actuales.
- Los textos de la vista previa Patagonia asumen la gravedad por código (datos → bloquea;
  decisiones → revisar; provisorios → información con «revisalo»); los provisorios no
  afirman bloqueo ni habilitación. F16-C debe verificar contra el estado de la vista previa.
- `mensajeIncidencia` exige `filas` de la MISMA conciliación; con filas de otra corrida
  podría asociar una fila con igual hoja y fila. F16-C solo lo invoca con el resultado
  vigente.

## 4. F16-B — navegación de tres pasos (implementado, sin commit)

### 4.1 Cómo funciona

- **Un paso por vez.** `App.tsx` muestra `Cargar`, `Revisar y corregir` o `Descargar`; los
  otros dos quedan **montados y ocultos** (`hidden`), así no se pierden borradores de
  selección, el formulario de empresa ni las preparaciones de F15 al navegar. La barra de
  pasos (`ProgresoPasos`, ahora con botones) informa el estado real de cada paso: qué falta
  cargar, cuántos tipos de haberes faltan, cuántos problemas abiertos hay y cuántos bancos
  están listos.
- **Barra de conciliación** visible en los tres pasos: «Conciliar ahora / nuevamente», con el
  mensaje de por qué los resultados no están al día. Conciliar desde Cargar lleva a Revisar.
- **Cargar:** liquidación, maestro (con «Descargar maestro con mis cambios»), configuración
  de la empresa y **tipos de haberes** de ambos bancos (antes paso 2), con insignia
  «N sin elegir / Completo».
- **Revisar y corregir:** resumen (`PanelResumen`), decisiones pendientes (`PanelAccion`),
  **problemas** (`PanelProblemas`, nuevo), tabla con búsqueda y filtros por banco y estado,
  ficha del empleado y, plegados, el historial de decisiones y el detalle técnico de todas las
  incidencias (`PanelIncidencias`).
- **Descargar:** una tarjeta por banco (`TarjetaBancoDescarga`, nueva) con pagos, importe
  total, estado («Listo para preparar», «Necesita correcciones», «Faltan datos de envío»,
  «Falta la configuración de la empresa», «Sin pagos», «Falta validar»), acceso a Revisar si
  hay problemas, sus parámetros de envío y el `PanelGeneracionTecnica` de F15. Debajo, el
  historial de entregas. Plegados: detalles técnicos por banco (vista previa Patagonia y
  salidas productivas bloqueadas), estado de conciliación por banco y «Pruebas de formato»
  (descargas sintéticas y TXT de prueba F14-E).
- **Un único aviso de homologación** (banda superior). Se eliminaron el pie, el aviso del
  paso 5, el bloque «Descarga de archivos bancarios (producción)» visible, la caja de pruebas
  sintéticas, la tarjeta «Qué revisa la validación» y textos repetidos de los paneles.

### 4.2 Errores y corrección

- `PanelProblemas` usa el catálogo F16-A sobre el resultado vigente y los problemas propios
  de la vista previa Patagonia (`problemasPropiosPatagonia`, sin duplicar los que remiten a
  una incidencia de conciliación; los demás se cuentan y se indica dónde verlos). Agrupa por
  gravedad, código, título y banco; ordena Bloquea → Para revisar; información y resueltas
  quedan plegadas. Cada caso muestra empleado y legajo solo si la identificación es exacta.
- Acciones (`accionar` en `App`), solo navegación — **no aplican cambios**:
  `EDITAR_CAMPO` abre la ficha por `SourceRef` y abre el campo en edición con foco;
  `DECIDIR` lleva a la tarjeta de la decisión en `PanelAccion`; `CONFIGURAR_TIPO_HABERES`, a
  la selección del banco en Cargar; `REEMPLAZAR_ARCHIVO` muestra la instrucción y lleva a la
  tarjeta del Excel; `VER_INCIDENCIA` abre la ficha o la lista.
- La ficha se identifica por la referencia de la línea de Finnegans (nunca por índice). Tras
  guardar, el resultado se invalida como en F15 y se informa «Dato guardado. Volvé a
  conciliar»; al conciliar, la ficha del mismo empleado se reubica por referencia. Nada se
  presenta como «corregido» antes de la conciliación.
- La ficha muestra las incidencias con el texto del catálogo y su solución.
- `PanelAccion` ubica al empleado con `empleadoDeRefs` (identidad exacta); antes comparaba solo
  el número de fila, sin archivo ni hoja.
- Los rechazos de generación muestran el mensaje humano; el detalle con códigos queda en
  «Detalles técnicos del rechazo».

### 4.3 Reemplazo de archivos

Al elegir un Excel cuando ya hay uno cargado, el archivo se **lee** pero no se aplica: si hay
trabajo que se perdería, `ZonaCarga` muestra la lista y pide «Reemplazar y descartar» o
«Cancelar y conservar el actual». Mientras está pendiente, la corrida no cambia.

| Reemplazo | Se pierde (y se avisa) | Se conserva |
|---|---|---|
| Liquidación de Finnegans | Selecciones aplicadas de Banco Nación y Banco Patagonia; decisiones que pueden dejar de aplicarse | Maestro y sus cambios, configuración, parámetros de envío, historial de manifiestos |
| Maestro | Cambios hechos en la app (con indicación de descargar antes el maestro con cambios); decisiones que pueden dejar de aplicarse | Liquidación, selecciones, configuración, parámetros, historial |
| Configuración de la empresa | Sin confirmación (no descarta datos; invalida la conciliación como antes) | Todo lo demás |

En ambos casos los resultados vigentes y cualquier TXT preparado sin descargar se descartan
(se recalculan al conciliar); los borradores no aplicados de selección también se reinician.
La primera carga nunca pide confirmación.

### 4.4 Aviso de salida

`AvisoSalida` registra `beforeunload` solo si hay liquidación, maestro, configuración o
entregas en el historial; se retira al desmontar o al quedar sin trabajo. Las descargas usan
enlaces con `download` y no lo disparan. Es una protección básica: el navegador puede no
mostrarlo y no evita cierres forzados; **no hay recuperación automática** ni persistencia.

### 4.5 Pruebas

| Archivo | Cobertura |
|---|---|
| `tests/unit/ui/AppF16B.test.tsx` (nuevo) | Conciliar lleva a Revisar; estados independientes por banco; problema humano con empleado y legajo; código solo en detalles; «Corregir» abre y enfoca el campo; guardar no se presenta como corrección; al conciliar se reubica la ficha y desaparece el problema; reemplazo del maestro con confirmación (cancelar conserva, confirmar descarta); primera carga sin confirmación; `beforeunload` solo con trabajo y retirado al desmontar |
| `tests/unit/ui/PanelProblemas.test.tsx` (nuevo) | Agrupado, orden por gravedad, «Ver todos», destino exacto de «Corregir», global sin empleado ni edición, problemas propios de Patagonia |
| `tests/unit/ui/estadoDescarga.test.ts` (nuevo) | Todos los estados de la tarjeta y la independencia entre bancos |
| `tests/e2e/f16-b-operador.spec.ts` (nuevo) | Recorrido completo en el build de producción: error → empleado → «Corregir» → guardar → conciliar → ambos bancos listos → TXT y manifiestos → historial conservado al navegar → aviso al intentar salir con trabajo; sin trabajo, sin aviso |

Adaptaciones de pruebas existentes (sin debilitar aserciones): las pruebas navegan como el
operador (`tests/e2e/navegacion.ts`: `irAPaso`, `abrirDesplegable`) antes de interactuar con
elementos de otro paso o plegados; los reemplazos con trabajo confirman y además verifican la
lista de pérdidas; las aserciones de la estructura de cinco pasos se reemplazaron por las de
tres pasos (un paso visible, nombres de los pasos, aviso único, «Pruebas de formato» plegado);
«Configurar tipos de haberes» pasa a la insignia de la sección en Cargar con la misma
exigencia (parcial ≠ completo). Ninguna aserción de bytes, golden, SHA, manifiesto,
vigencia, un solo uso ni compuertas cambió.

### 4.6 Alcance recomendado para la R2 #1 de F16

`/codex:review --base f5facbc` sobre el working tree de F16-B, con foco en:
`src/ui/App.tsx` (montaje de `PanelGeneracionTecnica*` dentro de las tarjetas, invalidación
de la conciliación, ficha por referencia, `accionar`, `perdidasAlReemplazar`, `AvisoSalida`),
`src/ui/ZonaCarga.tsx` (reemplazo pendiente sin efectos hasta confirmar),
`src/ui/PanelGeneracionTecnica.tsx` y `src/ui/PanelEntregasTecnicas.tsx` (solo presentación:
verificar que los controles de vigencia, confirmación y entrega no cambiaron),
`src/ui/PanelProblemas.tsx`, `src/ui/mensajesIncidencia.ts` (índice por fila),
`src/ui/estadoDescarga.ts` y `src/ui/PanelAccion.tsx`.

### 4.7 Riesgos y pendientes de F16-B

- La conciliación sigue siendo manual: tras guardar, los problemas y la tabla desaparecen
  hasta conciliar (lo resuelve F16-C).
- «Listo para preparar» es una lectura de readiness, vista previa y parámetros: la
  preparación vuelve a verificar todo y puede rechazar (se informa en la tarjeta).
- Los problemas de la vista previa Patagonia con código de conciliación no se repiten en la
  lista; se informa cuántos hay y dónde verlos.
- Los pasos ocultos siguen montados: el costo de renderizado es el mismo que la página única
  de F15 (medido en `escala.spec.ts`, 5.000 filas).
- `PanelResumen`, `PanelReadiness`, la vista previa y el editor conservan textos propios de
  F14/F15 que pueden simplificarse más (pendiente de bajo riesgo, fuera de este alcance).

### 4.8 Revisión Codex R2 #1 y correcciones (01-12-2026)

`/codex:review` sobre el working tree de F16-B (R2 1 de 3 de F16), ejecutada por el usuario:
cinco hallazgos P2, todos corregidos con autorización expresa. Las correcciones no están
revisadas por Codex. Cada prueba nueva se verificó por mutación: reintroducido el defecto, la
prueba falla; restaurada la corrección, pasa.

| P2 | Causa exacta | Corrección | Prueba que lo reproduce |
|---|---|---|---|
| 1 · Pérdidas desactualizadas al confirmar | `ZonaCarga` guardaba la lista calculada al leer el archivo y `confirmarReemplazo` la aplicaba sin volver a evaluar; además la evaluación usaba la función capturada al iniciar la lectura asíncrona | `evaluarReemplazo` devuelve pérdidas y una **firma** (generación + identidad del estado de la corrida + firmas de borradores). Al confirmar se evalúa contra la corrida vigente (referencia actualizada en cada render confirmado); si la firma cambió, no se aplica, se muestra la lista nueva («La corrida cambió…») y se exige otra confirmación. El pendiente vive en una referencia que se limpia en el mismo turno (un segundo clic no aplica dos veces) | `AppF16BR2.test.tsx` · P2-1 (corrección hecha con la confirmación pendiente: la confirmación vieja no reemplaza, lista con 2 cambios, cancelar conserva la versión 2) |
| 2 · Reinicio con reemplazo pendiente o lectura en curso | `reiniciar` no reiniciaba el estado interno de `ZonaCarga` y las lecturas asíncronas llamaban a `cargarFinnegans`/`cargarMaestro` al terminar, aunque la corrida ya fuera otra | `App` abre una **generación** nueva en cada reinicio: `ZonaCarga` se remonta (descarta pendientes y prellenado), sus lecturas verifican que siga montada tras cada `await`, y `cargarFinnegans`, `cargarMaestro`, `cargarPerfil` y la demo ignoran llamadas de una generación anterior. El historial de manifiestos no se toca | `AppF16BR2.test.tsx` · P2-2 y `AppF16BR2Asincrono.test.tsx` (lectura retenida, reinicio, liberación: la corrida nueva sigue vacía; control sin reinicio sí carga) |
| 3 · Borradores de tipos de haberes no advertidos | Las elecciones no aplicadas vivían solo en el estado interno de los paneles de selección; `perdidasAlReemplazar` miraba solo las selecciones aplicadas | Los paneles informan la firma de su borrador (`notificarBorrador`: elecciones hechas sin aplicación vigente o con aplicación rechazada). Reemplazar la liquidación los lista aparte de las aplicadas; cancelar no remonta el panel y los conserva | `AppF16BR2.test.tsx` · P2-3 (borrador advertido y conservado al cancelar; aplicada sin cambios no se informa como borrador) y `AppTipoLiquidacionPatagonia.test.tsx` (borrador Patagonia) |
| 4 · Origen del TXT oculto | En F16-B la línea «Origen» pasó a «Detalles técnicos» | «Origen» vuelve al resumen visible con identificadores breves (8 caracteres de la huella SHA-256, sin datos personales) de la liquidación y el maestro, versión del maestro y decisiones; el paso Cargar muestra los mismos identificadores. Las huellas completas quedan en «Detalles técnicos». La confirmación usa la misma preparación que muestra el resumen (sin cambios de control) | `tests/e2e/f16-b-operador.spec.ts` (origen visible igual al de Cargar y al del manifiesto entregado, para ambos bancos) |
| 5 · «Sin pagos» sobre un bloqueo global | `estadoDescarga` evaluaba `SIN_REGISTROS` antes que `CONCILIACION_GLOBAL_NO_CERRADA`, contra el orden de `readiness.ts` | La tarjeta usa `readiness.estado` (precedencia del motor, sin reglas propias). Estado nuevo `BLOQUEO_GENERAL` («Requiere revisión») con acceso a Revisar | `estadoDescarga.test.ts` con la readiness real: ambos motivos presentes → «Requiere revisión» en los dos bancos |

#### 4.8.6 Recomendación para la R2 #2

`/codex:review --scope working-tree` (base `f5facbc`), con foco en las correcciones:
`src/ui/ZonaCarga.tsx` (firma, referencia del pendiente, montaje), `src/ui/App.tsx`
(`evaluarReemplazo`, generación, `notificarBorrador*`, reinicio), los dos paneles de
selección (`firmaBorrador` y su efecto), `src/ui/PanelGeneracionTecnica.tsx` (fila «Origen»)
y `src/ui/estadoDescarga.ts`. Quedaría 1 R2 de reserva para el cierre de F16-C.

### 4.9 Revisión Codex R2 #2 y correcciones (01-12-2026)

R2 2 de 3 de F16, ejecutada por el usuario: dos P2 y un P3, corregidos con autorización
expresa; sin revisión Codex posterior. Pruebas verificadas por mutación (defecto reintroducido
→ falla; corrección restaurada → pasa).

#### 4.9.1 Contrato real del nombre Patagonia

- **TXT técnico** (`generarTecnicoPatagonia` → `completarEvaluacionTecnica` →
  `erroresNombresPatagonia`): construye el campo R2 35–54 **solo** con Apellido + Nombre de
  Finnegans (`construirNombrePatagonia`, `DECISION_NOMBRE_PATAGONIA_PRODUCTIVA`: orden
  APELLIDO NOMBRE, sin truncar). Vacío, caracteres no admitidos o más de 20 posiciones →
  rechazo `NOMBRE_PATAGONIA_INVALIDO`. **No lee** `PAT_NOMBRE_BANCARIO`.
- **Vista previa** (`vistaPreviaPatagonia`): para más de 20 posiciones muestra, en forma
  provisional, el nombre alternativo válido del maestro o una propuesta automática de
  abreviación; ninguna de las dos se aplica ni habilita el TXT (PAT-9/P-14 pendiente). Para
  caracteres o vacío indica corregir el origen.
- **Clasificación en la interfaz:**
  - lo que el alternativo sí resuelve: solo un **alternativo inválido** (dato del maestro):
    «Corregir» abre ese campo y aclara que no habilita el TXT;
  - lo que depende del nombre original: todos los demás bloqueos de nombre → «Cómo
    corregirlo» con el dato «Apellido y Nombre (Finnegans)», la ubicación de origen y la
    navegación a Cargar (el reemplazo advierte pérdidas);
  - lo que requiere intervención externa: regla de nombre no disponible o inválida
    (`DECISION_REQUERIDA`, `DECISION_INVALIDA`) y, si el nombre largo es correcto, una regla
    de representación aprobada por el banco (se indica consultar al responsable técnico).
- El rechazo de la generación por nombre muestra esa causa y su solución. La nota de la ficha
  del empleado aclara que el alternativo solo se muestra en la vista previa.
- Revisión del resto del catálogo F16-A: CBU, datos de cuenta Patagonia, provincia, tipos de
  haberes y decisiones sí los toma el generador desde la corrida (maestro vigente, selecciones
  y decisiones; probado por los E2E de F15 y F16). No se hallaron otras contradicciones.

#### 4.9.2 Hallazgos

| Hallazgo | Causa exacta | Corrección | Prueba que lo reproduce |
|---|---|---|---|
| P2-1 · Nombre Patagonia | `CATALOGO_PATAGONIA` asignaba `EDITAR_NOMBRE` (editar `PAT_NOMBRE_BANCARIO`) a los bloqueos del nombre de origen, aunque el generador no usa el alternativo | Formas nuevas `NOMBRE_FINNEGANS` y `EXTERNA` (§4.9.1); textos que nombran el dato real; rechazo de generación específico; nota del editor aclarada | `mensajesIncidencia.test.ts` (cada bloqueo de origen → Finnegans, nunca edición; alternativo inválido → edición con aclaración; reglas externas → sin acción), `PanelProblemas.test.tsx` y `tests/e2e/f16-b-nombre-patagonia.spec.ts` (editar solo el alternativo sigue rechazado; reemplazar Finnegans corregido prepara el TXT) |
| P2-2 · Lecturas fuera de orden | `ZonaCarga` no identificaba cada selección: una lectura vieja que terminaba después podía publicar su candidato, su error o aplicar la carga | Identificador monotónico por origen; cada selección invalida las anteriores del mismo origen; verificación tras cada `await` (además del desmontaje y la generación de reinicio); la confirmación muestra el nombre del archivo y revalida que siga siendo la selección más reciente | `AppF16BR3.test.tsx` · P2-2 (dos lecturas retenidas liberadas en orden inverso: primera carga queda la segunda; con trabajo, solo la segunda queda pendiente, cancelar conserva el vigente y confirmar aplica la segunda) |
| P3 · Estado de Cargar | El estado del paso se calculaba con archivos y tipos de haberes; el texto, con archivos y configuración: podía decir «Completado · Falta: configuración de la empresa» | Función única `estadoPasoCargar` (`src/ui/estadoCarga.ts`) para estado, faltantes y texto | `estadoCarga.test.ts` (configuración faltante, archivos faltantes, completo, y que estado y texto nunca se contradicen) y `AppF16BR3.test.tsx` · P3 |

#### 4.9.3 Recomendación para la R2 #3 (última del cupo)

`/codex:review --scope working-tree` (base `f5facbc`) con foco en: `src/ui/mensajesIncidencia.ts`
(catálogo de nombres Patagonia), `src/ui/PanelGeneracionTecnica.tsx` (`textoRechazo`),
`src/ui/ZonaCarga.tsx` (solicitudes, pendiente y confirmación), `src/ui/estadoCarga.ts` y su uso
en `App.tsx`. Al usarla se agota el cupo R2 de F16: F16-C necesitaría una ampliación expresa.

### 4.10 Revisión Codex R2 #3 y correcciones (01-12-2026)

R2 3 de 3 de F16 (cupo agotado), ejecutada por el usuario: dos P2 y dos P3, corregidos con
autorización expresa; **sin revisión Codex posterior**. Pruebas verificadas por mutación
(defecto reintroducido → falla; corrección restaurada → pasa), salvo P3-3, cuya prueba falla
con la versión anterior por diseño (el nombre del archivo se mostraba).

| Hallazgo | Causa exacta | Corrección | Prueba que lo reproduce |
|---|---|---|---|
| P2-1 · Pendientes por origen | `ZonaCarga` tenía un único reemplazo pendiente y un único aviso: elegir el otro archivo reemplazaba o borraba el candidato anterior | Pendientes y avisos **independientes por origen** (referencia + estado), cada confirmación dentro de la tarjeta de su archivo, con su origen y su candidato; se revalida por separado (confirmar uno cambia la firma de la corrida y obliga a reconfirmar el otro); cancelar uno no toca el otro; se retira en el mismo turno (no se aplica dos veces); reinicio y desmontaje limpian ambos; solo la última solicitud de cada origen publica | `AppF16BR4.test.tsx` · P2-1 (ambos pendientes, cancelar uno conserva el otro, nuevas selecciones no cruzan orígenes, confirmar uno revalida el otro, reinicio limpia ambos) |
| P2-2 · Alternativos de varios empleados | La vista previa agrupa las filas con alternativo inválido en un problema con varias refs; el catálogo no hallaba un empleado único y caía a «reemplazar el maestro» | `problemasPropiosPatagonia` presenta un caso por fila para los problemas que se corrigen por empleado (nombre, datos de cuenta, provincia); los de toda la corrida (loteo, tipo de liquidación) quedan en un caso. El grupo conserva el total; «Corregir» solo si el empleado tiene registro del maestro, y abre su `PAT_NOMBRE_BANCARIO`. El texto aclara que no habilita el TXT. No cambia el resultado bancario | `nombrePatagoniaR3.test.tsx` · P2-2 (tres empleados: un caso cada uno, «Corregir» al empleado correcto, sin registro no hay edición; alternativo ≠ nombre de Finnegans) |
| P3-3 · Nombre del archivo | La confirmación mostraba `file.name`, que puede contener CUIL, CBU u otros identificadores | El candidato se identifica por su huella (8 caracteres de SHA-256, el mismo esquema que el paso Cargar) junto al identificador del archivo vigente; el nombre no se guarda ni se muestra. No hay otra superficie de F16-B que muestre nombres de archivos | `AppF16BR4.test.tsx` · P3 (nombre con CUIL y CBU sintéticos generados en ejecución: no aparece en la página; se muestra el identificador) |
| P3-4 · Nombre largo correcto | El rechazo por nombre tenía un solo texto para todos los códigos y el catálogo sugería corregir el Excel también para nombres válidos de más de 20 posiciones | `textoRechazoNombrePatagonia` distingue por los códigos reales de `erroresNombresPatagonia`: vacío/caracteres → revisar el dato de Finnegans; válido pero largo → representación aprobada por el banco, sin alterar el dato real; regla no disponible → responsable técnico; siempre aclara que el alternativo no participa. En el catálogo, la forma `NOMBRE_LARGO` no ofrece acción. El alternativo inválido sigue corrigiéndose en el maestro | `nombrePatagoniaR3.test.tsx` · P3 (tres casos y combinados) y `tests/e2e/f16-b-nombre-patagonia.spec.ts` (empleado con caracter inválido → «Ir a Cargar»; empleado con nombre largo → sin acción; editar el alternativo no habilita; reemplazar Finnegans corregido prepara el TXT) |

#### 4.10.1 Pruebas ajustadas

`mensajesIncidencia.test.ts` separa los bloqueos de nombre de origen inválido (reemplazar
Finnegans) de los de nombre largo (sin acción); `AppF16BR3.test.tsx` compara el identificador
por huella en lugar del nombre del archivo. Ninguna aserción se eliminó.

#### 4.10.2 Estado técnico de F16-B

Con estas correcciones, `npm run verify` completo en verde y sin cambios en motor, bancos,
golden ni compuertas, F16-B cumple los criterios técnicos de cierre **salvo la revisión
independiente de las correcciones de la R2 #3**, que no puede hacerse sin ampliar el cupo.

#### 4.10.3 Ampliación del cupo R2 de F16 (autorizada 01-12-2026)

Ampliar F16 de **3 a 5 R2** (R3 sigue ≤ 1):
- **R2 #4**: revisar las correcciones de la R2 #3 antes de cerrar F16-B. Justificación: tocan
  confirmaciones de reemplazo y presentación de bloqueos bancarios (R2); cada ronda anterior
  encontró defectos reales.
- **R2 #5**: cierre de F16-C (conciliación automática, vigencia, ficha por referencia), que
  cambia el flujo de conciliación (R2).
F16-D, si se autoriza, usaría la R3 disponible. No retroactiva ni extensible a otras fases.

**Autorización:** el responsable autorizó expresamente la ampliación de 3 a 5 R2 el
01-12-2026, antes de consumir revisiones adicionales, conforme a la excepción de la regla
global. Justificación del responsable: las tres revisiones encontraron defectos reales del
flujo operativo (reemplazos de Excel, carreras asíncronas, pérdida de trabajo e instrucciones
bancarias de corrección incorrectas) y las cuatro correcciones posteriores a la R2 #3 no tienen
revisión independiente. Solo F16; no reinicia el contador ni modifica otras fases o proyectos.

#### 4.10.4 Alcance de la R2 #4

`/codex:review --scope working-tree` sobre HEAD `f5facbc` (F16-A): el diff completo de F16-B y
sus correcciones de las R2 #1–#3, sin commit. Foco: reemplazos pendientes por origen
(`ZonaCarga.tsx`), revalidación de pérdidas y firma (`App.tsx` `evaluarReemplazo`),
invalidación de lecturas obsoletas (solicitudes y generación), corrección individual de
alternativos y distinción nombre inválido / nombre largo (`mensajesIncidencia.ts`,
`PanelGeneracionTecnica.tsx`), identificación por huella en lugar del nombre de archivo,
estado del paso Cargar (`estadoCarga.ts`) y sus pruebas de regresión.

### 4.11 Revisión Codex R2 #4, auditoría propia y correcciones (01-12-2026)

R2 4 de 7 de F16, ejecutada por el usuario: dos P2 y un P3. A pedido del responsable, además de
corregirlos se auditó F16-B de punta a punta como un operador nuevo. Cada defecto se reprodujo
con una prueba ANTES de corregirlo (falla → corrección → pasa). Sin revisión Codex posterior.

#### 4.11.1 Hallazgos de la R2 #4

| Hallazgo | Causa exacta | Corrección | Prueba |
|---|---|---|---|
| P2-1 · Nombres de hoja | `ubicacionRef` publicaba `hoja «…»`; también la ficha («Origen») y los errores de lectura (`La hoja "…" supera…`). El nombre de una hoja lo elige quien arma el Excel y puede tener CUIL o CBU | Ubicación breve sin hoja (archivo, fila, columna) en catálogo, instrucciones, ficha y errores de lectura. La referencia completa sigue siendo interna (ubica al empleado por archivo + hoja + fila) | `PanelProblemasR4.test.tsx` (hojas con CUIL y CBU sintéticos no aparecen) y `orquestacion.test.ts` |
| P2-2 · Diagnóstico de otro empleado | El grupo se armaba por gravedad, código, título y banco y mostraba la solución del primer caso; con distinto motivo (p. ej. DV del bloque 1 vs. 2) otro empleado veía una solución ajena | Un grupo reúne solo casos con exactamente el mismo diagnóstico: gravedad, código, motivo, título, banco, campo, consecuencia y solución. Ubicación e instrucción siguen por caso | `PanelProblemasR4.test.tsx` (tres empleados, dos motivos: cada uno ve su solución; los iguales se agrupan; «Corregir» al empleado y campo correctos) y `nombrePatagoniaR3.test.tsx` |
| P3 · Campo fuera de vista | «Corregir» programaba dos desplazamientos (al paso y a la ficha) que corrían DESPUÉS de que el editor enfocara y centrara el campo, y lo sacaban de la vista | Una sola navegación vigente (la última gana). Con campo pedido, al terminar enfoca y centra ese campo; el editor solo enfoca sin desplazar. Sin campo, la vista va a la ficha | `AppCorregirVisible.test.tsx` (último desplazamiento = campo, foco en el campo; sin campo → ficha) y `f16-b-operador.spec.ts` (`toBeInViewport`) |

#### 4.11.2 Auditoría propia: recorridos revisados

Carga y reemplazo de ambos Excel (pendientes por origen, revalidación, cancelación, lecturas
fuera de orden, reinicio), configuración de empresa, tipos de haberes, conciliación y
bloqueantes, cada destino de acción del catálogo contra el código real (`cruce.ts`,
`decisiones.ts`, `vistaPreviaPatagonia.ts`, `generacionPatagonia.ts`), identificación de
empleado y campo, estados por banco, parámetros, preparación y descarga (vigencia y un solo
uso de F15 intactos: cualquier cambio de corrida o parámetro desmonta o invalida la
preparación), historial de manifiestos, privacidad de lo mostrado, cambio de paso y recarga.

Defectos adicionales confirmados con prueba y corregidos:

| Defecto | Causa | Corrección | Prueba |
|---|---|---|---|
| A · «Corregir» se repetía | El pedido de enfoque quedaba en la ficha; al conciliar, la ficha se volvía a montar y reabría el campo en edición, robando el foco | El pedido se consume al invalidar la conciliación (guardar, decidir, cambiar insumos) | `AppAuditoriaF16B.test.tsx` · A |
| B · Selecciones invalidadas en silencio | Una decisión de banco invalida las selecciones aplicadas (regla F10), pero los paneles seguían mostrándolas como aplicadas y el reemplazo no las advertía | Los paneles reciben si la aplicación sigue vigente: si no, muestran «dejó de estar aplicada… volvé a aplicarla», conservan las elecciones como borrador (advertido al reemplazar) y el mensaje de la decisión pide reaplicarlas | `AppAuditoriaF16B.test.tsx` · B |

Verificado sin defectos: los campos que ofrece «Corregir» (CBU, datos de cuenta, provincia,
alternativo) los usa el generador desde la revisión vigente del maestro; los problemas
globales no se asignan a empleados; CUIL e identidad no se ofrecen para edición; nombre de
Finnegans y alternativo están separados (§4.9.1, §4.10); los TXT no cambian para las mismas
entradas (golden, SHA de F14-E y sintéticos, E2E de F15 sin cambios).

#### 4.11.3 Riesgos que siguen

- Conciliación manual tras cada corrección (F16-C).
- «Listo para preparar» es una lectura previa; la preparación vuelve a verificar y puede
  rechazar.
- La ficha, `PanelAccion` y el detalle técnico de incidencias muestran deliberadamente datos
  del empleado (nombre, legajo, CUIL de la fila, valores observados) para poder corregirlos;
  no se exportan ni persisten.
- Los problemas de la vista previa Patagonia con código de conciliación no se repiten en la
  lista (se informa cuántos y dónde).

#### 4.11.4 Ampliación del cupo a 7 R2

Autorizada expresamente por el responsable el 01-12-2026, antes de consumir revisiones
adicionales: las auditorías hallaron problemas reales de privacidad, diagnóstico y
navegación; se necesita revisar estas correcciones y conservar capacidad para F16-C. Solo F16,
no reinicia el contador ni es retroactiva. Usadas 4, disponibles 3.

#### 4.11.5 Alcance de la R2 #5

`/codex:review --scope working-tree` (HEAD `f5facbc`): F16-B completa con foco en
`mensajesIncidencia.ts` (ubicación sin hoja), `PanelProblemas.tsx` (clave de grupo),
`App.tsx` (navegación única, enfoque consumido, mensaje de decisión), `EditorMaestro.tsx`,
`PanelIdentificadorHaberesBna.tsx` y `PanelTipoLiquidacionPatagonia.tsx`
(`aplicacionVigente`), `TablaFilas.tsx` y `orquestacion.ts` (sin nombre de hoja), y sus
pruebas.

### 4.12 Revisión Codex R2 #5 y cierre de F16-B (01-12-2026)

R2 5 de 7 de F16, ejecutada por el usuario: dos P2 y un P3. Cada defecto se reprodujo con
pruebas que fallaban antes de corregirlo. Sin revisión Codex posterior ni auditoría general.

#### 4.12.1 Hallazgos y correcciones

| Hallazgo | Causa exacta | Corrección | Prueba |
|---|---|---|---|
| P2-1 · Maestro prellenado perdido | `ZonaCarga` asociaba el prellenado al número de **selección** de archivo: si se elegía otro Excel mientras se preparaba, el prellenado de la liquidación que seguía aplicada se descartaba (aunque el Excel nuevo fallara o se cancelara) | El prellenado se deriva de la liquidación **efectivamente aplicada** (`finnegansAplicada`, prop de `App`) en un efecto con limpieza, y solo se muestra si corresponde a esa lectura. Seleccionar, cancelar o fallar no lo tocan; confirmar lo actualiza; reiniciar remonta la zona y descarta la preparación | `AppF16BR5Prellenado.test.tsx` (importación y lectura retenidas: falla antes, pasa después; cancelar, Excel ilegible, confirmar) y `AppF16BR5PrellenadoReinicio.test.tsx` |
| P2-2 · TXT preparado perdido sin aviso | `perdidasAlReemplazar` no conocía las preparaciones de `PanelGeneracionTecnica`; reemplazar el maestro sin cambios ni decisiones no pedía confirmación y el TXT preparado desaparecía | El panel informa a `App`, solo con un booleano, si hay un TXT preparado **vigente y pendiente de descarga** (efecto de layout; «no» al descargar, cancelar, cambiar insumos o desmontar). `App` lo agrega a las pérdidas de ambos reemplazos (texto fijo por banco, sin datos) y a la firma: una preparación hecha mientras se espera la confirmación obliga a confirmar de nuevo. Vigencia, revisión y entrega de un solo uso del panel sin cambios | `AppF16BR5Preparados.test.tsx` (ambos bancos, maestro y liquidación, cancelar, confirmar, descargado, firma), `PanelGeneracionTecnicaPreparacion.test.tsx` (panel real, ambos bancos) y `f16-b-cierre.spec.ts` (E2E con TXT reales) |
| P3 · Foco perdido entre pantallas | `navegar` solo desplazaba `main`: al activar un botón de una pantalla que se oculta, el foco quedaba en un elemento oculto | Toda navegación mueve el foco (sin desplazar) al destino: el encabezado de la pantalla (`tabIndex={-1}`) o el elemento pedido (recibe `tabIndex -1` si no es enfocable). El único desplazamiento es el de la vista; «Corregir» conserva su contrato (foco y vista en el campo) | `AppF16BR5Foco.test.tsx` (teclado, barra de pasos, accesos de Descargar, «Corregir») y `f16-b-cierre.spec.ts` |

#### 4.12.2 Archivos

`src/ui/ZonaCarga.tsx`, `src/ui/App.tsx`, `src/ui/PanelGeneracionTecnica.tsx` (solo la
notificación), `PanelGeneracionTecnicaBna.tsx`, `PanelGeneracionTecnicaPatagonia.tsx`
(reenvían la prop), `src/ui/componentes.tsx` (`EncabezadoSeccion enfocable`). Sin cambios en
motor, especificaciones bancarias, serializadores, golden/SHA ni compuertas.

#### 4.12.3 Revisión propia acotada

Recorridos revisados solo sobre lo modificado: selección, cancelación, falla y confirmación
de reemplazos de ambos Excel con y sin TXT preparado; reinicio con operaciones en curso;
descarga de un solo uso (un TXT descargado deja de advertirse; uno obsoleto no se ofrece);
demo de desarrollo (ahora prellena su propia liquidación en lugar de conservar un prellenado
anterior); navegación por barra de pasos, «Continuar», accesos de Descargar, «Decidir»,
«Configurar tipos» y «Corregir». Sin defectos adicionales.

#### 4.12.4 Riesgos que siguen

- La notificación de preparación depende de que el panel esté montado; hoy solo se monta con
  resultado vigente, y sin resultado no puede existir un TXT preparado.
- El E2E `f16-b-cierre.spec.ts` se escribió con las correcciones ya aplicadas; la
  reproducción previa a la corrección se hizo con las pruebas unitarias.
- Siguen los riesgos de §4.11.3 (conciliación manual hasta F16-C).

## 5. F16-C — conciliación automática (cerrado localmente)

### 5.1 Arquitectura

- **Una sola fuente de resultado.** `App` conserva `resultado` (solo el vigente) y, mientras
  concilia, `actualizacion = { anterior, problemasPatagonia, porCambio }`. Revisar muestra
  `resultado ?? actualizacion.anterior` dentro de un `<fieldset disabled>` (más guardas en
  `guardarEdicion`/`registrarDecision`): el resultado anterior se ve, pero nada actúa sobre él.
  Readiness, Descargar y la generación técnica usan solo `resultado`: durante la actualización
  los paneles de generación se desmontan y cualquier TXT preparado se descarta.
- **Guardar / decidir → conciliar solo.** El cambio se aplica al estado y se llama a
  `conciliar(estadoNuevo, cambio)` con el ticket existente: solo el último pedido publica;
  cargar un Excel, la configuración, tipos de haberes o reiniciar invalidan la conciliación en
  curso. Si el operador pulsa «Conciliar» durante la actualización, la nueva hereda el
  contexto del cambio. Una falla deja el cambio guardado, sin resultado, y pide reintentar.
- **Ficha por `SourceRef`** (nunca índice ni legajo): sigue abierta; el aviso del campo pasa
  de «Actualizando…» a «corregido» o «todavía tiene un problema: …» **solo** con el resultado
  de su propia conciliación (`src/ui/actualizacionAutomatica.ts`, catálogo F16-A). El foco
  perdido vuelve al aviso.
- **Nota del resultado** (sin datos): decisión aplicada o no; banco cuyos tipos de haberes hay
  que reaplicar; decisiones que dejaron de aplicarse; TXT preparados descartados.
- **Decisiones.** Se preservan las que siguen observando los mismos datos y caen solo las
  obsoletas, según el contrato vigente (`docs/03` §E.3). Asignar un banco a una fila sin banco
  invalida ahora **solo** los tipos de haberes de ese banco (antes, de ambos); la resolución de
  cada banco sigue revalidando su snapshot completo y falla cerrada.
- Sin cambios en motor, bancos, serializadores, golden/SHA, entrega de un solo uso, historial
  ni compuertas.

### 5.2 Limitación real

La confirmación de un legajo distinto (`LEGAJO_NO_COINCIDE`) observa la huella de la
**revisión completa** del maestro: cualquier edición del maestro, aunque sea de otro empleado,
la deja sin aplicar. La app lo informa y la vuelve a pedir; no la reutiliza. Acotarla al
registro del empleado sería un cambio del contrato de decisiones (R2/R3). **Decisión del
responsable (02-12-2026): se mantiene la regla vigente**, sin cambiar contratos de decisiones ni
reglas bancarias; queda **pendiente de evaluación futura**.

## 6. F16-D — archivo de avance (cerrado localmente)

### 6.1 Viabilidad y privacidad

Decisión del responsable (02-12-2026): implementar un exportar/importar explícito si es viable
sin datos sensibles. Es viable para lo que no contiene datos personales; las correcciones del
maestro **no** pueden ir en el archivo (son CBU y cuentas) y se recuperan con el «maestro con
mis cambios» (D-066), verificado por huella de contenido.

| Dato | En el archivo |
|---|---|
| Huella de la liquidación (ligada) | Sí, para exigir la misma liquidación |
| Huella del contenido del maestro y cantidad de cambios | Sí, para verificar el maestro cargado |
| Tipos de haberes aplicados por banco | Huella de la descripción (ligada a la liquidación) + código |
| Decisiones aplicadas en el resultado vigente | Huella de la incidencia (ligada) + tipo + destino |
| CUIL, CBU, nombres, legajos, importes, descripciones, archivo/hoja/fila, perfil, datos de envío, TXT, manifiestos | **Nunca** |

Huellas SHA-256 en base64url (no pueden tener forma de CUIL/CBU), control de integridad sobre
el contenido canónico (detecta daño o edición; no es firma), esquema cerrado y versionado,
límite de 1 MB. Sin localStorage, sessionStorage, IndexedDB ni guardado automático.

### 6.2 Recuperación

`src/run/archivoSesion.ts` (puro) y `src/ui/PanelAvance.tsx` (en Cargar; «Guardar avance» en
el encabezado):

1. Solo sobre archivos recién cargados (sin cambios, decisiones, tipos aplicados ni borradores).
2. Rechaza todo ante archivo dañado, editado, de otra versión o de otra liquidación.
3. Concilia y ubica cada decisión por su incidencia (misma identidad, todavía resoluble por el
   mismo tipo), en pasadas; la recrea con los datos observados hoy. Las que observan el maestro,
   solo si su contenido coincide con el del avance.
4. Reaplica los tipos de haberes con la validación completa y vuelve a conciliar: si alguna
   decisión recuperada no queda aplicada, no recupera nada.
5. Muestra qué se recupera y qué no; aplica solo al confirmar y si la corrida no cambió.
   Nunca restaura TXT, permisos de descarga, datos de envío ni configuración.

### 6.3 Revisión adversarial R3 y correcciones (02-12-2026)

R3 1 de 1 de F16, ejecutada por el usuario sobre el working tree (`--scope working-tree`; `--base`
compara solo commits). Cada defecto se reprodujo antes con pruebas que fallaban.

| Hallazgo | Causa | Corrección | Prueba |
|---|---|---|---|
| HIGH · vista previa anterior recuperable mientras se verificaba otro archivo | La vista previa seguía en pantalla hasta terminar la nueva lectura; el selector se bloqueaba durante la verificación | Elegir un archivo pasa la recuperación a «verificando» con identidad nueva; solo la verificación de esa identidad publica (actualización funcional); la vigencia (corrida y borradores) se evalúa en cada render y otra vez al confirmar, junto con la identidad | `AppF16DR3.test.tsx` (dos archivos, lecturas en orden inverso, corrida cambiada) |
| MEDIUM · borradores de tipos de haberes descartados al confirmar | Los borradores no forman parte de la corrida: confirmar remontaba los paneles y los borraba | Con borradores, «Recuperar» queda deshabilitado y explica qué hacer; cancelar los conserva; si se dejan sin elegir, la misma vista previa vuelve a valer | `AppF16DR3.test.tsx` |
| MEDIUM · avance exportado que el importador rechazaba | Límite de 1 MB en caracteres y 20.000 elementos solo al importar; JSON con sangría (10.000 asignaciones ≈ 1,3 MB) | Límites únicos: 30.000 decisiones (hasta tres resolubles por fila → 10.000 empleados), 10.000 tipos por banco y 5 MiB en bytes UTF-8; JSON compacto (peor caso ≈ 4,7 MiB); `prepararArchivoAvance` aplica los límites y relee con el importador antes de descargar; si no pasa, no descarga y lo explica | `archivoAvanceLimites.integracion.test.ts` (10.000 asignaciones, máximos, excesos, bytes vs. caracteres) y `AppF16DR3.test.tsx` |

## 7. F16-E — pruebas integrales

| Archivo | Cobertura |
|---|---|
| `tests/unit/ui/AppF16C.test.tsx` | Estado intermedio sin acciones; ediciones consecutivas; `007` ≠ `7`; dato que persiste; edición rechazada; reemplazo, reinicio y «Conciliar» durante la actualización; falla y reintento; decisión aplicada; solo el banco asignado pierde sus tipos; decisión válida conservada; confirmación de legajo que cae al editar |
| `tests/unit/ui/actualizacionAutomatica.test.ts` | Nota: decisiones caídas, TXT descartados, banco a reaplicar |
| `tests/integration/archivoAvance.integracion.test.ts` | Recuperación equivalente; sin datos sensibles (`scanText` y valores); rechazos; otra liquidación; corrida con trabajo; maestro original vs. exportado; incidencia inexistente |
| `tests/unit/ui/AppF16D.test.tsx` | Guardar → reiniciar → recuperar con vista previa; cancelar; otra liquidación; archivo editado; corrida con trabajo; archivos cambiados antes de confirmar o durante la verificación |
| `tests/e2e/f16-e-operador.spec.ts` | Recorrido completo en el build: tres problemas, decisión, dos correcciones seguidas sin «Conciliar», TXT preparado descartado, ambos TXT y manifiestos de un solo uso, avance y maestro con cambios, reemplazo cancelado, reinicio con historial, avance editado rechazado, recuperación, datos de envío no restaurados, sin red ni almacenamiento |

Pruebas previas adaptadas (sin bajar exigencia): las que esperaban «Volvé a conciliar» tras
editar o decidir ahora exigen el resultado actualizado y la ficha abierta.

## 8. Plan de F16-B (aprobado y ejecutado; ver §4)

1. Introducir `paso` en `App` y un contenedor por paso, moviendo los paneles existentes sin
   cambiar sus props ni su lógica interna.
2. Tarjeta por banco en Descargar (agregando datos de `PanelResumen`/readiness ya calculados)
   con el panel de generación y los parámetros del banco dentro.
3. Deduplicar avisos; desplegables «Detalles técnicos» y «Pruebas de formato».
4. Lista de problemas del paso 2 con el catálogo F16-A (acciones `DECIDIR`,
   `CONFIGURAR_TIPO_HABERES` y `REEMPLAZAR_ARCHIVO` ya operativas; `EDITAR_CAMPO` abre la
   ficha con el comportamiento actual hasta F16-C).
5. Confirmaciones antes de reemplazar archivos con trabajo y `beforeunload`.
6. Adaptar E2E y tests de UI; `npm run verify`; recomendar `/codex:review` (R2 1 de 3).

## 9. D-108 — abreviación automática del nombre Patagonia en el TXT técnico (02-12-2026)

**Origen:** decisión expresa del usuario para generar un TXT técnico de prueba y homologar el
formato con Banco Patagonia, incluidas las abreviaciones. No es una regla aprobada por el
banco; producción sigue deshabilitada. Regla completa: `docs/04` §3.4.3.

### 9.1 Causa de la discrepancia anterior

La vista previa calculaba `proponerNombrePatagonia()` (F14-C.2, en `src/run/`) y la mostraba
como «provisional», mientras que la política, la validación de la fachada y la
correspondencia registro ↔ pago usaban `construirNombrePatagonia()` con
`truncamiento: 'RECHAZAR'`: todo nombre de más de 20 bloqueaba la generación con
`NOMBRE_LONGITUD_EXCEDIDA`. Eran dos funciones distintas con reglas distintas.

### 9.2 Cambios

- `src/banks/patagonia-b2/abreviacionNombre.ts` (nuevo): `nombreBancarioPatagonia()`, fuente
  única del valor de R2 35–54.
- `src/banks/patagonia-b2/politica.ts`: `POLITICA_PATAGONIA_PRODUCTIVA.nombre()` usa la fuente
  única (mapper y correspondencia la heredan).
- `src/run/generacionPatagonia.ts`: `erroresNombresPatagonia()` usa la fuente única; solo
  vacío y caracteres no admitidos bloquean.
- `src/run/trazaNombrePatagonia.ts` (nuevo): traza por pago (legajo, original, nombre del
  TXT, abreviado, regla, posible colisión) y colisiones.
- `src/run/generacionTecnica.ts`: el archivo técnico lleva la traza en memoria
  (`nombresPatagonia`, fuera del manifiesto) y se rechaza si R2 35–54 de los bytes no coincide
  con ella.
- `src/run/vistaPreviaPatagonia.ts`: usa la traza; métricas `abreviados`/`importeAbreviado`;
  se quitan la propuesta provisional, la simulación de campo vacío y la evaluación del
  alternativo (que ya no participa del TXT; se informa como no usado).
- UI: `TablaNombresPatagonia.tsx` (nuevo) en la vista previa y en el resumen antes de
  descargar; `PanelGeneracionTecnica.tsx` (conteo y tabla), `PanelVistaPreviaPatagonia.tsx`,
  `EditorMaestro.tsx` y `mensajesIncidencia.ts` (textos coherentes; se quitan los códigos de
  propuesta/alternativo).
- Eliminados: `src/run/propuestaNombrePatagonia.ts` y su prueba (reemplazados).

### 9.3 Pruebas

- Unitarias: `abreviacionNombre.test.ts` (≤ 20, apellidos y nombres largos, dos apellidos,
  varios nombres, acentos/Ñ/espacios, especiales, iniciales, reducción adicional, recorte,
  vacío, determinismo), `trazaNombrePatagonia.test.ts` (colisiones independientes del orden),
  vista previa, política PAT-9, ramas técnicas, catálogo y editor actualizados.
- Integración `nombreAbreviadoPatagonia.integracion.test.ts`: 19 nombres largos sintéticos se
  procesan; vista previa = traza del resumen = R2 35–54 de los bytes; frente a la misma corrida
  con nombres cortos solo cambia R2 35–54; Banco Nación idéntico; manifiesto sin nombres.
- E2E: `f14-vista-previa-patagonia.spec.ts` y `f16-b-nombre-patagonia.spec.ts` (resumen antes
  de descargar y TXT descargado con el nombre mostrado).

### 9.4 Riesgos y pendientes

- El banco puede rechazar abreviaciones o el recorte final: depende de la homologación.
- La regla de conectores es una lista cerrada; un nombre real con otra partícula se trata como
  palabra común.
- Los dígitos siguen rechazados (validación previa a D-108, sin cambios) aunque el banco
  admite letras y números.
- Colisiones: solo se señalan; la acreditación depende de cuenta y documento.

