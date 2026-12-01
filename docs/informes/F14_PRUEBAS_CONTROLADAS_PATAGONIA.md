# F14 — Preparación de pruebas reales controladas de Banco Patagonia B.2

**Fecha:** 13-11-2026 (informe original); **actualizado 16-11-2026 con F14-A, 24-11-2026
con F14-B, F14-C y F14-C.1, 26-11-2026 con F14-C.2, 27-11-2026 con F14-D.1 y
30-11-2026 con F14-D.2, F14-D.3, F14-D.4, F14-D.6 y F14-D.7**.
**Rama:** `f14-pruebas-controladas-patagonia`.
**Base:** `main` @ `221f8d476725177e26bbbd5bd87764819954d827`.
**Alcance:** análisis, verificación de código y documentación (13-11-2026) más la
implementación de la vista previa técnica de solo lectura F14-A (16-11-2026), el
diagnóstico de nombres F14-B, el nombre bancario alternativo opcional F14-C, la
simulación de nombre vacío F14-C.1 y la propuesta automática de abreviación F14-C.2
(26-11-2026), los parámetros de envío, el concepto R1 y el formato físico F14-D.1 a
D.4 (27/30-11-2026), el paquete sintético PAT-14 F14-D.6 y la documentación de
homologación F14-D.7 (30-11-2026). **No** se generó ningún TXT con datos reales,
**no** se usaron datos reales y **no** se abrió la compuerta productiva. Los subpasos
implementados tienen commit en esta rama (último: `87eb7d4`, F14-D.6); **no** se hizo
push, PR ni merge. *(Aclaración F14-D.7: la redacción original de 13-11-2026 decía «no
se hizo commit», válido solo para aquella fecha.)*

> Este informe **no homologa** Banco Patagonia, **no autoriza producción** y **no**
> convierte una decisión técnica interna en una confirmación bancaria. La compuerta
> `produccionPatagoniaHabilitada()` sigue devolviendo `false` por construcción. Ningún
> dato de empleados, importes, CUIL, cuentas ni nombres reales se incluye en este
> documento.

---

## Estado vigente

Resumen para retomar (actualizado 01-12-2026). El detalle y el historial completo
siguen en las secciones 1–10 y los anexos; este bloque no los reemplaza.

- **Último subpaso cerrado:** F14-D.6, paquete sintético Patagonia alineado a la
  hipótesis PAT-14 (§10.14, D-103): **implementado, verificado y con commit `87eb7d4`**
  (`npm run verify` y `check:sensitive` en verde); revisión adversarial de Codex R3
  aprobada (`approve`, sin hallazgos materiales; cupo adversarial de F14 utilizado).
  F14-D.5 (auditoría de cierre, solo lectura, sin cambios en el repositorio) quedó
  aprobada y cerrada.
- **F14-D.7 cerrado** (§10.15), documental: requisitos y consulta para la primera prueba
  de ingesta en `docs/homologacion/PATAGONIA_REQUISITOS_PARA_HOMOLOGACION.md` y
  correcciones de la auditoría F14-D.5. Revisión Codex R2 ejecutada (tres P2 corregidas;
  cupo R2 de F14: 1 de 3 usado); `npm run verify` en verde; cierre aprobado por el usuario
  con commit local `97668cd` (`docs(patagonia): preparar homologacion bancaria F14-D.7`).
- **Último subpaso cerrado:** **F14-E** (§10.16, D-104, R2): TXT de prueba Patagonia generado
  desde la corrida importada, solo para el escenario sintético autorizado
  `TXT_PATAGONIA_01` (lista cerrada de huellas). Implementado y verificado. Dos revisiones
  Codex R2 sobre F14-E (segunda y tercera de la fase) con **cinco hallazgos, todos
  corregidos** (§10.16). **Cupo Codex de F14 agotado:** R2 3 de 3, adversarial R3 1 de 1.
  Las correcciones de la tercera revisión (P2 ciclo de vida de operaciones, P3 cancelar
  vs. cerrar) **no tuvieron revisión Codex posterior**: `npm run verify` en verde tras
  ellas, pero no sustituye esa revisión. `AGENTS.md` no prevé una excepción de cierre: el
  responsable del proyecto autorizó un **cierre local puntual (D-105)** aceptando el riesgo
  residual en el panel de preparación y descarga, solo para pruebas sintéticas locales, sin
  excepción general ni cambio de política. Cerrado con commit local
  (`feat(patagonia): completar flujo sintetico Excel a TXT F14-E`).
- **Subpasos implementados:** F14-A vista previa de solo lectura (§10.1–10.5); F14-B
  diagnóstico de nombres (§10.6); F14-C, C.1 y C.2 nombre bancario alternativo,
  simulación de nombre vacío y abreviación (§10.7–10.9); F14-D.1 captura de parámetros
  de envío (§10.10); F14-D.2 evaluación en la vista previa (§10.11); F14-D.3 concepto
  R1 (§10.12); F14-D.4 formato físico (§10.13, commit `a4355e2`); F14-D.6 paquete
  sintético PAT-14 (§10.14).
- **Compuertas productivas:** `produccionPatagoniaHabilitada()` y
  `produccionBnaHabilitada()` siguen en `false`. No se generó TXT con datos reales ni hay
  descarga productiva.
- **Bloqueos bancarios abiertos (§4.2, §6.1, §10.5):** PAT-7, PAT-8, PAT-10,
  PAT-12, PAT-14 (`INTERPRETACION_PENDIENTE`; hipótesis técnica D-101, no confirmada),
  PAT-17/P-30, canal y acuse, aceptación de datos reales y homologación. PAT-6 ya no
  espera respuesta bancaria (el banco confirmó que número de EMPRESA y convenio son el
  mismo dato); falta el **valor real** de la empresa.
- **Paquete sintético (§10.14):** desde F14-D.6 usa CRLF + CRLF final (808 bytes, SHA
  `a146d8ad…` registrado en D-103 y docs/04 §3.5.3.4), con la misma fuente única que la
  vista previa; PAT-14 sigue pendiente de homologación bancaria. Los golden técnicos siguen
  deliberadamente en LF sin final. Que el paquete siga la hipótesis **no** lo convierte
  en un archivo homologado ni autorizado para enviarse: falta saber si el banco acepta
  empresa, cuentas y fechas ficticias (F14-D.7).

---

## Resumen ejecutivo: las siete respuestas

1. **Qué se puede probar hoy con empleados reales.** Se puede probar la importación de
   Finnegans y del maestro, la conciliación por CUIL/legajo, la detección de datos
   `PAT_*` faltantes o inválidos, la readiness por banco, las decisiones del operador
   —incluidas las reasignaciones de filas con banco vacío—, la selección explícita del
   tipo de liquidación por descripción exacta, la cobertura por `SourceRef`, los totales
   y el conteo de registros que *debería* tener un archivo. **No** se puede generar,
   serializar ni descargar un TXT real.
2. **Qué impide descargar un TXT real.** La compuerta productiva cerrada, la ausencia de
   una descarga real en la UI, la falta de parámetros de envío, PAT-7/P-09/P-10 sin
   resolución, los pendientes PAT-10/PAT-12/PAT-14/PAT-17, PAT-8 limitado a `001`, los
   datos `PAT_*` dependientes del alta y la homologación/canal todavía inexistentes.
3. **Qué datos debe aportar RRHH.** Los ocho campos `PAT_*` por empleado con destino
   Patagonia, el número de EMPRESA del perfil v3, el convenio real para PAT-10 y, si se
   quisiera avanzar más, los parámetros operativos del envío. El detalle está en la
   sección 3.
4. **Qué decisiones respaldan la documentación.** La producción cerrada por diseño, la
   separación contrato/homologación, la política de datos reales solo local, el catálogo
   provisional del Anexo III con selección explícita, PAT-1 `ESPACIOS`, PAT-2
   `ALFANUMERICA`, PAT-4, PAT-9/P-14, PAT-16, P-20 y la congelación de PAT-17. Ninguna de
   ellas equivale a homologación.
5. **Qué problemas técnicos había que corregir y qué se corrigió en F14-A.**
   Faltaba un adaptador de vista previa de solo lectura: **implementado** en F14-A
   (`src/run/vistaPreviaPatagonia.ts` + `PanelVistaPreviaPatagonia`), sin recibir
   parámetros de envío ni abrir la compuerta. `evaluarAptitudTecnicaPatagonia()` sigue
   exigiendo parámetros y no valida sus valores: la vista previa no lo usa para declarar
   aptitud. La etiqueta “concepto de pago” designaba el tipo de liquidación del R2:
   **renombrada** a «Tipo de liquidación (R2)». `PAT_CODIGO_DEPENDENCIA` **pasó a ser
   editable** con validación alfanumérica 1–15 y su documentación quedó actualizada
   (D-096). Siguen pendientes las diferencias de validación entre maestro y capa bancaria
   y el tratamiento explícito de PAT-8/PAT-4 y PAT-17/PAT-10: la vista previa los clasifica
   como requisitos de homologación, no como correcciones de datos.
6. **Qué deben resolver los bancos antes de una prueba de ingesta.** PAT-7 (catálogo
   vigente), PAT-10 (nombre/extensión/convenio), PAT-12 (alfabeto y texto libre vs
   catálogo), PAT-14 (encoding y fin de línea), PAT-17 (código del R2 y corresponsal),
   PAT-8 (`004` y documento extranjero) y, fuera de la matriz, el canal, el acuse, el entorno de prueba y la aceptación de
   datos reales.
7. **Propuesta mínima.** Una **vista previa técnica de solo lectura**, sin bytes, sin
   hash de archivo real, sin nombre de archivo y sin descarga, que reutilice conciliación,
   readiness, cobertura, loteo y selección, y que muestre aptitud, cantidades, importes,
   incidencias y pendientes. Requiere un adaptador nuevo porque la función de aptitud
   actual no puede invocarse con datos reales sin parámetros de envío. **Implementada en
   F14-A** (§10): `src/run/vistaPreviaPatagonia.ts` y `PanelVistaPreviaPatagonia`.

---

## 1. Qué podemos probar hoy con empleados reales

### 1.1 Condiciones de la prueba

La prueba debe ser local, en memoria y sin salida a red. El repositorio no tiene backend
ni persistencia de nóminas: el estado de la corrida vive en `EstadoCorrida`
(`src/run/corrida.ts`). Los archivos reales se cargan desde la máquina del operador y no
se versionan. D-092 y `docs/06` ya fijan la regla: si el banco exige datos reales, pueden
usarse **solo localmente** para la prueba; nunca en fixtures, tests, logs, informes ni
documentación pública.

La revisión de F14 se hizo sin ejecutar una nómina real. Las conclusiones surgen de leer
el circuito y sus guardrails, no de una corrida con datos de empleados.

### 1.2 Lo que sí se puede verificar hoy

| Capacidad | Dónde vive | Qué se obtiene | Límite |
|---|---|---|---|
| Importar la liquidación de Finnegans | `parseFinnegans`, UI paso 1 | Filas, descripciones, períodos, importes y `SourceRef` | No interpreta códigos bancarios |
| Importar el maestro bancario | `parseMaestro`, UI paso 1 | Registros por CUIL, legajo, CBU y campos `PAT_*` | No normaliza; conserva estados |
| Cruzar liquidación y maestro | `conciliar`, reglas F2 | Filas incluidas, excluidas, sin maestro, duplicadas y con incidencias | No genera pagos |
| Detectar datos `PAT_*` faltantes o inválidos | `reglaDatosDestino`, `readiness` | Incidencia `DATO_PATAGONIA_FALTANTE` / `DATO_PATAGONIA_INVALIDO` con campo | Solo bloquea si el destino consume el campo (D-048) |
| Comparar el código de banco con la entidad | `reglaBancoCompatible` | Bloqueo Patagonia si `PAT_CODIGO_BANCO` no es `034` | La regla `034` está congelada por D-086 |
| Ver la readiness por banco | `evaluarReadiness`, `PanelReadiness` | Estado y motivos separados para BNA y Patagonia | No es una evaluación contractual ni de generación |
| Aplicar decisiones del operador | `decisiones`, UI de incidencias | Resolver bloqueos, excluir, reasignar destino | No crea códigos bancarios |
| Reasignar filas con banco vacío | `lineasBancariasEfectivas` | La fila cuenta para Patagonia solo si la decisión `ASIGNAR_DESTINO` está vigente | Una decisión vencida o en conflicto no amplía cobertura |
| Seleccionar el tipo de liquidación Patagonia | `PanelTipoLiquidacionPatagonia`, C2/C5-A | Código provisional por descripción exacta de Finnegans | No es confirmación bancaria; PAT-7 sigue abierto |
| Verificar cobertura por `SourceRef` | `coberturaPagosPatagonia`, `analizarCoberturaPagosPatagonia` | Asignadas, convertidas, no convertibles, excluidas, totales e invariantes | Desde F14-A el panel de vista previa muestra el resumen agregado; no expone importes individuales |
| Ver la vista previa técnica Patagonia | `vistaPreviaPatagonia`, `PanelVistaPreviaPatagonia` (F14-A) | Estado, métricas agregadas, incidencias por `SourceRef`, campos a corregir y pendientes separados por tipo | No evalúa parámetros de envío ni declara `APTO_TECNICAMENTE`; no descarga |
| Ver totales por banco | `ResultadoConciliacion.global` | Cantidad e importe de BNA y Patagonia | No valida el layout |
| Calcular registros esperados | `crearSpecPatagoniaB2`, `estrategiaLotesPatagonia` | `1 R0 + cantidadLotes R1 + cantidadPagos R2` | No produce bytes ni tamaño definitivo |
| Verificar el loteo | `estrategiaLotesPatagonia`, `validarLotesPatagonia` | Lotes consecutivos de hasta 999 pagos | No decide nada por sí solo |
| Evaluar la aptitud contractual | `evaluarAptitudTecnicaPatagonia` | Bloqueos, interpretaciones y cobertura | No está en la UI y exige `parametros` no nulos; F14-A no lo usa para declarar aptitud |
| Descargar archivos sintéticos | `PanelDescargaHomologacionSintetica` | Variantes cerradas BNA/Patagonia | Son sintéticas, no usan la corrida real y no son productivas |

### 1.3 Lo que no se puede verificar hoy

