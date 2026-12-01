# F16 · UX operativa

Rama `f16-ux-operativa`, creada desde `9812093` (cierre técnico local de F15). Decisión de
fase: D-107 (`docs/07`). Objetivo: que el operador cargue los Excel, entienda y corrija los
errores y descargue los TXT y manifiestos de ambos bancos con un flujo de tres pasos, **sin
modificar el motor bancario** (contratos, serializadores, golden/SHA, validaciones bancarias,
reglas de importes y compuertas productivas de F15 quedan intactos).

## Estado vigente

Resumen para retomar (actualizado 01-12-2026).

- **F16-A implementado, sin commit** (§3): catálogo centralizado de mensajes de incidencia
  (`src/ui/mensajesIncidencia.ts`) y pruebas unitarias. No está conectado a la interfaz
  todavía: lo consumen F16-B/C. R1 (presentacional, sin efecto en importes, bytes,
  conciliación ni compuertas).
- **F16-B y F16-C:** diseño documentado (§4 y §5); sin implementar. No iniciar sin
  instrucción explícita.
- **F16-D:** diseño del archivo de sesión (§6); **implementación no autorizada** hasta la
  evaluación de privacidad y una decisión documental específica (D-107 punto 6). El aviso de
  salida (`beforeunload`) está aprobado como protección básica y se implementa en F16-B.
- **Cupo Codex F16:** ≤ 3 R2 y ≤ 1 R3 (D-107). Usadas: 0 R2, 0 R3. F16-A es R1: no
  corresponde revisión.
- **Pendiente del usuario:** revisar F16-A y autorizar commit; autorizar el inicio de F16-B.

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

## 4. Diseño F16-B — navegación de tres pasos (no implementado)

### 4.1 Estructura

- `App.tsx` conserva el estado de la corrida y las funciones de orquestación; la pantalla
  pasa a renderizar **un paso por vez** (`paso: 'CARGAR' | 'REVISAR' | 'DESCARGAR'`) con un
  indicador de tres pasos (reutiliza `ProgresoPasos` con estado real de cada paso).
- **Cargar:** `ZonaCarga` + `PanelPerfil` con resumen ✓/pendiente por archivo; botón
  «Continuar a revisar». Reemplazar un archivo con ediciones, decisiones o selecciones
  aplicadas pide confirmación que **enumera** lo que se pierde (contadores del estado).
- **Revisar y corregir:** resumen (empleados, importe total, por banco); lista de problemas
  agrupados (reutiliza `proyectarIncidencias` + catálogo F16-A) con empleado, legajo, banco,
  campo y botón de acción; selección de tipos de haberes como problema/acción; tabla de
  empleados con filtros; ficha del empleado.
- **Descargar:** una tarjeta por banco con pagos, importe total, estado (listo / «N
  correcciones pendientes» con enlace al paso 2), parámetros de envío del banco y el
  `PanelGeneracionTecnica` existente **sin cambios internos**; debajo `PanelEntregasTecnicas`.
  Un único aviso visible «Pendiente de homologación · no apto para pagos». SHA, huellas,
  formato, registros por tipo y pendientes bancarios en un desplegable «Detalles técnicos».
  Vista previa Patagonia y herramientas sintéticas (`PanelTxtSinteticoCorridaPatagonia`,
  `PanelDescargaHomologacionSintetica`) en desplegables secundarios.
- `ProveedorEntregasTecnicas` sigue en la raíz: cambiar de paso no pierde manifiestos.
- **Aviso de salida:** `beforeunload` registrado solo si hay trabajo (archivos cargados,
  ediciones, decisiones, selecciones o manifiestos sin descargar). El texto de la app no
  afirma que evite toda pérdida.

### 4.2 Reglas de preservación

- Se conservan los `data-testid` existentes; los E2E que navegan por anclas se adaptan al
  cambio de paso sin debilitar sus aserciones.
- Las compuertas productivas, el checkbox de confirmación, la autorización de un solo uso y
  los controles de vigencia de `PanelGeneracionTecnica` no se modifican.
- Ningún aviso crítico se elimina: se deduplica (un aviso persistente + detalles).

### 4.3 Pruebas F16-B

Unit/UI: indicador de pasos según estado; cambio de paso no desmonta el historial de
entregas; confirmación antes de reemplazar con trabajo; `beforeunload` solo con trabajo;
aviso de homologación visible en los tres pasos. E2E: adaptación de `cp-f3-*`, `f14-*`,
`f15-*`, `escala`, `privacidad` sin pérdida de aserciones. `npm run verify`. Codex: R2 para
los paneles de descarga/confirmación (1 de 3).

## 5. Diseño F16-C — corrección directa y conciliación automática (no implementado)

1. **Ficha por referencia estable:** `App` guarda `fichaAbierta: SourceRef | null` (la ref de
   la línea de Finnegans), nunca un índice. Al llegar un resultado nuevo, la ficha se
   reubica buscando la fila con la misma ref exacta; si no existe (otra liquidación), se
   cierra con un aviso.