- **No se puede generar un TXT real.** `evaluarGeneracionPatagonia()` devuelve
  `HOMOLOGACION_PATAGONIA_PENDIENTE` antes de mapear y serializar;
  `generarPatagonia()` llama a esa evaluación y, por lo tanto, nunca llega a
  `serializarPatagonia()` con la compuerta cerrada.
- **No se puede descargar un archivo real desde la UI.** La única descarga bancaria es el
  panel sintético de CP-F8-C. No hay botón productivo ni una función que materialice un
  nombre real de Patagonia.
- **No se puede validar el envío.** La UI no captura fecha de presentación, fecha de
  acreditación, número de envío, concepto del R1 ni los separadores de PAT-14
  (D-065). Sin esos datos, la fachada devuelve `CONFIGURACION_INCOMPLETA` con
  `PARAMETROS_AUSENTES`.
- **No se puede resolver PAT-7 por defecto.** La política productiva devuelve
  `SIN_RESOLUCION('PAT-7/P-09/P-10')`. Solo una selección explícita por corrida, con
  snapshot y huella coherentes, resuelve técnicamente el tipo de liquidación.
- **No se puede usar el formato como si estuviera homologado.** PAT-10, PAT-12, PAT-14 y
  PAT-17 siguen abiertos; PAT-8 solo confirmó `001`.
- **No se puede afirmar que el banco aceptará el archivo.** No hay archivo enviado,
  acuse, canal confirmado ni aceptación.

### 1.4 Conclusión de la sección

Con datos reales, hoy se puede responder una pregunta valiosa: **¿los datos alcanzan para
que la conciliación cierre y para que el generador pueda construir el formato?** La
primera mitad —datos, conciliación, readiness y cobertura— se puede probar, y desde
F14-A se ve en el paso 5 mediante la vista previa de solo lectura, que además responde
“¿qué falta?” sin producir bytes. La segunda mitad —construcción y descarga— todavía no,
porque la compuerta y los pendientes contractuales lo impiden por diseño.

---

## 2. Qué impide actualmente descargar un TXT real

### 2.1 Las siete capas que bloquean la descarga

| # | Capa | Evidencia | Efecto concreto | Qué la desbloquearía |
|---|---|---|---|---|
| 1 | Compuerta productiva | `src/banks/patagonia-b2/autorizacion.ts`: `produccionPatagoniaHabilitada()` devuelve siempre `false` | `evaluarGeneracionPatagonia()` devuelve `HOMOLOGACION_PATAGONIA_PENDIENTE`; `generarPatagonia()` no serializa | Un mecanismo de autorización no falsificable y un checkpoint propio, fuera del alcance de F14 |
| 2 | Sin descarga real | `src/ui/App.tsx` y `PanelDescargaHomologacionSintetica.tsx`: solo hay descargas sintéticas | No existe botón, nombre real ni `downloadBytes` para la corrida RRHH | Una fase posterior, con homologación y autorización |
| 3 | Parámetros de envío ausentes | `ParametrosEnvioPatagonia` exige `fechaPresentacion`, `fechaAcreditacion`, `numeroEnvio`, `concepto`; D-065 difiere su captura | `CONFIGURACION_INCOMPLETA` / `PARAMETROS_AUSENTES` antes de la compuerta | Captura explícita y validada en una fase bancaria, no en F14 |
| 4 | PAT-7/P-09/P-10 sin resolver | `POLITICA_PATAGONIA_PRODUCTIVA.tipoLiquidacion()` devuelve `SIN_RESOLUCION('PAT-7/P-09/P-10')` | `MAPEO_NO_RESUELTO` con `POLITICA_SIN_RESOLUCION` | Confirmación del catálogo y decisión de empresa; la selección explícita solo resuelve técnicamente por corrida |
| 5 | Contrato abierto | PAT-10, PAT-12, PAT-14 y PAT-17 en `docs/04`; PAT-8 solo `001` | El archivo no puede considerarse conforme; PAT-8 bloquea tipos distintos de `001` | Respuestas bancarias o prueba de ingesta |
| 6 | Datos dependientes del alta | `docs/03` §B.1; `PAT_NUMERO_CUENTA` no se deriva del CBU | Faltantes o inválidos bloquean la fila; la UI solo corrige los campos editables del maestro (los `PAT_*` bancarios, dependencia incluida desde F14-A) | Alta bancaria completa y tabla de dependencias de RRHH |
| 7 | Homologación y canal | `docs/04`, `docs/06`, `F7_CONSULTAS_BANCARIAS.md` | No hay archivo aceptado, acuse, canal ni entorno de prueba confirmado | Consulta, envío controlado y aceptación del banco |

### 2.2 La compuerta no es el único bloqueo

Es importante no atribuir todo a `produccionPatagoniaHabilitada()`. Aun si la compuerta
se abriera hipotéticamente, la corrida real seguiría sin poder generar un archivo
correcto por cuatro motivos independientes:

1. La UI no tiene los parámetros de envío.
2. La política productiva no resuelve PAT-7.
3. PAT-8 bloquea cualquier documento distinto de `001`.
4. PAT-10, PAT-12, PAT-14 y PAT-17 no están confirmados.

Por eso F14 **no** propone abrir la compuerta ni simular su apertura. Propone una vista
previa que no necesita bytes.

### 2.3 Por qué no alcanza con “probar el serializador”

El serializador y el inspector están implementados y cubiertos por pruebas sintéticas.
Eso demuestra que el motor puede representar R0/R1/R2, pero no demuestra:

- que los datos reales del maestro alcancen;
- que la selección de tipo de liquidación cubra todas las descripciones;
- que el nombre real del archivo sea el que el banco espera;
- que el encoding y el fin de línea sean los correctos;
- que el banco acepte el archivo.

La prueba sintética es una garantía de regresión técnica, no una homologación.

---

## 3. Qué datos específicos necesita aportar RRHH

### 3.1 Campos `PAT_*` por empleado

La obligatoriedad es **por destino**: un campo `PAT_*` solo bloquea si la fila tiene
destino Patagonia. Para una fila BNA, un `PAT_*` inválido se informa pero no bloquea
(D-048). Para una fila Patagonia, los ocho campos son necesarios; la provincia es
condicional al tipo de documento `004`.

| Campo | Obligatorio en Patagonia | Validación | Origen | Depende del alta | Editable en la UI | Qué debe confirmar RRHH |
|---|---|---|---|---|---|---|
| `PAT_TIPO_CUENTA` | Sí | Catálogo `1` cuenta corriente / `2` caja de ahorro | Alta Patagonia | Sí | Sí | Tipo de cuenta informado por el banco |
| `PAT_NUMERO_CUENTA` | Sí | 1 a 10 dígitos | Alta Patagonia (A.2 campo 20B) | Sí | Sí | Número de cuenta exacto; **no** se deriva del CBU |
| `PAT_CODIGO_BANCO` | Sí | Exactamente 3 dígitos | Alta Patagonia (A.2 campo 35) | Sí | Sí | Código de la entidad donde está radicada la cuenta; hoy la regla congelada exige `034` |
| `PAT_CODIGO_SUCURSAL` | Sí | 1 a 5 dígitos | Alta Patagonia (A.2 campo 36) | Sí | Sí | Sucursal exacta del alta |
| `PAT_TIPO_DOCUMENTO` | Sí | Anexo I: `001`, `002`, `003`, `004`, `006` | Alta Patagonia | Sí | Sí | Tipo de documento; solo `001` está confirmado para este flujo |
| `PAT_NUMERO_DOCUMENTO` | Sí | 1 a 17 dígitos | Alta Patagonia | Sí | Sí | Número de documento; **no** se deriva del CUIL |
| `PAT_PROVINCIA_DOCUMENTO` | Solo con tipo `004` | Anexo II; vacía en los demás casos | Alta Patagonia | Sí | Sí | Provincia solo si el tipo es `004`; si no, debe quedar vacía |
| `PAT_CODIGO_DEPENDENCIA` | Sí | Hasta 15 caracteres; alfanumérico en el editor (1–15 A–Z/a–z/0–9); el parser conserva el texto tal cual | Tabla de dependencias | Sí, debe coincidir con el alta | **Sí** (desde F14-A) | Código de dependencia de la tabla oficial, sin espacios ni signos |

Notas:

- El `CBU` **no** se consume para Patagonia (D-056). Si una fila Patagonia trae CBU, no se
  usa para habilitar ni para validar el pago; un CBU de otra entidad solo se informa.
- La cuenta Patagonia no se calcula desde el CBU: el CBU tiene sucursal de 4 dígitos y
  bloque 2 con otra composición; B.2 pide sucursal de 5 y cuenta de 10.
- `PAT_CODIGO_DEPENDENCIA` **sí** está en `CAMPOS_EDITABLES_MAESTRO` desde F14-A: se
  corrige en el editor UPDATE-only con validación alfanumérica 1–15. El parser F2 no se
  reinterpretó; un maestro ya importado conserva su texto tal cual hasta que se edita.
- Un campo vacío no es lo mismo que un campo inválido: la incidencia y el motivo cambian,
  y la vista previa debe distinguirlos.

### 3.2 Datos de empresa

| Dato | Dónde se usa | Formato | Estado |
|---|---|---|---|
| `patagonia.numeroEmpresa` | R0 campo 4 y R1/R2 posiciones 197–200 | 1 a 4 dígitos | Perfil v3; equivalencia con el convenio ya respondida (PAT-6, `RC`); falta el valor real de la empresa |
| Convenio real | Nombre de archivo PAT-10 (`ACREXXXX`) | `XXXX` = convenio | `2416` vs `2614` sin cerrar |
| Fecha de presentación | R0 campo 5 | `AAAAMMDD`, sin calendario | No capturada; D-065 |
| Fecha de acreditación | R1 campo 9 | `AAAAMMDD`, sin calendario | No capturada; D-065 |
| Número de envío | R0 campo 6 y R1 | Dos dígitos `01`–`97` | No capturado; PAT-5 |
| Concepto del R1 | R1 campo 4 | Hasta 10 caracteres ASCII | No capturado; PAT-12 abierto |
| Separadores PAT-14 | Unión de registros | LF o CRLF y salto final | No capturados; PAT-14 abierto |

### 3.3 Checklist para RRHH

1. Completar los campos `PAT_*` **solo** en las filas con destino Patagonia; dejar vacías
   las filas BNA.
2. Verificar los ocho campos por empleado, incluida la dependencia.
3. Confirmar si la cuenta es de Banco Patagonia (`034`) o de un corresponsal. Con la regla
   actual, un código distinto de `034` bloquea la fila.
4. Revisar el tipo de documento: `001` es el único confirmado para el flujo; `004` además
   exige provincia.
5. Confirmar la provincia solo para `004`; en los demás casos debe estar vacía.
6. Aportar el código de dependencia desde la tabla oficial, alfanumérico y de hasta 15
   caracteres.
7. No completar la cuenta Patagonia con el CBU ni derivar el documento del CUIL.
8. Aportar el número de EMPRESA del perfil v3 y el convenio real.
9. Definir, si se van a probar los parámetros operativos, fecha de presentación, fecha de
   acreditación, número de envío y concepto del R1. Si no, la vista previa debe declararlos
   como pendientes y no inventarlos.
10. Confirmar por escrito que los datos reales se usan solo en la máquina local, sin
    subirlos al repositorio, sin pegarlos en logs y sin incluirlos en informes.

---

## 4. Qué decisiones están respaldadas por la documentación

### 4.1 Decisiones vigentes y su alcance

| Decisión | Estado | Fuente | Qué permite | Qué no permite |
|---|---|---|---|---|
| Producción Patagonia cerrada por construcción | Aprobada / implementada | D-090; `autorizacion.ts` | Evaluar técnicamente sin generar | Generar, descargar o enviar |
| PAT-1 `ESPACIOS` y PAT-2 `ALFANUMERICA` | Confirmadas solo para esas hipótesis | PC-01/PC-02; `spec.ts` | Construir la spec con esas hipótesis | Convertir `CEROS` o `NUMERICA` en válidas; homologar |
| PAT-8 limitado a `001` | Confirmada la restricción del flujo | `generacionPatagonia.ts` | Aceptar `001` | Aceptar `002`, `003`, `004` o `006` sin nueva confirmación |
| PAT-4 provincia `00` cuando no aplica | Decisión interna | `politica.ts` | Completar R2 sin inventar provincia | Afirmar que el banco lo confirmó |
| PAT-9/P-14 nombre `APELLIDO NOMBRE` | Decisión interna | `politica.ts` | Construir nombres normalizados sin truncar | Homologar la composición |
| PAT-16 comprobante `0000000` solo si falta legajo | Decisión interna | `politica.ts` | Resolver el caso ausente | Aceptar un legajo presente inválido |
| P-20 lotes consecutivos de hasta 999 | Decisión interna | `loteo.ts` | Loteo determinista y validable | Elegir otra estrategia sin decisión |
| Cero captura de parámetros en F3 | Aprobada | D-065 | Declarar `CONFIGURACION_INCOMPLETA` con honestidad | Capturarlos por inferencia o default |
| Separación contrato / homologación | Aprobada | D-090 | Distinguir regla documental de archivo aceptado | Declarar homologado por tener tests |
| Datos reales solo local, nunca en repo | Aprobada | D-092; `docs/06` | Probar localmente con datos reales | Versionar nómina, TXT, CUIL, CBU o nombres |
| Harness sintético cerrado | Aprobada | D-093 | Descargar variantes sintéticas | Usar la corrida RRHH para producir bytes |
| Catálogo provisional del Anexo III y selección explícita | Aprobada como decisión documental | D-095 | Resolver técnicamente el tipo por corrida | Cerrar PAT-7 o implementar P-09 automático |
| PAT-17 congelada; R2 usa `PAT_CODIGO_BANCO`; R0 conserva `034` | Aprobada / congelada | D-086 | Mantener el criterio actual sin tocar conciliación | Aplicar `034` fijo en R2 o habilitar otras entidades |
| D-048: solo bloquea el campo que el destino consume | Aprobada | `docs/03` §B.3; `cruce.ts` | Informar campos del otro banco sin bloquear | Ignorar un campo requerido por Patagonia |
| D-056: CBU solo BNA | Aprobada | `docs/03`, `docs/04` | Usar Patagonia sin CBU | Derivar la cuenta Patagonia del CBU |
| Precedencia de readiness | Aprobada | `readiness.ts` | Estado por banco con motivos ordenados | Generar con pendientes globales |

### 4.2 Lo que sigue sin decisión

- El catálogo vigente de PAT-7 para B.2 y la validez de `005`, `006` y `007`.
- El mapeo P-09 de clasificaciones internas a códigos Patagonia.
- El nombre exacto del archivo, la extensión, el relleno y el convenio real (PAT-10).
- Si el concepto del R1 es texto libre o catálogo y cómo se resuelve `HAB.05/00`
  (PAT-12).
- El encoding, el separador de línea y el salto final (PAT-14).
- Si el R2 debe llevar `034` siempre o el código de la entidad donde está la cuenta, y el
  tratamiento del corresponsal con fecha diferida (PAT-17/P-30).
- Si `004` sigue admitido para B.2 y cuál es el código de documento extranjero (PAT-8).
- El valor real del número de EMPRESA/convenio (PAT-6: la equivalencia ya fue respondida
  por el banco; el dato lo aporta la empresa).
- El canal, el acuse, el entorno de prueba y la aceptación de datos reales.

---

## 5. Qué problemas técnicos habría que corregir

Esta sección separa **problemas técnicos internos** de **pendientes bancarios**. Ninguno
se corrigió en F14: son hallazgos para un checkpoint posterior.

### 5.1 Falta un adaptador de vista previa de solo lectura (F14-T1)

**Evidencia.** `evaluarAptitudTecnicaPatagonia()` recibe
`EntradaGeneracionPatagonia`, cuyo campo `parametros` es
`ParametrosEnvioPatagonia | null`. Si es `null`, la función devuelve
`CONFIGURACION_INCOMPLETA` con `PARAMETROS_AUSENTES` antes de evaluar readiness,
cobertura o política. Si no es `null`, exige fecha de presentación, fecha de
acreditación, número de envío y concepto, que la UI no captura (D-065).

**Impacto.** Con una nómina real cargada desde la UI no existe hoy una función que
responda “¿los datos alcanzan?” sin inventar parámetros operativos. Pasar fechas o
conceptos ficticios sería una simulación deshonesta y podría confundirse con una
validación.

**Corrección recomendada.** Extraer la preparación técnica para que acepte solo
`ConfiguracionTecnicaPatagonia` (PAT-1, PAT-2, PAT-14) y no
`ParametrosEnvioPatagonia`, o crear una fachada nueva
`vistaPreviaPatagonia.ts` que reutilice los mismos controles y declare los parámetros
operativos como “no evaluados”. No debe serializar ni descargar.

**Estado F14-A (16-11-2026).** Implementado `src/run/vistaPreviaPatagonia.ts` con
`CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA` (PAT-1 `ESPACIOS`, PAT-2
`ALFANUMERICA`, separadores explícitos) y el panel `PanelVistaPreviaPatagonia` en el
paso 5. La entrada no recibe `ParametrosEnvioPatagonia`; el resultado declara
`parametrosEnvioEvaluados: false` y `permiteDescarga: false`.

### 5.2 La aptitud técnica no valida los valores operativos (F14-T2)

**Evidencia.** `crearSpecPatagoniaB2()` solo usa las hipótesis PAT-1/PAT-2 y los
separadores PAT-14. `puntosSinResolver()` no llama a `validarFechaPatagonia()`,
`validarNumeroEnvioPatagonia()` ni `validarConceptoPatagonia()`; esas validaciones viven
en `mapeo.ts`, que la aptitud no ejecuta.

**Impacto.** `APTO_TECNICAMENTE` puede convivir con una fecha vacía, un número de envío
fuera de `01`–`97` o un concepto inválido, porque esos valores se validan recién al
mapear. Una vista previa que reuse la aptitud sin aclararlo podría mostrar “apto” antes
de tiempo.

**Corrección recomendada.** La vista previa debe mostrar dos niveles: “aptitud de datos
y contrato” y “parámetros operativos: no evaluados / pendientes”. Si se decide
prevalidarlos, usar exactamente los validadores bancarios y etiquetarlos como control
técnico, nunca como aceptación del banco.

**Estado F14-A.** La vista previa nunca devuelve `APTO_TECNICAMENTE`: su estado máximo
es `DATOS_COMPLETOS` y siempre lista fecha de presentación, fecha de acreditación,
número de envío, concepto R1 y PAT-14 como parámetros no evaluados.

**Estado F14-D.2.** Con la captura del paso 5, los cuatro parámetros se evalúan con
esos mismos validadores (`FALTANTE` / `INVALIDO` / `VALIDO_TECNICO`, etiquetados como
control técnico) y PAT-14 sigue como no evaluado; el estado máximo sigue siendo
`DATOS_COMPLETOS` (§10.11).

### 5.3 “Concepto de pago” designa el tipo de liquidación del R2 (F14-T3)

**Evidencia.** `PanelTipoLiquidacionPatagonia` muestra `codigo` y `concepto` del
`CATALOGO_TIPOS_LIQUIDACION_PATAGONIA`. Ese código se mapea a `r2_tipoLiquidacion`
(posiciones 101–103). El campo `concepto` del R1 (posiciones 7–16) es otro dato:
`ParametrosEnvioPatagonia.concepto`, que la UI no captura.

**Impacto.** RRHH puede creer que está eligiendo el concepto de 10 caracteres del R1
cuando en realidad elige el código de 3 dígitos del R2. Es una ambigüedad de etiqueta con
riesgo operativo.

**Corrección recomendada.** Renombrar la etiqueta a “Tipo de liquidación (R2)” y reservar
“Concepto (R1)” para el campo de envío cuando PAT-12 se cierre. No cambiar el catálogo ni
el mapeo.

**Estado F14-A.** Etiqueta renombrada a «Tipo de liquidación (R2)» en el panel del paso
2 y en sus ayudas. Los parámetros no evaluados siguen llamando «concepto del R1» al
campo de PAT-12, para no mezclar ambos datos.

### 5.4 `PAT_CODIGO_DEPENDENCIA` ya es editable y su documentación quedó actualizada (F14-T4)

**Evidencia.** Antes de F14-A, `CAMPOS_EDITABLES_MAESTRO` excluía
`PAT_CODIGO_DEPENDENCIA`; el comentario de `maestro.ts` decía “PAT-2 pendiente” y
`docs/03` §B.1 la marcaba “BLOQUEADA por PAT-2 (A vs N)”, aunque PAT-2 ya estaba
confirmada para `ALFANUMERICA` (PC-02).

**Impacto original.** El operador no podía corregir desde la UI un campo requerido y la
documentación sugería un bloqueo que ya no correspondía a la hipótesis confirmada.

**Estado F14-A.** `PAT_CODIGO_DEPENDENCIA` es editable en el editor UPDATE-only. La
validación del editor exige 1–15 caracteres alfanuméricos (A–Z, a–z, 0–9), sin espacios
ni signos, y mantiene la revisión lógica y la trazabilidad existentes. El parser F2 no se
reinterpretó: conserva su regla histórica para los maestros ya importados. `docs/03` §B.1
y D-066 quedaron actualizados; la decisión se registra en D-096.

### 5.5 Validación de dependencia distinta entre maestro y capa bancaria (F14-T5)

**Evidencia.** El validador del maestro (`dependencia()`) solo controla longitud máxima
de 15 caracteres. El validador bancario (`validarDependenciaPatagonia()`) exige
`^[A-Za-z0-9]+$`, sin espacios ni signos. La conciliación puede aceptar un valor que el
mapper rechazará después.

**Impacto.** Una fila puede aparecer lista en readiness y fallar recién en el mapeo. La
vista previa debe detectarlo antes y explicar el campo.

**Corrección recomendada.** Que la vista previa aplique el validador bancario y muestre
“valor no representable en el layout”. Alinear el validador del maestro requiere una
decisión aparte; no hacerlo por inferencia.

**Estado F14-A.** El editor del maestro aplica la regla alfanumérica al guardar
`PAT_CODIGO_DEPENDENCIA`; la vista previa informa por `SourceRef` los campos faltantes o
inválidos que readiness detecta (`CAMPO_PATAGONIA_FALTANTE` / `CAMPO_PATAGONIA_INVALIDO`).
El parser de importación y el motor de conciliación conservan sus reglas para no
reinterpretar maestros ya cargados.

### 5.6 El concepto del R1 acepta todo ASCII imprimible (F14-T6)

**Evidencia.** `validarConceptoPatagonia()` delega en `validarTextoAsciiPatagonia()`, que
acepta `0x20`–`0x7E`, incluidos `.` y `/`. PAT-12 afirma un alfabeto qwerty sin Ñ, acentos
ni signos, pero el ejemplo `HAB.05/00` contradice esa afirmación.

**Impacto.** El código no rechaza valores que el alfabeto confirmado podría rechazar. No
es un bug demostrado: PAT-12 sigue abierto. Sí es un riesgo de que la vista previa
transmita una conformidad que no existe.

**Corrección recomendada.** Mostrar “validación técnica ASCII; PAT-12 abierto” y no
endurecer el alfabeto hasta que el banco responda.

**Estado F14-A.** La vista previa lista `CONCEPTO_R1` como parámetro no evaluado y
`PAT-12` como requisito de homologación. No muestra conformidad sobre el alfabeto.

**Estado F14-D.3 (30-11-2026).** Con aprobación del usuario se aplica parcialmente
PC-12: el concepto exige `A–Z`, `0–9` y espacios simples internos (1–10), sin
transformar. Además se corrige un defecto concreto: el validador anterior aceptaba un
concepto de solo espacios. PAT-12 sigue `INTERPRETACION_PENDIENTE` (§10.12, D-100).

### 5.7 PAT-8 y PAT-4/`004`: camino inalcanzable (F14-T7)

**Evidencia.** PAT-8 solo confirmó `001`; cualquier otro tipo produce
`TIPO_DOCUMENTO_NO_CONFIRMADO`. PAT-4 exige provincia solo con `004`. En el flujo actual,
un empleado con `004` bloquea por PAT-8 antes de que la provincia importe.

**Impacto.** Si la nómina real contiene `004`, la prueba se detiene por contrato, no por
datos. RRHH no debe “cambiar” el tipo para destrabar la prueba.

**Corrección recomendada.** La vista previa debe distinguir “bloqueo contractual PAT-8” de
“dato faltante”; no pedir corrección de datos cuando el problema es de homologación.

**Estado F14-A.** Cuando hay pagos con un tipo de documento distinto de `001`, la vista
agrega `TIPO_DOCUMENTO_PAT_8` a los requisitos de homologación y no lo presenta como un
dato faltante ni como una corrección de cuenta.

### 5.8 PAT-17, el R2 y el corresponsal (F14-T8)

**Evidencia.** El R2 toma `PAT_CODIGO_BANCO` del maestro; `reglaBancoCompatible` espera
`034` y bloquea otra entidad. La respuesta 10 del banco sostiene `034` siempre y, para
corresponsal, fecha diferida con acreditación ≥24 horas hábiles. D-086 mantiene la regla
congelada y la modalidad diferida no está modelada.

**Impacto.** Una cuenta de corresponsal puede bloquear en conciliación por código distinto
de `034`, o podría llegar a un R2 con un código que la respuesta del banco no respalda.
La fecha diferida no se valida en ningún punto.

**Corrección recomendada.** Para la prueba local, usar cuentas Plan Sueldos con `034` y
mostrar la tensión en la vista previa. No cambiar la regla ni la conciliación.

**Estado F14-A.** `PAT-17` se muestra como requisito de homologación pendiente en la
vista previa. No se modificó `reglaBancoCompatible` ni la conciliación.

### 5.9 PAT-10 no tiene nombre real materializado (F14-T9)

**Evidencia.** La descarga sintética usa `ACREXXXX.TXT`; no existe una función productiva
que componga el nombre real. El convenio `2416` vs `2614` sigue abierto.

**Impacto.** No se puede previsualizar un nombre de archivo real ni afirmar que el banco
lo aceptará. Inventar el convenio sería peor que no mostrarlo.

**Corrección recomendada.** La vista previa debe omitir el nombre o mostrar “pendiente
PAT-10”. No incluir descarga.

**Estado F14-A.** La vista previa no calcula ni muestra nombre de archivo y no ofrece
descarga. `PAT-10` aparece como requisito de homologación pendiente.

### 5.10 La UI no muestra cobertura ni registros esperados (F14-T10)

**Evidencia.** `App.tsx` muestra readiness y resultados, pero no llama a
`coberturaPagosPatagonia()` ni a `estrategiaLotesPatagonia()` para la corrida real. El
panel sintético muestra registros, pero de otro archivo.

**Impacto.** El operador no puede ver si todas las filas asignadas a Patagonia se
convirtieron ni cuántos registros tendría el archivo. Una fila podría desaparecer sin que
lo note.

**Corrección recomendada.** Agregar el panel de vista previa con cobertura, loteo y
conteo, sin bytes.

**Estado F14-A.** Implementado el panel en el paso 5 con asignados, completos,
pendientes, importe total/asignado/representado/pendiente, incidencias por `SourceRef`,
campos a corregir y pendientes bancarios. La cobertura expone además `completa`,
`refsUnicas`, `totalesCoinciden` y `globalCoincide`. El loteo se evalúa para detectar
falta de resolución de la política, pero no se muestran cantidad de lotes ni registros
esperados: esa vista no produce bytes ni nombre de archivo.

### 5.11 La selección depende de snapshot, huella y revisión (F14-T11)

**Evidencia.** `resolverSeleccionLiquidacionPatagonia()` devuelve `null` si falta el
snapshot, si la huella no coincide o si la revisión no coincide. La fachada cae entonces
en la política productiva y PAT-7 queda sin resolver. Cambiar una selección invalida la
conciliación y obliga a volver a validar.

**Impacto.** Una vista previa que calcule su propia selección, cachee un estado viejo o no
use la misma revisión que la conciliación mostrará un pendiente falso o una cobertura
incompleta.

**Corrección recomendada.** La vista previa debe consumir el `EstadoCorrida` y el
`ResultadoConciliacion` vigentes, con la misma revisión C5-A; no debe construir una
política paralela.

**Estado F14-A.** La vista recibe `perfil`, `conciliacion`, el snapshot de selección y la
huella vigentes; reutiliza `resolverSeleccionLiquidacionPatagonia()` y compara la
revisión con la estampada al conciliar. En la UI se deriva de `resultado`: al invalidarse
la conciliación, el panel desaparece y exige volver a validar.

### 5.12 “Apto técnico” no significa “listo para pagar” (F14-T12)