2. **Guardar → conciliar solo:** `guardarEdicion` y `registrarDecision` aplican el cambio al
   estado y disparan `conciliar(estadoNuevo)` con el **ticket existente**
   (`ticketConciliacion`): un resultado de un ticket anterior se descarta. Mientras tanto la
   ficha muestra «Actualizando…» y deshabilita acciones; la tabla no se desmonta, pero se
   marca no vigente y sus acciones se deshabilitan (nunca se muestran resultados viejos como
   vigentes).
3. **Confirmación solo con el resultado nuevo:** se registra `cambioPendiente = { ticket,
   refFila, campo }`. Al llegar el resultado de ESE ticket se evalúa la fila reubicada: sin
   incidencias del campo → «Corregido»; si persisten → «Guardado, pero el dato todavía tiene
   un problema: …» (mensaje del catálogo). Antes de eso solo se informa «Guardado,
   actualizando…».
4. **Invalidación de TXT preparados:** cualquier cambio de estado cambia los insumos de
   `PanelGeneracionTecnica`, que incrementa su `revision` y descarta la preparación
   (`ENTRADA_CAMBIADA`/`REVISION_CAMBIADA`); además, durante la reconciliación `resultado`
   es `null` en el paso Descargar, lo que desmonta los paneles de generación. Se agregan
   pruebas que lo verifican tras una edición automática.
5. **Un solo uso:** sin cambios en `autorizarDescargaTecnica` ni en `entregar`.
6. **Advertencias antes de descartar trabajo:** reemplazar Finnegans (pierde selecciones y
   decisiones sobre esa liquidación), reemplazar el maestro (pierde ediciones: ofrecer antes
   «Descargar maestro con mis cambios») y reiniciar.

Pruebas F16-C: edición → reconciliación automática → ficha correcta abierta (con reorden de
filas); carrera de dos ediciones seguidas (gana el último ticket); edición inválida no
reconcilia; decisión → incidencia resuelta en la ficha; TXT preparado se invalida tras
editar; un solo uso intacto; incidencia global sin «Corregir». Codex: R2 (2 de 3).

## 6. Diseño F16-D — archivo de sesión (NO autorizado para implementar)

### 6.1 Qué se conserva

| Dato | Tratamiento |
|---|---|
| Selecciones BNA/Patagonia (descripción original + código) | En el archivo: no son datos personales |
| Parámetros de envío BNA/Patagonia | En el archivo: datos de la empresa, no de empleados |
| Decisiones | En el archivo solo `incidenciaId`, `tipo`, `destino` (si aplica) y `momento`; **sin** `observado.cuilTexto` ni `valores` |
| Ediciones del maestro | **No** en el archivo: se conservan con el XLSX «maestro con mis cambios» (D-066), que el operador ya puede descargar |
| Configuración de empresa | **No** en el archivo (contiene la cuenta de la empresa): se usa su JSON exportable |
| Huellas SHA-256 de Finnegans, maestro (archivo) y revisión lógica del maestro | En el archivo, para verificar correspondencia |
| Manifiestos | No se restauran como entregas; se descargan aparte (no tienen datos personales) |
| CUIL, CBU, nombres, importes, TXT, bytes | **Nunca** |

### 6.2 Restauración

1. El operador carga Finnegans, el maestro (el editado si hubo cambios) y la configuración.
2. Importa el archivo de sesión: se valida su esquema (versión, claves cerradas, sin
   claves desconocidas) y se rechaza entero ante cualquier error.
3. Se comparan huellas: Finnegans exacta; maestro igual a la huella guardada del archivo
   exportado con cambios. Si no coinciden, no se restaura nada que dependa de ese archivo y
   se explica qué archivo no corresponde.
4. Selecciones: se revalidan con `aplicarSelecciones…Corrida` (cobertura total); si alguna
   descripción no existe o queda incompleta, se descarta y se informa.
5. Decisiones: se concilia; por cada decisión guardada se busca la incidencia con el mismo
   `incidenciaId`, todavía `resoluble` y sin resolver. El `observado` se **reconstruye desde
   el Excel vigente** (`crearDecision…` existentes), lo que es válido porque la huella del
   archivo coincide. Se muestra la lista para que el operador confirme la reaplicación; nada
   se aplica en silencio. Lo no aplicable se informa como no restaurado.
6. Se concilia de nuevo; los TXT se preparan otra vez (nunca se restaura una preparación).

### 6.3 Pendiente de verificar antes de decidir

- Qué huella del maestro observa una decisión tras ediciones (archivo o revisión lógica) y
  si la huella del XLSX exportado es reproducible para una misma revisión.
- Si `incidenciaId` es estable entre la corrida original y la restaurada con el maestro
  exportado (las refs del maestro exportado pueden cambiar de fila u hoja).

### 6.4 Prevención y comunicación

- Test que valida la ausencia de patrones de CUIL/CBU en el archivo generado
  (`scripts/lib/sensitive.ts`) y que el esquema no admite campos de importe.
- Los importes nunca se toman del archivo de sesión: siempre del Excel verificado por
  huella.
- Texto obligatorio al exportar: «El archivo de sesión NO guarda los Excel ni la
  configuración. Para recuperar el trabajo vas a necesitar los mismos archivos de
  liquidación y maestro (el maestro con tus cambios) y la configuración de empresa».
- Sin IndexedDB, localStorage ni guardado automático.

## 7. Plan concreto de F16-B (para autorizar)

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