**Evidencia.** `evaluarAptitudTecnicaPatagonia()` devuelve `APTO_TECNICAMENTE` con
`autorizadoParaGenerar: false` y `motivoAutorizacion:
'HOMOLOGACION_PATAGONIA_PENDIENTE'`. La compuerta es independiente del contrato.

**Impacto.** Una etiqueta “APTO” en la UI podría interpretarse como autorización. Hay que
evitar ese mensaje ambiguo.

**Corrección recomendada.** Mostrar “Apto técnicamente para revisión” y, siempre,
“Producción cerrada / homologación pendiente”. No usar verde de “listo” ni iconografía de
pago.

**Estado F14-A.** La vista evita por completo la etiqueta `APTO_TECNICAMENTE`. Su estado
máximo es “Datos completos · no apto para enviar”, con una nota fija de que la
homologación y los parámetros de envío siguen pendientes.

### 5.13 Privacidad y guardrails de la vista previa (F14-T13)

**Evidencia.** `docs/06` prohíbe logs de datos personales, importes y PII; el harness
sintético está separado de la corrida RRHH. La app no tiene backend ni persistencia.

**Impacto.** Una vista previa que registre valores, exporte un resumen con PII o genere un
archivo podría violar la política de datos.

**Corrección recomendada.** Sin logs de valores; sin `Blob`, sin `downloadBytes`, sin
serialización; tests con datos sintéticos; `check:sensitive` en el pipeline.

**Estado F14-A.** La vista es una función pura que no escribe logs, no persiste, no
serializa bytes y no expone cuentas, documentos, CUIL ni importes individuales. Las
pruebas unitarias, de integración y E2E usan solo datos sintéticos y verifican la
ausencia de descarga y de valores sensibles.

---

## 6. Qué cuestiones deben resolver los bancos antes de una prueba de ingesta

### 6.1 Preguntas bancarias abiertas

| Pregunta | Qué falta confirmar | Por qué bloquea | Quién responde | Evidencia necesaria |
|---|---|---|---|---|
| PAT-7 | Catálogo vigente del Anexo III para B.2; validez de `005`, `006` y `007`; si el banco valida el código | Sin catálogo confirmado no se puede afirmar que el R2 101–103 sea correcto | Banco Patagonia + Empresa | Respuesta escrita o tabla oficial |
| PAT-8 | Si `004` sigue admitido para B.2 y qué código corresponde a documento extranjero | Hoy solo `001` está confirmado; `004` bloquea el flujo | Banco Patagonia | Respuesta escrita o instructivo |
| PAT-10 | Nombre exacto, significado de `XXXX`, extensión, relleno y si el banco valida el nombre | Sin nombre real no hay archivo entregable; `2416` vs `2614` abierto | Banco Patagonia + Empresa | Respuesta escrita o instructivo |
| PAT-12 | Alfabeto exacto de las 10 posiciones; texto libre vs catálogo; contradicción `HAB.05/00` | El concepto del R1 no puede validarse contra una regla cerrada | Banco Patagonia | Respuesta escrita, tabla o ejemplo oficial |
| PAT-14 | Encoding, CRLF/LF/otro, salto final | Define los bytes de unión; sin esto no hay tamaño ni archivo definitivo | Banco Patagonia | Respuesta escrita o prueba de ingesta |
| PAT-17 / P-30 | `034` siempre en R2 o código de la entidad; alcance corresponsal y fecha diferida ≥24 h hábiles | La regla actual usa `PAT_CODIGO_BANCO` y congela `034`; la modalidad diferida no está modelada | Banco Patagonia + Empresa | Respuesta escrita o instructivo actualizado |
| PAT-6 | ~~Si el número de EMPRESA es el número de convenio~~ **Respondida** (PAT-RESP 4: son el mismo dato). Falta solo el valor real | Afecta el perfil y el nombre PAT-10 | Empresa | Configuración real del perfil |
| Canal y acuse | Quién recibe, por qué vía, qué comprobante devuelve, si hay entorno de prueba | Sin canal no hay prueba de ingesta; el envío web sin encriptar no alcanza como proceso | Banco Patagonia | Instructivo, contacto y acuse |
| Datos reales | Si el banco acepta una nómina real para la prueba y bajo qué condiciones | D-092 permite datos reales solo localmente; falta la autorización del banco | Banco Patagonia + Empresa | Respuesta escrita y acuerdo de tratamiento |
| Validación del archivo | Si el banco devuelve errores por registro o solo acepta/rechaza | Sin feedback no se puede cerrar PAT-12/PAT-14/PAT-17 | Banco Patagonia | Instructivo o respuesta |

### 6.2 Preguntas de empresa

| Pregunta | Quién decide | Estado |
|---|---|---|
| Mapeo P-09 de clasificaciones internas a códigos Patagonia | Empresa / RRHH | Abierto; el banco no interpreta Finnegans |
| Concepto real por descripción exacta | Empresa / RRHH | Selección explícita disponible; no hay default |
| Convenio real (`2416` vs `2614`) | Empresa | Abierto |
| Cuentas `034` o corresponsal | Empresa / RRHH | Abierto; la regla actual bloquea códigos distintos de `034` |
| Alcance de la prueba: ¿una liquidación completa o un subconjunto? | Empresa | A definir |
| Autorización para usar datos reales en la máquina local | Empresa / RRHH | Necesaria antes de la prueba |

### 6.3 Lo que el banco no debe responder

No se le debe pedir al banco que interprete clasificaciones de Finnegans ni que defina el
mapeo P-09. Esa es una decisión de empresa. Al banco se le pregunta por el catálogo, el
formato, el nombre, el encoding, el código de banco y el canal.

---

## 7. Propuesta mínima para permitir una prueba local segura

> **Estado F14-A (16-11-2026).** Esta sección conserva la propuesta original. La vista
> previa de solo lectura se implementó en F14-A con un contrato más acotado que el
> propuesto (sin loteo visible ni fila por empleado): ver §10. La prueba con datos reales
> sigue sin ejecutarse.

### 7.1 Principios

1. **Sin bytes.** La vista previa no serializa, no calcula SHA-256 y no produce ningún
   archivo.
2. **Sin descarga.** No hay `Blob`, `URL.createObjectURL`, `downloadBytes` ni nombre de
   archivo real.
3. **Sin bypass.** No se toca `produccionPatagoniaHabilitada()`, no se agregan flags,
   variables de entorno ni parámetros que abran la compuerta.
4. **Sin datos inventados.** No se completan fechas, número de envío, concepto ni
   convenio. Se muestran como pendientes.
5. **Reutilización.** Se usan las mismas reglas de conciliación, readiness, cobertura,
   loteo y selección; no se duplican.
6. **Datos reales solo en memoria.** Nada se persiste, se registra ni se versiona.

### 7.2 Alcance funcional de la vista previa

| Bloque | Qué muestra | Fuente |
|---|---|---|
| A. Configuración y contrato | Perfil v3, número de EMPRESA, PAT-1/PAT-2, bloqueos contractuales, interpretaciones pendientes | `perfil`, `crearSpecPatagoniaB2`, `aptitudPatagonia` |
| B. Readiness | Estado Patagonia y motivos ordenados: global, sin registros, bloqueantes, revisiones, configuración, generador | `evaluarReadiness` |
| C. Cobertura | Asignadas, convertidas, no convertibles, excluidas, totales, invariantes y refs únicas | `analizarCoberturaPagosPatagonia` |
| D. Selección | Descripción exacta, código provisional, cantidad de filas, revisión y huella; o “sin selección” | `resolverSeleccionLiquidacionPatagonia` |
| E. Loteo y registros | Cantidad de lotes, tamaño de cada lote, números de lote, pagos y registros esperados | `estrategiaLotesPatagonia`, `crearSpecPatagoniaB2` |
| F. Filas | Por empleado: referencia, legajo, estado, motivo, campo afectado, tipo de liquidación e importe; datos `PAT_*` como válido/vacío/inválido y valor enmascarado | `ResultadoConciliacion`, `cobertura` |
| G. Pendientes operativos | Fecha de presentación, fecha de acreditación, número de envío, concepto R1, PAT-14, PAT-10, PAT-12, PAT-17 | Constantes de la fachada y documentación |
| H. Advertencia | “NO PRODUCTIVO / NO HOMOLOGADO / SIN ARCHIVO” | Texto fijo |

### 7.3 Contrato técnico propuesto

Módulo puro y browser-safe, por ejemplo `src/run/vistaPreviaPatagonia.ts`:

```ts
interface EntradaVistaPreviaPatagonia {
  readonly estado: EstadoCorrida;
  readonly conciliacion: ResultadoConciliacion;
  readonly configuracion: ConfiguracionTecnicaPatagonia;
}

type ResultadoVistaPreviaPatagonia =
  | {
      readonly estado: 'VISTA_PREVIA_NO_DISPONIBLE';
      readonly motivos: readonly MotivoVistaPreviaPatagonia[];
      readonly pendienteHomologacion: true;
    }
  | {
      readonly estado: 'VISTA_PREVIA_LISTA';
      readonly readiness: PatagoniaReadiness;
      readonly contrato: AptitudPatagonia;
      readonly cobertura: CoberturaPagosPatagonia;
      readonly seleccion: ResumenSeleccionVistaPrevia | null;
      readonly loteo: ResumenLoteoVistaPrevia;
      readonly registrosEsperados: number;
      readonly filas: readonly FilaVistaPreviaPatagonia[];
      readonly pendientesOperativos: readonly PendienteOperativoPatagonia[];
      readonly aptoParaRevision: boolean;
      readonly autorizadoParaGenerar: false;
      readonly pendienteHomologacion: true;
    };
```

Reglas del contrato:

- No recibe `ParametrosEnvioPatagonia`; recibe solo `ConfiguracionTecnicaPatagonia`.
- No devuelve `Uint8Array`, `Blob`, hash ni nombre de archivo.
- No importa `serializarPatagonia`, `generarPatagonia`, `export/download` ni nada de
  `src/export/**`.
- Puede llamar a `produccionPatagoniaHabilitada()` solo para mostrar `false`; no lo usa
  para decidir bytes porque no hay bytes.
- No escribe en `localStorage`, `sessionStorage`, IndexedDB ni red.
- No registra valores de celdas, CUIL, cuentas ni importes en consola.

Reutilización sugerida:

- `perfilPatagoniaDesdePerfil()`
- `evaluarReadiness()`
- `crearSpecPatagoniaB2()` y `aptitudPatagonia()`
- `analizarCoberturaPagosPatagonia()` (hoy privada; exponerla por la fachada o extraerla
  sin cambiar reglas)
- `resolverSeleccionLiquidacionPatagonia()` y
  `politicaPatagoniaDesdeResolucionPatagonia()`
- `estrategiaLotesPatagonia()` y `validarLotesPatagonia()`
- `validarDependenciaPatagonia()` y `validarConceptoPatagonia()` para advertencias
  tempranas, claramente etiquetadas como control técnico

### 7.4 Integración en la UI

- Agregar un panel “Vista previa técnica Patagonia (sin archivo)” en el paso 5,
  después de los resultados y antes de las descargas sintéticas.
- Encabezado con insignia **“NO PRODUCTIVO / NO HOMOLOGADO”**.
- Sin botón de descarga, sin nombre de archivo, sin “generar”.
- Mostrar los bloques A–H en tarjetas compactas.
- En la tabla por empleado, mostrar referencia/legajo y estado de cada campo `PAT_*`;
  enmascarar números de cuenta y documento. No mostrar CUIL.
- Permitir filtrar por “no convertibles”, “sin selección”, “bloqueo contractual” y
  “dato faltante”.
- Si la configuración está incompleta, mostrar exactamente qué falta y no un estado
  vacío.

### 7.5 Guardrails y pruebas

Pruebas unitarias:

- `produccionPatagoniaHabilitada()` sigue en `false`.
- La vista previa no devuelve bytes, no importa el serializador y no llama a descarga.
- Cobertura: asignadas = convertidas + no convertibles; sin filas perdidas.
- Filas reasignadas por `ASIGNAR_DESTINO` incluidas solo si la decisión está vigente.
- Snapshot/huella/revisión incompatibles → política productiva → PAT-7 pendiente, sin
  falsos “apto”.
- Frontera de loteo: 999 y 1000 pagos; 9999 lotes; exceso → inválido.
- Campo `PAT_*` faltante, inválido y provincia incompatible.
- Dependencia no alfanumérica detectada antes del mapeo.
- Tipo de documento `004` reportado como bloqueo contractual PAT-8, no como dato.
- `PAT_CODIGO_BANCO` distinto de `034` reportado como bloqueo de entidad.
- Sin PII en el resultado agregado ni en logs.

Guardrail estático:

- El módulo de vista previa no puede importar `serializarPatagonia`,
  `generarPatagonia`, `src/export/**`, `Blob` ni `URL.createObjectURL`.
- El módulo no puede estar en el grafo de la composición sintética.

Pruebas e2e:

- Solo con datos sintéticos; la corrida real no participa.
- Verificar que el panel no tiene botón de descarga y que el texto “NO PRODUCTIVO”
  está visible.

### 7.6 Qué no incluye la propuesta

- No genera TXT.
- No calcula hash de un archivo real.
- No compone el nombre `ACREXXXX.TXT`.
- No valida fechas, número de envío ni concepto como si fueran definitivos.
- No envía nada al banco.
- No abre la compuerta.
- No reemplaza la homologación.

### 7.7 Criterio de aceptación de la vista previa

La vista previa se considera aceptable si, con una nómina real local:

1. Muestra todas las filas asignadas a Patagonia, sin omitir ninguna.
2. Distingue convertidas, no convertibles, excluidas por neto cero y sin selección.
3. Muestra el campo y el motivo de cada bloqueo.
4. Informa la cantidad de lotes y los registros esperados.
5. Informa la cobertura de la selección por descripción y por `SourceRef`.
6. Declara los parámetros operativos y los pendientes bancarios como no evaluados.
7. Nunca muestra “listo para pagar” ni habilita una descarga.
8. No registra ni persiste datos personales.

---

## 8. Plan de prueba local propuesto (sin ejecutar)

Este plan queda documentado para cuando se apruebe la vista previa. **No se ejecutó en
F14.** La vista previa ya existe (F14-A), pero la prueba con datos reales sigue pendiente
de los acuerdos bancarios y de empresa de §6.

| Paso | Acción | Resultado esperado | Qué no hacer |
|---|---|---|---|
| 0 | Crear/verificar rama y respaldo local | Rama `f14-pruebas-controladas-patagonia`, `main` intacto | No tocar `main` |
| 1 | Cargar Finnegans | Filas y descripciones importadas | No subir el XLSX al repo |
| 2 | Cargar el maestro | Registros y estados `PAT_*` | No pegar CUIL/cuentas en notas |
| 3 | Configurar perfil v3 | `numeroEmpresa` válido | No inventar convenio |
| 4 | Seleccionar descripciones Patagonia | Todas las descripciones con un código | No dejar borradores silenciosos |
| 5 | Conciliar | Estado global y por banco | No forzar decisiones para “pasar” |
| 6 | Revisar readiness | Motivos y campos afectados | No confundir bloqueo contractual con dato |
| 7 | Abrir vista previa (disponible desde F14-A) | Cobertura, incidencias y pendientes | No generar ni descargar |
| 8 | Registrar evidencia | Fecha, commit, conteos agregados, códigos | No incluir PII ni importes reales |
| 9 | Decidir siguiente paso | Datos → RRHH; contrato → banco | No habilitar producción |

Checklist de cierre de la prueba:

- [ ] `main` sigue en el commit de base.
- [ ] No se agregó ningún archivo con datos reales.
- [ ] No se generó ni descargó ningún TXT.
- [ ] La cobertura no perdió filas.
- [ ] Los bloqueos están clasificados como datos, contrato u homologación.
- [ ] La evidencia local no contiene PII.
- [ ] La compuerta sigue cerrada.

---

## 9. Conclusión

F14 confirma que **la prueba de datos y conciliación es viable hoy**, pero **la prueba de
formato y descarga no lo es**. El circuito Patagonia está técnicamente implementado de
punta a punta, con reglas, spec, mapper, serializador, inspector y fachada; sin embargo,
la producción está cerrada por diseño y los pendientes bancarios impiden afirmar que un
archivo real sea correcto.

La vista previa de solo lectura es la forma más segura de avanzar: permite que RRHH y el
equipo técnico vean si los datos alcanzan, si la cobertura cierra y qué falta, sin
producir bytes ni habilitar pagos. **F14-A la implementó** como adaptador puro
(`src/run/vistaPreviaPatagonia.ts`) y panel de solo lectura en el paso 5, con pruebas
unitarias, de integración y E2E. No toca la compuerta, el serializador ni la conciliación.

**Recomendación:** usar la vista previa de F14-A para la revisión local de datos y
selecciones. La prueba de formato y descarga sigue bloqueada por PAT-7, PAT-8, PAT-10,
PAT-12, PAT-14, PAT-17, la homologación bancaria y el canal de envío. No se debe generar
ni descargar un TXT real hasta cerrar esos pendientes.

---

## 10. Implementación F14-A (16-11-2026)

### 10.1 Alcance implementado

-   Adaptador puro `src/run/vistaPreviaPatagonia.ts`: recibe `perfil`, `conciliacion`,
    snapshot de selección y huella; no recibe `ParametrosEnvioPatagonia`, no importa el
    serializador, no calcula hash, no arma nombre de archivo y no consulta
    `produccionPatagoniaHabilitada()`.
-   Panel `src/ui/PanelVistaPreviaPatagonia.tsx` integrado en el paso 5, visible solo con
    una conciliación vigente. No tiene botón, enlace ni texto de descarga.
-   Estados: `SIN_CONCILIACION`, `CONCILIACION_NO_CERRADA`, `SIN_PAGOS_PATAGONIA`,
    `REQUIERE_CORRECCIONES`, `REQUIERE_DECISIONES`,
    `CONFIGURACION_EMPRESA_PENDIENTE` y `DATOS_COMPLETOS`. Ninguno es
    `APTO_TECNICAMENTE`.
-   Métricas agregadas: asignados, completos, pendientes, importe total, asignado,
    representado y pendiente.
-   Clasificación separada: datos faltantes, datos inválidos, decisiones de empresa
    (tipo de liquidación R2), requisitos de homologación y parámetros de envío no
    evaluados.
-   Incidencias por `SourceRef` y campos a corregir (`FALTANTE` / `INVALIDO`), sin
    valores de cuenta, documento, CUIL ni importes individuales.
-   Reutilización de `evaluarReadiness`, `crearSpecPatagoniaB2`, `aptitudPatagonia`,
    `coberturaPagosPatagonia`, `pagosPatagoniaDesdeConciliacion`,
    `resolverSeleccionLiquidacionPatagonia`,
    `politicaPatagoniaDesdeResolucionPatagonia`,
    `revisionSeleccionLiquidacionPatagonia`, `lineasBancariasEfectivasDeConciliacion` y
    `validarTipoDocumentoFlujoConfirmadoPatagonia`.
-   `PAT_CODIGO_DEPENDENCIA` editable con validación alfanumérica 1–15 en el editor
    UPDATE-only; el parser F2 y la conciliación no se modificaron.
-   Etiqueta «Concepto de pago» reemplazada por «Tipo de liquidación (R2)» donde
    corresponde al registro 2.

### 10.2 Invalidación

La UI calcula la vista como derivada de `resultado`. Cambiar Finnegans, el maestro, el
perfil, una asignación bancaria, una corrección de datos o una selección invalida la
conciliación; `resultado` vuelve a `null`, el panel desaparece y el paso 3 exige volver a
conciliar. No se conservan métricas, coberturas ni decisiones de una corrida anterior.

### 10.3 Pruebas

| Tipo | Archivo | Qué cubre |
|---|---|---|
| Unitaria | `tests/unit/run/vistaPreviaPatagonia.test.ts` | Sin conciliación, datos completos, decisión R2 pendiente, faltantes, inválidos, privacidad y ausencia de bytes/descarga |
| Unitaria | `tests/unit/domain/maestroEdicion.test.ts` | Dependencia editable, límites 1–15 y rechazo de guion, espacio, Ñ, acento y 16 caracteres |
| Integración | `tests/integration/vistaPreviaPatagonia.integracion.test.ts` | Parser → selección → `conciliarCorrida` → vista; invalidación de selección y campo faltante |
| E2E | `tests/e2e/f14-vista-previa-patagonia.spec.ts` | Panel en el paso 5, estados, separación de pendientes, sin descarga, edición de dependencia e invalidación |

También se actualizó `tests/e2e/cp-f3-c.spec.ts` para reflejar que la dependencia es
editable. Los E2E usan XLSX y perfiles sintéticos y no generan ni descargan TXT.

### 10.4 Qué puede comprobar RRHH con esta vista

-   Cuántas filas de Patagonia hay y cuántas se convierten en pagos representables.
-   Si el importe asignado coincide con el representado o cuánto queda pendiente.
-   Qué fila y qué campo impiden avanzar, sin ver valores sensibles.
-   Si falta elegir el tipo de liquidación (R2) por descripción exacta.
-   Qué requisitos siguen pendientes de homologación (PAT-4, PAT-5, PAT-6, PAT-7,
    PAT-8, PAT-9, PAT-10, PAT-11, PAT-12, PAT-13, PAT-14, PAT-15, PAT-16, PAT-17).
-   Que fecha de presentación, fecha de acreditación, número de envío, concepto R1 y
    PAT-14 **no** se evaluaron en esta capa.

### 10.5 Qué sigue bloqueando la prueba de ingesta

La vista previa no habilita la generación ni la descarga. Para materializar y enviar un
archivo siguen abiertos, como mínimo: PAT-7 (catálogo del R2), PAT-10 (nombre de archivo),
PAT-12 (concepto del R1), PAT-14 (encoding y separadores), PAT-17 (código de banco y
corresponsal), PAT-8 (tipos de documento), el valor real del número de EMPRESA (PAT-6,
equivalencia ya respondida), la homologación
bancaria y el canal/acuse. La compuerta `produccionPatagoniaHabilitada()` sigue en
`false`.

### 10.6 Diagnóstico de nombres PAT-9/P-14 (24-11-2026)

La vista previa agrupaba cualquier fallo de apellido y nombre en un único
`NOMBRE_PATAGONIA_INVALIDO` («no se pueden representar con la decisión técnica vigente»),
sin distinguir la causa. Eso impedía saber si el problema era corregible en el origen o si
requería una decisión. Se agregó un diagnóstico que reutiliza el **mismo**
`construirNombrePatagonia()` y la **misma** `DECISION_NOMBRE_PATAGONIA_PRODUCTIVA` que la
política productiva; no se relajó ninguna regla ni se agregó truncamiento.

**Causas posibles y clasificación:**

| Código exacto | Causa | Clasificación |
|---|---|---|
| `NOMBRE_VACIO` | apellido y nombre vacíos tras recortar espacios | corrección del dato de origen |
| `NOMBRE_CARACTER_NO_RESPALDADO` | caracteres fuera de `A–Z` y espacio luego de quitar tildes/diéresis y convertir `Ñ→N` | corrección del dato de origen |
| `NOMBRE_LONGITUD_EXCEDIDA` | `APELLIDO NOMBRE` normalizado supera 20 posiciones | decisión de representación pendiente |
| `DECISION_REQUERIDA` / `DECISION_INVALIDA` | la decisión técnica no está disponible | decisión de empresa |

**Qué resuelven las reglas vigentes:** los espacios de más, las tildes, la diéresis, la
`Ñ`, las mayúsculas y los extremos recortados se normalizan solos. Un nombre que entra en
20 posiciones después de esa normalización es representable sin intervención.

**Qué no resuelven:** la decisión PAT-9/P-14 **no permite truncar ni abreviar**. Por lo
tanto, todo nombre que excede 20 posiciones queda como decisión pendiente
(`NOMBRE_PATAGONIA_SIN_REPRESENTACION`) y no como error de datos. Tampoco se amplía el
alfabeto ni se reemplazan caracteres no admitidos: requieren corrección en Finnegans.

**Métricas:** «Completos» e «Importe representado» ahora cuentan solo los pagos cuyo
nombre es representable; un pago convertido con nombre no representable pasa a
«Pendientes»/«Importe pendiente». La cobertura de conciliación no cambia.

**Privacidad:** el diagnóstico devuelve solo el código y un mensaje accionable; nunca el
apellido, el nombre ni el valor normalizado. Las pruebas verifican que la salida
serializada no contiene los nombres sintéticos.

**Pruebas agregadas:** unitarias de `construirNombrePatagonia()` (menos de 20, exactamente
20, más de 20, acentos/Ñ, apellido compuesto, espacios de más, dos grafías que normalizan
igual) y de la vista previa (aceptación, decisión por longitud, corrección por carácter y
por vacío, ausencia de datos personales, no deduplicación de empleados distintos). E2E con
un nombre sintético largo que confirma «Requiere decisiones», la causa visible y la
ausencia de descarga.

**Propuesta mínima para resolver los nombres pendientes:** incorporar en el maestro un
campo opcional «apellido y nombre para el banco» provisto por RRHH, con la misma
normalización y el mismo límite de 20, validado y auditado, sin modificar el nombre
original de Finnegans. Ese campo solo se usaría cuando el nombre original exceda 20 y
requiere una decisión explícita de la empresa; no se habilita en esta entrega.

### 10.7 Nombre bancario alternativo opcional (F14-C, 24-11-2026)

F14-B dejó los 19 nombres de más de 20 posiciones como decisión de representación
pendiente. F14-C agrega la **herramienta** para cargar una representación alternativa sin
resolver la decisión: no la convierte en homologación ni habilita la generación.

**Campo nuevo.** `PAT_NOMBRE_BANCARIO` es la última columna del maestro y es **opcional**.
No forma parte de `CAMPOS_BANCARIOS` ni de `CONSUMO_POR_DESTINO`: ningún banco lo consume
como dato de cuenta y la conciliación no lo usa para cruzar. Como `COLUMNAS_OPCIONALES`
ya admitía columnas ausentes, `VERSION_CONTRATO_MAESTRO` sigue en `1` y los maestros
anteriores sin la columna se importan igual (se leen como `''`).

**Reglas (idénticas a PAT-9/P-14, sin agregar ninguna).** Se normaliza para validar:
mayúsculas, sin tildes/diéresis, `Ñ→N`, extremos recortados, espacios internos colapsados,
solo `A–Z` y espacio, entre 1 y 20 posiciones. **No se trunca ni se abrevia.** El texto
cargado se conserva tal cual en la revisión y se exporta tal cual; el valor normalizado es
solo el que se usaría en el campo R2 (35–54). Vacío = «no provisto». Un valor que solo
tiene espacios, caracteres no admitidos o más de 20 posiciones es inválido: no se acepta
por estar por debajo de 20.

**Alcance de uso.** La vista previa consulta el campo **solo** cuando el nombre original
de Finnegans falla por `NOMBRE_LONGITUD_EXCEDIDA`. Un nombre original vacío o con
caracteres no admitidos sigue siendo corrección del dato de origen: la alternativa no lo
rescata. La asociación es por `SourceRef` de la fila conciliada y su registro de maestro;
nunca por nombre, CUIL reconstruido ni orden.

**Estados de la vista previa.** Con alternativa válida, la fila pasa a
«Provisionales»/«Importe provisional» y se informa una decisión
`NOMBRE_PATAGONIA_ALTERNATIVO_PENDIENTE` (PAT-9/P-14 sigue pendiente). El estado global
sigue siendo `REQUIERE_DECISIONES`, nunca `DATOS_COMPLETOS` ni `APTO_TECNICAMENTE`. Con
alternativa inválida se informa `NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO` en datos inválidos
y se conserva la decisión por longitud. «Completos»/«Importe representado» cuentan solo
las filas representables con el nombre original; «Pendientes»/«Importe pendiente» ya no
incluyen las provisionales.

**Editor.** El detalle del empleado muestra el nombre original de Finnegans, su longitud
normalizada, el límite de 20 posiciones, el alternativo, su estado (`VACIO`/`VALIDO`/
`INVALIDO` con motivo), el valor normalizado que se usaría y la advertencia de que
PAT-9/P-14 sigue pendiente de homologación. Guardar crea una revisión nueva; vaciar el
campo es una edición válida; un rechazo no modifica la revisión ni la conciliación.

**Lo que NO hace.** No modifica `APELLIDO_NOMBRE_REF`, el nombre original de Finnegans,
CUIL, legajo, CBU, cuentas ni importes; no toca la spec, el serializador, la política
productiva, la conciliación ni Banco Nación; no habilita la descarga. La compuerta
`produccionPatagoniaHabilitada()` sigue en `false`.

**Pruebas.** Unitarias del normalizador y del campo opcional (largo exacto, más de 20,
caracteres, vacío/solo espacios), del parser (maestro viejo sin columna y maestro nuevo con
columna), del round-trip exportar/reimportar, de la edición UPDATE-only en la corrida, del
editor (longitud mostrada, estado, guardar/cancelar) y de la vista previa (con y sin
alternativa, alternativa inválida, empleados distintos con nombres similares, alternativa
cargada para un nombre que ya entra en 20, no rescate de caracteres no admitidos,
compuertas en `false`, ausencia de datos personales en la salida). E2E: cargar el
alternativo desde el detalle y ver «Provisionales» y PAT-9 pendiente, sin descarga.

### 10.8 Simulación automática de «Apellido y Nombre» vacío (F14-C.1, 24-11-2026)

**Pregunta.** ¿Se puede dejar vacío el campo R2 35–54 (20 posiciones) para los nombres
que superan 20, en lugar de editarlos a mano?

**Evidencia revisada (todo dentro de `references/`):**
- `Patagonia_Diseno_Registros_Plan_Sueldos.pdf` (PAT-DR): R2 campo 7, posiciones 35–54,
  20 posiciones, tipo `A`.
- `Patagonia_Instructivo_Excel_Acreditaciones.pdf` (PAT-XL): «Apellido y Nombre»
  opcional, máximo 20. Es el **aplicativo**, no el TXT: evidencia complementaria
  (D-025).
- `Respuestas_Banco_Patagonia.txt` (PAT-RESP 2): «`a` minúscula datos alfanumérico
  opcional (en caso de no ingresar este dato, se debe completar el campo con espacios
  en blanco)»; y la semántica de colores: verde = «el archivo debe contener el dato si o
  si», amarillo = espacios, blanco = se puede no detallar.
- `Modelo_ACRE2614 (1).txt` (PAT-MODEL): R2 35–54 = `aaaaaaaaaaaaaaaaaaaa`; el resto de
  los campos fijos del modelo no cambia.
- `docs/04` §3.1, §3.4, §3.5.2 y §6.2; PAT-9/P-14 y D-021.

**Conclusión documental.**
- La **representación** con 20 espacios está respaldada por escrito: si un campo
  alfanumérico opcional no se informa, se completa con espacios, y el modelo marca este
  campo como `a`. No existe ninguna regla que autorice truncar o abreviar.
- La **posibilidad de omitir** el campo en B.2 **no** está confirmada: el diseño lo
  marca en verde (obligatorio) y la regla «todos los campos son obligatorios excepto
  NO OBLIGATORIO» está en A.1 y B no la repite. PAT-9 sigue `I`.
- Por lo tanto no se implementa como regla productiva ni se reemplaza la decisión
  pendiente por un estado aprobado.

**Solución implementada (simulación, no contrato).** La vista previa Patagonia calcula
`simulacionNombreVacio`: refs, cantidad, importe y el contenido exacto del campo
(20 espacios) de las filas con nombre de más de 20 posiciones **sin** un nombre
alternativo válido de F14-C. El panel muestra un bloque ámbar «Simulación: «Apellido y
Nombre» vacío (hipótesis)» con la insignia «No es una regla productiva», la evidencia y
la aclaración de que esas filas **siguen contando como pendientes**. Un nombre
alternativo válido tiene prioridad y saca la fila de la simulación; una alternativa
inválida no se simula: primero hay que corregirla o vaciarla. El nombre original de
Finnegans no se modifica, no se trunca y no se abrevia. La simulación no cambia el
estado (`REQUIERE_DECISIONES`), no mueve importes entre métricas, no toca la
conciliación, el serializador ni la política productiva y no habilita la generación ni
la descarga.

**Recomendación técnica.** Antes de convertirla en regla productiva: (1) consultar al
banco si «Apellido y Nombre» puede no informarse en B.2 y si acepta 20 espacios en
todas las filas; (2) si lo confirma, aprobar la regla como decisión interna
documentada, aplicarla en `nombre.ts`/`politica.ts`/`mapeo.ts` con el mismo
`resultado` tipado y pruebas de golden; (3) validar con un archivo de prueba y registrar
la evidencia. Hasta entonces la simulación es la automatización segura disponible.

**Pruebas.** Unitarias de la vista previa: sin conciliación, 9 y 20 posiciones exactas,
más de 20 (1 fila, 20 espacios, importe, estado sin cambios, sin datos personales),
múltiples largos con refs distintas, alternativa válida (no se simula), alternativa
inválida (no se simula), caracteres no admitidos y nombre vacío (no se simulan), mezcla
de completos y simulados, inmutabilidad de la conciliación y del nombre original,
compuertas productivas en `false`. E2E: el nombre largo muestra la simulación con 20
espacios y sin descarga, y al cargar un nombre alternativo la simulación queda vacía.

---

### 10.9 Propuesta automática de abreviación de «Apellido y Nombre» (F14-C.2, 26-11-2026)

**Objetivo.** Evitar que el operador edite a mano, todos los meses, los nombres que
superan las 20 posiciones del R2 35–54, sin truncar ni inventar reglas bancarias.

**Algoritmo (`proponerNombrePatagonia`, `src/run/propuestaNombrePatagonia.ts`).**
Función pura, sin I/O, sin IA y sin estado. Toma `apellido` y `nombre` estructurados
de Finnegans; normaliza con PAT-9/P-14 (mayúsculas, sin tildes/diéresis, `Ñ→N`,
extremos recortados, espacios colapsados); si el normalizado entra en 20, devuelve
`COMPLETO`. Si no entra, separa por espacios y prueba, en orden fijo:

1. apellido completo + la mayor cantidad de nombres iniciales que entren;
2. la mayor cantidad de apellidos iniciales + todos los nombres;
3. apellidos y nombres iniciales.

Se descartan conectores finales (`DE`, `DEL`, `LA`, `LOS`, `Y`, …) para no dejar
abreviaciones colgando. La primera combinación que entra en 20 y solo usa `A–Z` y
espacio es la propuesta. Nunca corta una palabra, nunca agrega puntos o guiones, no
usa iniciales, no exige unicidad y siempre conserva al menos un componente del
apellido y uno del nombre. Si no hay combinación segura, devuelve `SIN_PROPUESTA` y
la fila sigue pendiente de revisión manual.

**Ejemplos (datos sintéticos):**

| Original (normalizado) | Longitud | Propuesta | Motivo |
|---|---|---|---|
| `FERNANDEZ GOMEZ MARIA DE LOS ANGELES` | 36 | `FERNANDEZ MARIA` | primer apellido y primer nombre |
| `SOSA VILLALBA ANA MARIA DE LOS ANGELES` | 37 | `SOSA VILLALBA ANA` | apellido completo y primeros nombres |
| `RODRIGUEZ PAREDES JUAN BAUTISTA` | 30 | `RODRIGUEZ JUAN` | primer apellido y primer nombre |
| `FERNANDEZ GOMEZ PEREZ ANA` | 25 | `FERNANDEZ GOMEZ ANA` | parte del apellido y todos los nombres |
| `CONSTANTINOPLA MAXIMILIANO` | 26 | — (`SIN_PROPUESTA`) | no hay combinación segura |

**Integración en la vista previa.** `vistaPreviaPatagonia` calcula la propuesta al
clasificar una longitud excedida **sin** `PAT_NOMBRE_BANCARIO` válido. La fila se
clasifica como provisional (`propuestas`, `importePropuesta`), con decisión
`NOMBRE_PATAGONIA_PROPUESTA_PENDIENTE` e incidencia
`NOMBRE_PATAGONIA_PROPUESTA_PROVISIONAL`; el panel muestra original, normalizado,
propuesta y motivo. Un `PAT_NOMBRE_BANCARIO` válido tiene prioridad y nunca se
sobrescribe. Un alternativo inválido sigue siendo una corrección y no se reemplaza
por una propuesta. Las filas con propuesta no entran en la simulación de campo vacío
F14-C.1, que queda reservada a las filas sin propuesta segura. Nada de esto se escribe
en el maestro, se serializa ni habilita la generación o la descarga.

**Pruebas.** 15 unitarias de la función pura (<20, exactamente 20, >20, apellido
compuesto, varios nombres, nombres muy largos, acentos/diéresis/Ñ, palabras
completas, conectores, sin combinación segura, caracteres no admitidos, vacío,
determinismo y límites). Unitarias de la vista: propuesta provisional, sin propuesta
segura, prioridad del alternativo manual, alternativo inválido, empleados distintos
con la misma propuesta, conservación de CUIL/legajo/cuenta/importe, Banco Nación
intacto y compuertas en `false`. E2E: propuesta visible con original y valor, sin
descarga; nombre sin propuesta segura con simulación de vacío; el alternativo manual
reemplaza la propuesta.

**Casos que requieren intervención manual.** Nombres con un único apellido y un único
nombre demasiado largos, caracteres no admitidos (apóstrofes, guiones, dígitos),
nombres vacíos y cualquier abreviación que el operador o el banco no consideren
aceptable. PAT-9/P-14 sigue `I`: la aceptación bancaria de abreviaciones no está
homologada.

### 10.10 Captura de parámetros de envío en el paso 5 (F14-D.1, 27-11-2026)

**Implementado (commit `40a0d83`).** `src/run/parametrosEnvioPatagonia.ts` y
`PanelParametrosEnvioPatagonia` capturan, por corrida y solo en memoria, fecha de
presentación (R0), fecha de acreditación (R1), número de envío (R0 y R1) y concepto del
R1. La evaluación reutiliza `validarFechaPatagonia`, `validarNumeroEnvioPatagonia`
(rango técnico `01`–`97`) y `validarConceptoPatagonia` (ASCII imprimible, hasta 10
posiciones); el control de calendario (`esFechaCalendarioValidaPatagonia`) es interno de
la interfaz y no una regla bancaria. Reiniciar la corrida descarta lo capturado. La
captura no participa del mapeo, la serialización ni la generación.

**Decisión de diseño (30-11-2026, usuario).** La fecha de presentación se **propone**
con el día de hoy en Argentina y el operador la puede editar libremente. **No** hay
botón ni estado de confirmación individual: el valor que figura en el campo se evalúa
como cualquier otro (forma AAAAMMDD y existencia en el calendario). Los demás campos no
tienen valor por defecto. La revisión general de los parámetros antes de generar un TXT
queda para una etapa posterior.

### 10.11 Evaluación de los parámetros en la vista previa (F14-D.2, 30-11-2026)

**Implementado.** `App` entrega la captura del paso 5 a `vistaPreviaPatagonia`
(`parametrosEnvio`). La vista previa la evalúa con la misma función de F14-D.1
(`evaluarParametrosEnvioPatagonia`, sin reglas nuevas) y publica
`evaluacionParametrosEnvio`:

| Estado | Significado |
|---|---|
| `FALTANTE` | Parámetro obligatorio sin informar. |
| `INVALIDO` | Formato, rango, caracteres, longitud o fecha inexistente. |
| `VALIDO_TECNICO` | Cumple las reglas implementadas hoy; **no** es aceptación del banco. |

- Los pendientes de homologación de cada parámetro se toman de los `issues` que la spec
  ya declara para sus campos (`r0/r1_numeroEnvio` → PAT-5, `r1_concepto` → PAT-12) y se
  muestran **aparte**, como pendientes bancarios y no como errores del operador.
- **PAT-14** (encoding, separador de línea y salto final) sigue **siempre** visible como
  no evaluado: `problemas.parametrosEnvioNoEvaluados` lista los cinco ítems si no hay
  captura y solo `PAT_14` si la hay. También figura en los pendientes de homologación de
  los parámetros.
- El número de envío advierte que debe coincidir con el registrado en la plataforma del
  banco (no se comprueba); el concepto aclara que es el del R1 y no el tipo de
  liquidación del R2 elegido en el paso 2; la fecha de acreditación aclara que no se
  validan días hábiles ni anticipación.
- Los parámetros **no** cambian el estado de la vista (máximo `DATOS_COMPLETOS`), ni la
  conciliación, métricas, propuestas de nombre F14-C.2, readiness o aptitud. No bloquean
  la navegación. `permiteDescarga` sigue en `false`; `produccionPatagoniaHabilitada()` y
  `produccionBnaHabilitada()` siguen devolviendo `false`.
- Motivos nuevos: `PARAMETROS_DE_ENVIO_EVALUADOS` y, si alguno falta o es inválido,
  `PARAMETROS_DE_ENVIO_INCOMPLETOS`. Sin captura se mantiene
  `PARAMETROS_DE_ENVIO_NO_EVALUADOS`.

**Pruebas.** Unitarias de la vista: ausentes (`undefined`/`null` y vacíos), parciales,
válidos, fechas inexistentes y bisiestos, fecha propuesta, edición de fechas, número de
envío `00`/`01`/`97`/`98`/`99` y formas inválidas, concepto vacío/válido/con signos
ASCII/no ASCII/largo, PAT-5/PAT-12 por parámetro, PAT-14 siempre visible, cambios
durante la sesión con conciliación intacta, propuestas F14-C.2 sin cambios, sin
conciliación vigente y compuertas en `false`. Integración con `conciliarCorrida`. UI
(`App`): la vista sigue los cambios del paso 5 sin perder la conciliación. E2E: la vista
previa clasifica, sigue los cambios, muestra homologación aparte y no descarga.

**Pendientes de homologación (sin cambios).** PAT-5 (rango y restricciones del número
de envío; se usa el rango técnico `01`–`97`), PAT-12 (caracteres admitidos en el
concepto), PAT-14 (encoding, separador y salto final) y PAT-17 (código del R2 y
corresponsal) siguen `INTERPRETACION_PENDIENTE`. F14-D.2 no resuelve ninguno.

### 10.12 Validación del concepto R1 (F14-D.3, 30-11-2026)

**Evidencia.** La respuesta escrita 8 del banco, específica del concepto, admite «solo
letras y números del teclado qwerty en inglés… sin Ñ, sin acentos, ni comas, puntos,
guiones, cedillas, diéresis, apóstrofes». El DRPS (R1 campo 4, `A`, 7–16, 10) da el
ejemplo `HAB.05/00`, que contradice esa respuesta. El modelo TXT trae `AAAAAAAAAA`. No
hay catálogo documentado.

**Política aplicada (PC-12 parcial, D-100).** `validarConceptoPatagonia` exige
`^[A-Z0-9]+( [A-Z0-9]+)*$`, 1–10, sin normalizar. Detalle y clasificación de cada
aspecto (excluido por el banco / decisión interna / provisional / contradicción /
pendiente) en docs/04 §3.5.3.3. Mensajes al operador (paso 5 y vista previa):

| Código | Mensaje |
|---|---|
| `TEXTO_VACIO` | No puede quedar vacío ni contener solo espacios. |
| `CONCEPTO_CARACTER_NO_ADMITIDO` | Solo se admiten letras mayúsculas A–Z, números 0–9 y espacios: sin Ñ, tildes, diéresis, minúsculas ni signos como . / , - o apóstrofes. |
| `CONCEPTO_ESPACIOS_INVALIDOS` | Los espacios solo pueden ir entre palabras, de a uno: sin espacios al inicio, al final ni consecutivos. |
| `LONGITUD_EXCEDIDA` | Supera las 10 posiciones del concepto (R1). |

Un campo vacío sigue siendo `FALTANTE` en la captura (F14-D.1). El mapeo rechaza un
concepto inválido en `r1_concepto` y no se generan bytes. El tipo de liquidación del R2
no cambia. Las pruebas de F14-D.2 que aceptaban signos ASCII (`SUELDO/11.`) se
actualizaron a la nueva política.

**Golden.** `HAB.05/00` → `HAB0500` en los fixtures activos; se regeneraron los dos
golden técnicos y el paquete sintético de Patagonia con el mecanismo existente. Solo
cambiaron las posiciones 7–16 de cada R1; SHA históricos y vigentes en docs/04
§3.5.3.3.

**Pendiente de homologación.** Minúsculas, espacios internos, si `HAB.05/00` es un
ejemplo obsoleto y si el concepto es texto libre o catálogo. PAT-5, PAT-12, PAT-14 y
PAT-17 siguen `INTERPRETACION_PENDIENTE`.

### 10.13 Simulación del formato físico del TXT (F14-D.4, 30-11-2026)

**Evidencia de PAT-14.**

| Aspecto | Evidencia | Clasificación |
|---|---|---|
| 200 caracteres por registro | DRPS «Descripción del archivo – longitud 200 caracteres»; PAT-DR p.8 | **Confirmado** por el diseño |
| ASCII sin BOM | Modelo TXT: 0 bytes > 0x7E, sin BOM; respuestas escritas 6 y 8 (solo letras y números qwerty) | **Inferido**; el banco no nombra un encoding |
| CRLF entre registros | Modelo TXT: 3 CRLF, sin LF ni CR sueltos; la respuesta escrita 7 no contesta | **Observado en el modelo**, pendiente de homologación |
| CRLF después del último registro | Modelo TXT: termina en CRLF, sin línea vacía extra | **Observado en el modelo**, pendiente de homologación |

Modelo TXT del banco (`Modelo_ACRE2614 (1).txt`, SHA-256 `d17ce90e…`, no versionado):
606 bytes = 3 × 200 + 3 × 2; registros R0, R1 y R2, todos de 200.

**Hipótesis técnica propuesta (aprobada por el usuario, D-101).** ASCII sin BOM,
registros de 200, CRLF entre registros y CRLF final. Coincide con el modelo; **no** es
obligatoria ni está confirmada por el banco.

**Implementación.** `src/run/formatoFisicoPatagonia.ts` (función pura
`simularFormatoFisicoPatagonia`) calcula R0 = 1, R1 = lotes, R2 = pagos, total y el
tamaño hipotético (con la hipótesis propuesta, `registros × 200 + registros × 2`). La
longitud se lee de la spec. El loteo **no** se recalcula: recibe el resultado de
`politica.loteo(pagos)` que la vista previa ya usa. Si no hay conciliación, no hay pagos
Patagonia, hay filas asignadas todavía no convertibles o el loteo no se resuelve, el
resultado es «No calculable» (no se estiman archivos parciales). La vista previa expone
`formatoFisico` y su panel muestra dos bloques: «Estructura técnica del TXT ·
simulación» y «Homologación bancaria · PAT-14 pendiente». No se mapea, no se serializa,
no se generan bytes ni descargas; la interfaz solo importa tipos. La configuración interna
de la vista previa pasó de LF sin final a CRLF con final (solo arma la spec);
`crearSpecPatagoniaB2` sigue sin defaults y el serializador y el motor no cambiaron.

**Diferencia con el paquete sintético.** El paquete sintético de Patagonia
(`ACREXXXX.TXT`, 803 bytes, SHA-256 `88cad034…`) y los golden técnicos usan **LF sin
salto final**. No representan la hipótesis CRLF con final: no deben enviarse al banco ni
presentarse como tal. El paquete deberá revisarse, con comparación de bytes y SHA, antes
de cualquier prueba de ingesta bancaria (etapa posterior).

**Pruebas.** Unitarias de la función (las cuatro combinaciones, 606 bytes para tres
registros, 1.500 pagos → 999 + 501 → 1.503 registros, sin pagos, filas pendientes,
loteo no resuelto, determinismo). Correspondencia con el motor en las cuatro
combinaciones: tamaño igual a los bytes producidos, 200 por registro, sin BOM, ASCII
imprimible, separadores sin mezcla, salto final según la hipótesis e inspector que
acepta la misma configuración y rechaza BOM, separador mezclado, salto final distinto y
línea vacía. Golden sin cambios (SHA verificados; 1004 = 5 × 200 + 4 con LF sin final).
Vista previa, `App` y E2E: hipótesis visible, conteos y tamaño correctos, PAT-14
pendiente, sin botones ni descargas; conciliación, nombres e importes intactos.

**Consulta pendiente al banco (homologación).** Confirmar: encoding (ASCII u otro, p. ej.
Windows-1252), separador de registros (CRLF o LF) y si el salto después del último
registro es obligatorio, opcional o no admitido. PAT-14 sigue `INTERPRETACION_PENDIENTE`
(`C` contingente, D-090).

### 10.14 Paquete sintético Patagonia alineado a la hipótesis PAT-14 (F14-D.6, 30-11-2026)

**Decisión (D-103, usuario).** Reemplazar la variante sintética Patagonia `VALIDA` y
cambiar **solo** su configuración de separadores a la hipótesis de D-101; mantener
intactos los golden técnicos, Banco Nación, el motor, la spec, el serializador y las
compuertas. Sin variantes nuevas.

**Implementación.** `src/run/formatoFisicoPatagonia.ts` exporta la fuente única
`SEPARADORES_PAT14_PROPUESTOS_PATAGONIA` (`lineSeparator: '\r\n'`,
`trailingSeparator: true`, inmutable); de ella se derivan
`HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA` (simulación), la configuración técnica de
la vista previa y los parámetros del paquete en `composicionHomologacionSintetica.ts`. La
divergencia señalada en §10.13 (vista previa CRLF, paquete LF) desaparece. El paquete se
genera con el mecanismo existente; `crearSpecPatagoniaB2` sigue sin defaults.

**Bytes.**

| | Antes (F14-D.3) | Después (F14-D.6) |
|---|---|---|
| Separadores | LF, sin final | CRLF, con CRLF final |
| Registros | 4 × 200 (R0, R1, R2, R2) | 4 × 200 (idénticos) |
| Tamaño | 803 = 4 × 200 + 3 | 808 = 4 × 200 + 4 × 2 |
| SHA-256 | `88cad034affe61ddae3f1abcccc6df6b08eceb5422d373c4cc4a5090b80034be` | `a146d8adae02e82ec6f2f13038fa85c61428d25b7bf751e372fbc0b66fbb04f9` |

Sin BOM, ASCII imprimible, 4 CRLF sin LF ni CR sueltos. Convertir CRLF a LF y quitar el
separador final reproduce byte a byte el paquete anterior y su SHA: no cambió ningún
importe, cuenta, identificador ni registro sintético. El paquete BNA conserva 808 bytes y
`87d55ec2…`; los golden técnicos conservan LF sin final, 1004 bytes y sus SHA (docs/04
§3.5.3.3).

**Pruebas.** Nuevo `tests/integration/paqueteSinteticoPatagoniaPat14.integracion.test.ts`
(fuente única e inmutable, vista previa = simulación = paquete, tamaño simulado igual a
los bytes, 4 × 200, sin BOM, ASCII, CRLF sin mezcla y final, SHA vigente, reconstrucción
del paquete anterior, descarga sintética con los mismos bytes y `productivo`/`homologado`
en `false`, BNA intacto, compuertas en `false`). Actualizados a 808 bytes y al SHA nuevo:
preparación de descarga (integración), D1-A, materialización D1-B, panel de descarga (UI)
y E2E de descarga sintética. Los golden se siguen verificando en
`formatoFisicoPatagonia.integracion.test.ts` y en los tests golden, sin cambios.

**Lo que no cambia.** PAT-14 sigue `INTERPRETACION_PENDIENTE`. El paquete continúa siendo
100 % sintético (empresa `1234`, cuentas, dependencia y fechas ficticias) y con el nombre
de marcador `ACREXXXX.TXT`: **no** debe enviarse al banco hasta que F14-D.7 confirme si
acepta datos ficticios, el canal y el acuse, y el usuario lo autorice. Las compuertas
productivas siguen en `false`.

**Cierre (nota F14-D.7).** F14-D.6 quedó cerrada con el commit `87eb7d4`, después de la
revisión adversarial Codex R3 (`approve`, sin hallazgos materiales) y `npm run verify`
en verde. D-103 se conserva como registro histórico.

### 10.15 Documentación para la primera prueba de ingesta (F14-D.7, 30-11-2026)

**Alcance.** Solo documentación; sin cambios de código, bytes, golden ni compuertas. No
se contactó al banco ni se envió ningún archivo.

**Documento nuevo.** `docs/homologacion/PATAGONIA_REQUISITOS_PARA_HOMOLOGACION.md`:
objetivo de la prueba, datos verificados del paquete sintético (`ACREXXXX.TXT`, 4 × 200,
808 bytes, ASCII sin BOM, CRLF + CRLF final, SHA `a146d8ad…`), lo ya respondido por el
banco, consulta consolidada (nueve preguntas prioritarias y seis secundarias sobre
PAT-5/7/8/9/12/17), borrador de comunicación no enviado, condiciones de presentación,
ficha técnica y checklist de envío humano.

**Correcciones de la auditoría F14-D.5.**

| # | Inconsistencia | Corrección |
|---|---|---|
| 1 | Selección explícita de tipo de liquidación descrita como no implementada | docs/04 §3.5.2 (PAT-7), §3.5.5 y §4; P-09 en docs/07 §2.2. Implementada: BNA B1/B2, Patagonia C2–C5 (catálogo provisional) |
| 2 | PAT-14 «C contingente» en la columna de vigencia | docs/04 §3.5.3 (PC-14) y §6.2: vigente `I`; `C` contingente queda solo como propuesta |
| 3 | F9–F14 ausentes en docs/05 | Registro retroactivo F9–F14; F13 sin evidencia en el repositorio, a confirmar |
| 4 | Encabezado y anexos de este informe desactualizados | Encabezado, Estado vigente y anexos B y C |
| 5 | PAT-6 como pendiente de respuesta bancaria | Estado vigente, resumen (punto 6), §3.2, §4.2, §6.1 y §10.5: equivalencia respondida; falta el valor real |
| 6 | docs/04 §7 punto 3 anterior a C2.0 | Actualizado a la compuerta implementada en C2.0 |

**Observaciones abiertas (no corregidas).** El nombre `ACREXXXX.TXT` es un marcador y no
sigue la regla `ACRE` + convenio; las fechas ficticias del paquete ya son pasadas. Ambas
quedan como preguntas al banco (§2.1 del documento nuevo); cambiarlas altera bytes y SHA y
requiere decisión del usuario.

**Revisión Codex R2 (`/codex:review --scope working-tree`).** Tres observaciones P2,
corregidas en el documento de homologación: (1) PAT-17 distingue respuesta del banco,
código vigente (`PAT_CODIGO_BANCO`), propuesta PC-17 no aplicada y estado `I` (§3.1.1);
(2) el checklist separa la consulta inicial, sin TXT ni autorización previa, de la
autorización para presentar un archivo; (3) la verificación de integridad distingue
paquete vigente, renombrado y regenerado, con manifiesto propio por variante (§6.1).

### 10.16 TXT de prueba Patagonia desde Excel sintéticos autorizados (F14-E, 30-11-2026, D-104)

**Objetivo.** Probar el circuito completo con el mismo núcleo que usaría un archivo real:
Excel Finnegans + Excel maestro ficticios → importación → conciliación → selección de
liquidación → parámetros → validaciones → bytes B.2 → inspección → manifiesto → descarga.

**Diseño (opción A).** Fachada nueva `src/run/txtSinteticoCorridaPatagonia.ts` que reutiliza
sin modificar `conciliar`, `evaluarAptitudTecnicaPatagonia` (readiness, aptitud, cobertura,
nombre y loteo), la resolución C5-A/C5-B de la selección (misma derivación que la fachada
productiva), `serializarPatagonia` e `inspeccionarPatagonia`. `generacionPatagonia.ts`, la
spec, el motor, el serializador, la compuerta y Banco Nación no cambian.

**Controles (sobre datos, no sobre la interfaz).** Lista cerrada
`src/run/escenariosSinteticosAutorizados.ts`: huellas SHA-256 de ambos XLSX (del mismo
escenario), huella lógica del maestro importado, huella del perfil canónico v3, filas,
pagos e importe Patagonia. La fachada rechaza: compuerta abierta (antes, durante y al
devolver), Finnegans o maestro no autorizados, maestro editado, perfil distinto, parámetros
inválidos, cantidades o importes distintos (aunque se copie la huella), aptitud o cobertura
incompletas, selección inconsistente y cualquier diferencia de bytes. La conciliación se
recalcula desde la corrida.

**Escenario `TXT_PATAGONIA_01`.** 10 filas (7 Patagonia en dos descripciones, 3 Nación),
nombres de hasta 20 posiciones (PAT-9 sigue pendiente; sin abreviaciones), importes con
centavos. Con los parámetros de prueba (20261201, 20261204, envío `01`, concepto `HAB1126`):
9 registros (R0, 1 R1, 7 R2), 1818 bytes = 9 × 202, SHA-256
`9e91052905c1b8b419dd7992e03c2d615a36419cd1d17aaa2c62500b0c923884`. Otros parámetros dan
otro SHA, que el manifiesto registra.

**Interfaz.** Panel del paso 5 «TXT de prueba de Banco Patagonia desde esta corrida»:
solo ofrece la acción si la corrida es el escenario autorizado; muestra el manifiesto,
recompone y compara SHA y bytes antes del Blob y descarga
`PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01.TXT` y su manifiesto JSON. Con otra nómina
informa que no corresponde a un escenario autorizado y no muestra botones.

**Pruebas.** Determinismo y registro del escenario; integración Excel → TXT; decodificador
independiente por posiciones de docs/04 §3 (sin importar la spec); correspondencia R2 ↔
filas importadas; rechazos; equivalencia byte a byte con `generarPatagonia` con la
compuerta simulada abierta solo dentro del test; guardrail del serializador ampliado en una
entrada; E2E de descarga en el build de producción.

**Correcciones de la primera revisión Codex R2 sobre F14-E (segunda de la fase; tres hallazgos).** (P2) La huella de archivo es un texto guardado junto a la lectura y no probaba que las filas serializadas fueran las del escenario: ahora se registran y verifican huellas canónicas del contenido completo de la `LecturaFinnegans` y de los `PagoPatagonia` exactos antes de serializar, y se rechazan decisiones del operador (`CONTENIDO_NO_AUTORIZADO`, `DECISIONES_NO_ADMITIDAS`). (P2) Una confirmación pendiente podía completarse tras cambiar la corrida, los parámetros o desmontarse el panel: ahora queda atada a una instantánea inmutable y a un contador de vigencia que cambia en esos tres casos. (P3) El manifiesto desaparecía tras descargar el TXT: ahora sigue disponible y la descarga del TXT no se reactiva.

**Correcciones de la segunda revisión Codex R2 sobre F14-E (tercera de la fase; dos hallazgos, 01-12-2026).** Ambos en `src/ui/PanelTxtSinteticoCorridaPatagonia.tsx`. (P2) Si la corrida o los parámetros cambiaban durante la preparación o la confirmación, la operación caducada salía sin liberar el estado ocupado y «Preparar TXT» quedaba bloqueado: ahora la operación en curso queda atada a sus insumos y a su ticket; un cambio la deja de considerar en curso de inmediato y solo la propia operación puede retirarla, de modo que una operación vieja no desbloquea ni reemplaza a una nueva y nunca descarga bytes tras invalidarse; el desmontaje sigue invalidando lo pendiente. (P3) «Cancelar» seguía disponible tras solicitar la descarga e informaba que no se había creado ningún archivo: antes de confirmar se ofrece «Cancelar» (sin archivos creados); después de la descarga solo «Cerrar manifiesto», que oculta el manifiesto conservado e informa que la descarga ya fue solicitada al navegador. El manifiesto sigue disponible tras el TXT. Regresiones unitarias de UI: liberación inmediata ante cambio de parámetros y de corrida, aislamiento entre operaciones sucesivas, desmontaje durante la preparación, cancelar antes de confirmar y ausencia de cancelación tras la descarga (fallaban 3 de 12 antes de corregir; 12 de 12 después).

**Pruebas finales (01-12-2026).** `npm run verify` en verde tras las últimas correcciones: 145 archivos y 2026 tests Vitest, build y `check:dist`, 41 E2E (incluido el circuito F14-E: 9 registros, 1818 bytes, SHA `9e910529…` con los parámetros de prueba, y manifiesto descargado con el mismo SHA, bytes y nombre del TXT); `check:sensitive` sin hallazgos. Compuertas productivas en `false`; sin cambios en `src/banks/`, golden, variante `VALIDA` ni Banco Nación.

**Situación de revisión.** Revisiones Codex de F14: R2 3 de 3 (F14-D.7 y dos sobre F14-E) y adversarial R3 1 de 1 (F14-D.6). Los cinco hallazgos de las dos revisiones sobre F14-E están corregidos y no hay hallazgos conocidos abiertos. Las correcciones de la tercera revisión no fueron revisadas por Codex: no hubo una cuarta revisión ni aprobación expresa de Codex sobre ellas. `AGENTS.md` no define un procedimiento de excepción para ese caso. **Decisión D-105 (01-12-2026):** el responsable del proyecto autorizó el cierre local de F14-E aceptando expresamente el riesgo residual de una regresión no detectada en el panel de preparación y descarga. La aceptación se limita al código local para pruebas con datos sintéticos; no autoriza nóminas reales, envíos bancarios ni pagos productivos, no es una excepción general y no modifica la política Codex ni sus cupos.

**Lo que no cambia.** `VALIDA` (808 bytes, `a146d8ad…`), golden técnicos, contratos,
Banco Nación y compuertas (`false`). PAT-14 y PAT-9 siguen `INTERPRETACION_PENDIENTE`. El
TXT es de prueba: no se envía al banco y no habilita pagos reales.

---

## Anexo A — Conteo de registros esperados

La estructura de la spec es `0 (1 2+)+`:

- 1 registro R0.
- 1 registro R1 por lote.
- 1 registro R2 por pago.

Fórmulas:

```text
lotes     = ceil(pagos / 999)
registros = 1 + lotes + pagos
```

Límites:

- Hasta 999 pagos por lote.
- Hasta 9999 lotes.
- Hasta 9.989.001 pagos en total.
- Cada registro mide 200 posiciones.

Ejemplo genérico, sin datos reales: 1.500 pagos → 2 lotes → 1.503 registros. No se
calcula el tamaño final en bytes porque PAT-14 sigue abierto: el encoding, el separador y
el salto final no están confirmados. Desde F14-D.4 la vista previa muestra un tamaño
**hipotético** con la hipótesis propuesta (CRLF y CRLF final): 1.503 registros →
1.503 × 202 = 303.606 bytes (§10.13); sigue sin ser un tamaño confirmado.

---

## Anexo B — Mapa de evidencia revisado

| Archivo | Qué prueba |
|---|---|
| `src/run/generacionPatagonia.ts` | Fachada, configuración, readiness, cobertura, política, aptitud y generación |
| `src/banks/patagonia-b2/autorizacion.ts` | Compuerta siempre `false` |
| `src/banks/patagonia-b2/aptitud.ts` | Aptitud solo contractual |
| `src/banks/patagonia-b2/modelo.ts` | `PagoPatagonia` y `ParametrosEnvioPatagonia` |
| `src/banks/patagonia-b2/spec.ts` | Geometría R0/R1/R2, PAT-1/PAT-2/PAT-14 |
| `src/banks/patagonia-b2/politica.ts` | PAT-7 sin resolución; decisiones internas |
| `src/banks/patagonia-b2/seleccionLiquidacion.ts` | Catálogo provisional y selección explícita |
| `src/run/seleccionLiquidacionPatagonia.ts` | Snapshot, huella, revisión y resolución por `SourceRef` |
| `src/run/lineasBancariasEfectivas.ts` | Cobertura de filas reasignadas |
| `src/domain/maestro.ts` | Campos `PAT_*`, validadores y editabilidad |
| `src/reconciliation/reglas/cruce.ts` | D-048, código de banco y campos por destino |
| `src/reconciliation/readiness.ts` | Estados y motivos por banco |
| `src/ui/App.tsx` | Flujo real, resultados, readiness, vista previa y descargas sintéticas |
| `src/ui/PanelTipoLiquidacionPatagonia.tsx` | Selección por descripción y etiqueta «Tipo de liquidación (R2)» |
| `src/run/vistaPreviaPatagonia.ts` | Vista previa F14-A: estados, métricas, incidencias y clasificación de pendientes, sin bytes |
| `src/ui/PanelVistaPreviaPatagonia.tsx` | Panel de solo lectura de la vista previa en el paso 5 |
| `tests/unit/run/vistaPreviaPatagonia.test.ts` | Pruebas unitarias de la vista previa |
| `tests/integration/vistaPreviaPatagonia.integracion.test.ts` | Integración con `conciliarCorrida` y validación vigente |
| `tests/e2e/f14-vista-previa-patagonia.spec.ts` | Recorrido E2E sintético de la vista previa y de la dependencia editable |
| `src/run/preparacionDescargaHomologacionSintetica.ts` | Descarga exclusivamente sintética |
| `src/run/parametrosEnvioPatagonia.ts`, `src/ui/PanelParametrosEnvioPatagonia.tsx` | Captura y validación de parámetros de envío y concepto R1 (F14-D.1–D.3) |
| `src/run/formatoFisicoPatagonia.ts` | Simulación del formato físico y fuente única de separadores PAT-14 (F14-D.4, F14-D.6) |
| `src/run/composicionHomologacionSintetica.ts` | Paquete sintético Patagonia (`ACREXXXX.TXT`, 808 bytes) |
| `tests/integration/paqueteSinteticoPatagoniaPat14.integracion.test.ts` | Bytes, SHA y separadores del paquete PAT-14 |
| `docs/homologacion/PATAGONIA_REQUISITOS_PARA_HOMOLOGACION.md` | Consulta, ficha técnica y checklist de la prueba de ingesta (F14-D.7) |
| `docs/informes/F11_VERIFICACION_GENERADOR_PATAGONIA.md` | Evidencia de PAT-1/3/7/9/10/12/14/17 |
| `docs/03_DATOS_Y_MAESTRO.md` | Contrato del maestro y campos `PAT_*` |
| `docs/04_CONTRATOS_BANCARIOS.md` | Matriz PAT y estados contractuales |
| `docs/07_DECISIONES_Y_PENDIENTES.md` | D-065, D-066, D-086, D-090, D-092, D-093, D-095, D-096, D-100, D-101, D-103 |
| `docs/06_PRUEBAS_Y_SEGURIDAD.md` | Política de datos reales y guardrails |

---

## Anexo C — Qué se modificó

- **Código:** se agregó `src/run/vistaPreviaPatagonia.ts` y
  `src/ui/PanelVistaPreviaPatagonia.tsx`; se integró el panel en `src/ui/App.tsx`.
- **Diagnóstico F14-B (24-11-2026):** `src/run/vistaPreviaPatagonia.ts` clasifica la causa
  exacta del fallo de nombre con `construirNombrePatagonia()`; el panel muestra el código y
  distingue corrección de decisión. Métricas de nombre representable. Sin cambios en
  `nombre.ts`, `validacion.ts`, `politica.ts`, la spec, el serializador, la conciliación ni
  Banco Nación.
- **Nombre bancario alternativo F14-C (24-11-2026):** se agrega el campo opcional
  `PAT_NOMBRE_BANCARIO` (`src/domain/maestro.ts`, `src/import/master/**`,
  `src/run/revision.ts`, `src/run/edicionMaestro.ts`, `src/run/nombreBancarioPatagonia.ts`,
  `src/shared/normalizacionNombre.ts`), su bloque en `src/ui/EditorMaestro.tsx` y las
  métricas/decisiones provisionales en `src/run/vistaPreviaPatagonia.ts` y
  `src/ui/PanelVistaPreviaPatagonia.tsx`. `VERSION_CONTRATO_MAESTRO` sigue en `1`: es una
  columna opcional. No se toca la spec, el serializador, la política productiva, la
  conciliación ni Banco Nación.
- **Simulación F14-C.1 (24-11-2026):** `src/run/vistaPreviaPatagonia.ts` agrega
  `simulacionNombreVacio` (refs, filas, importe y 20 espacios) y
  `src/ui/PanelVistaPreviaPatagonia.tsx` el bloque de simulación con su evidencia. No se
  toca la spec, el serializador, la política productiva, `src/banks/**` ni Banco Nación.
- **Propuesta F14-C.2 (26-11-2026):** `src/run/propuestaNombrePatagonia.ts` contiene la
  función pura de abreviación; `vistaPreviaPatagonia.ts` agrega `propuestasNombre` y las
  métricas `propuestas`/`importePropuesta`; el panel muestra el bloque de propuestas. No
  se toca la spec, el serializador, la política productiva, `src/banks/**` ni Banco
  Nación.
- **Parámetros de envío F14-D.1/D.2 (27/30-11-2026, `40a0d83`, `d81d1d3`):**
  `src/run/parametrosEnvioPatagonia.ts` y `src/ui/PanelParametrosEnvioPatagonia.tsx`;
  evaluación en `vistaPreviaPatagonia.ts` y su panel.
- **Concepto R1 F14-D.3 (30-11-2026, `609b553`, D-100):** `validacion.ts`, `mapeo.ts`;
  concepto sintético `HAB0500`; regeneración de los dos golden técnicos y del paquete
  sintético (SHA en docs/04 §3.5.3.3).
- **Formato físico F14-D.4 (30-11-2026, `a4355e2`, D-101):**
  `src/run/formatoFisicoPatagonia.ts`, simulación sin bytes en la vista previa.
- **Paquete PAT-14 F14-D.6 (30-11-2026, `87eb7d4`, D-103):** fuente única de separadores;
  paquete sintético Patagonia 803 → 808 bytes; golden técnicos sin cambios.
- **Documentación F14-D.7 (30-11-2026, sin commit):** documento de homologación Patagonia
  y correcciones de §10.15.
- **Editor del maestro:** `PAT_CODIGO_DEPENDENCIA` pasó a `CAMPOS_EDITABLES_MAESTRO`
  con validación alfanumérica 1–15 en `src/domain/maestro.ts`.
- **Etiquetas:** «Concepto de pago» se reemplazó por «Tipo de liquidación (R2)» en
  Patagonia.
- **Contratos, specs y goldens:** sin cambios hasta F14-C.2. F14-D.3 regeneró los golden
  técnicos por el concepto R1 (D-100) y F14-D.6 el paquete sintético (D-103).
  `produccionPatagoniaHabilitada()`, el serializador y la conciliación no se tocaron.
- **Banco Nación:** sin cambios.
- **Datos reales:** ninguno. Todas las pruebas usan fixtures sintéticos.
- **TXT:** ninguno con datos reales; solo el paquete sintético.
- **Git:** commits locales por subpaso en la rama (último `87eb7d4`); F14-D.7 sin commit.
  No se hizo push, PR ni merge. `main` no se modificó.
- **Documentación:** este informe, `docs/03` §B.1 y §B.4, `docs/04` §3.4.1 y §6.2, y
  `docs/07` (D-066, D-096, D-097, D-098 y D-099).

La compuerta `produccionPatagoniaHabilitada()` sigue devolviendo `false` y la aplicación
sigue **NO apta para pagos reales**.

