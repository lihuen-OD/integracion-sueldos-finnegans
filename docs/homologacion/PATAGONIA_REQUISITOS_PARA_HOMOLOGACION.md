# Patagonia · Requisitos para la primera prueba controlada de ingesta B.2

**Rama:** `f14-pruebas-controladas-patagonia` · **Base:** `87eb7d4` (cierre de
F14-D.6) · **Subpaso:** F14-D.7 · **Fecha:** 30-11-2026.

**Estado:** documento de trabajo para que el operador gestione con Banco
Patagonia una **primera prueba técnica de ingesta**. **No homologa**, **no
autoriza producción**, **no contiene datos reales**, **no fue enviado** al banco
y **no modifica** contratos, layouts, políticas, compuertas ni bloqueos.

> **Validación técnica no es homologación.** Que el banco lea el archivo sin
> errores no habilita pagos reales. La compuerta `produccionPatagoniaHabilitada()`
> sigue devolviendo `false` por construcción y la generación productiva queda
> PENDIENTE DE HOMOLOGACION (docs/04 §3.5.6 y §8; D-090).

**Fuentes internas (sin leer `references/`):** `docs/04_CONTRATOS_BANCARIOS.md`
§3.1, §3.5.2–§3.5.5, §6.2 y §8; `docs/07_DECISIONES_Y_PENDIENTES.md` §1
(D-090, D-092, D-095, D-100, D-101, D-103), §2.2 (P-04, P-09, P-21, P-30) y §4
(registro de respuestas); `docs/informes/F14_PRUEBAS_CONTROLADAS_PATAGONIA.md`
§6, §10.13 y §10.14; código `src/run/composicionHomologacionSintetica.ts`,
`src/run/formatoFisicoPatagonia.ts` y la prueba
`tests/integration/paqueteSinteticoPatagoniaPat14.integracion.test.ts`.

**Abreviaturas de evidencia** (docs/04 §3.5.1): `RC` respuesta escrita del
banco; `DR` diseño original (PAT-DR); `DC` diseño corregido; `TM` observado
solo en el TXT modelo del banco.

---

## 1. Objetivo de la prueba

Validar que Banco Patagonia, Plan Sueldos B.2 (registros `0/1/2`, 200
posiciones), **puede leer e interpretar** un TXT de acreditación de haberes
generado por la herramienta, y obtener del banco la información necesaria para
cerrar las interpretaciones que afectan bytes (en particular PAT-14).

Lo que la prueba **no** es:

-   No es un pago: ningún archivo de esta etapa debe producir acreditaciones.
-   No es homologación para pagos reales ni autorización para producción.
-   No valida datos de empleados reales: el paquete es 100 % sintético.

Resultado esperado: el banco autoriza una prueba con datos ficticios, la
recibe por el canal que indique y devuelve un acuse o un detalle de rechazos
por registro y posición. Si el banco exige datos reales, la prueba se detiene
y vuelve a decisión del usuario (§4, D-092).

---

## 2. Datos del archivo sintético

Valores verificados en el repositorio (código y prueba de integración PAT-14;
re-ejecutada en F14-D.7 con resultado verde, 8/8):

| Dato | Valor | Fuente |
|---|---|---|
| Nombre del archivo | `ACREXXXX.TXT` (marcador; ver §2.1) | `NOMBRE_ARCHIVO_PATAGONIA_SINTETICO` |
| Registros | 4: un R0, un R1 y dos R2 | docs/04 §3.5.3.4 |
| Longitud de registro | 200 posiciones | docs/04 §3.1 (DR p.8) |
| Codificación | ASCII imprimible, sin BOM | Prueba PAT-14 |
| Separador | CRLF entre registros y CRLF final; sin LF ni CR sueltos | `SEPARADORES_PAT14_PROPUESTOS_PATAGONIA` (D-101, D-103) |
| Tamaño | 808 bytes = 4 × 200 + 4 × 2 | Prueba PAT-14 |
| SHA-256 vigente | `a146d8adae02e82ec6f2f13038fa85c61428d25b7bf751e372fbc0b66fbb04f9` | D-103; docs/04 §3.5.3.4 |
| SHA-256 histórico (LF sin final, F14-D.3) | `88cad034affe61ddae3f1abcccc6df6b08eceb5422d373c4cc4a5090b80034be` | Solo referencia; no presentar |

Contenido ficticio (sin CUIL, cuentas ni identificadores personales en este
documento): empresa/convenio `1234`, dependencia ficticia, número de envío `01`,
concepto R1 `HAB0500`, código de banco `034` en R2 (dato del maestro sintético,
no aplicación de PC-17; §3.1.1), tipo de documento `001`,
tipos de liquidación `001` y `002` (catálogo provisional, D-095), fecha de
presentación 27-10-2026 y fecha de acreditación 30-10-2026. Cuentas, CUIL,
nombres e importes son generados de forma determinista por el compositor
sintético y no corresponden a personas reales.

**PAT-14 sigue `INTERPRETACION_PENDIENTE`.** CRLF y CRLF final se observaron
solo en el TXT modelo del banco (`TM`); la respuesta escrita 7 no los menciona.
El paquete representa una hipótesis técnica (D-101/D-103), no una regla
confirmada.

### 2.1 Observaciones del paquete que el banco puede objetar

1.  **Nombre.** La respuesta escrita del banco fija `ACREXXXX` con `XXXX` = número
    de convenio (PAT-10, `RC`). `ACREXXXX.TXT` es un **marcador deliberado** del
    paquete sintético; con la regla del banco el nombre sería `ACRE` + convenio.
    No se renombra el paquete sin indicación del banco (§3, pregunta 4).
2.  **Fechas.** Las fechas ficticias (27-10-2026 y 30-10-2026) ya son pasadas. Si
    el banco rechaza fechas pasadas o exige anticipación, el paquete debe
    regenerarse: eso cambia bytes y SHA y requiere una decisión documentada del
    usuario antes de tocar el compositor.
3.  **Identificadores.** Convenio `1234`, dependencia y cuentas no existen en el
    banco. El campo de dependencia debe coincidir con el alta (PAT-2, `RC`), por
    lo que un validador que cruce contra altas rechazaría el archivo (§3,
    preguntas 1–3).

---

## 3. Consulta consolidada al banco

### 3.1 Lo que el banco ya respondió (no se vuelve a preguntar)

| Tema | Respuesta escrita (resumen) | ID |
|---|---|---|
| Equivalencia número de EMPRESA = convenio | Son el mismo dato; obligatorio. Falta solo el valor real de la empresa | PAT-6 |
| Formato y nombre | `.txt`, nombre `ACREXXXX`, `XXXX` = convenio; envío web sin encriptar | PAT-10 |
| Número de envío | 01–97; `99` excluido; no repetir el mismo número para dos archivos el mismo día; debe coincidir con el informado en la web | PAT-5 |
| Alfabeto de nombre y concepto | Letras y números del teclado qwerty en inglés; sin Ñ, acentos ni signos | PAT-9, PAT-12 |
| Tipo de documento | Informar `001` | PAT-8 |
| Código de banco del R2 | **Respuesta del banco:** “siempre `034`”; para corresponsal, fecha diferida y ≥24 horas hábiles. **No es regla aplicada** (ver §3.1.1) | PAT-17, P-30 |
| Lotes | A criterio del empleador; conteos R0/R1 y R1/R2 deben coincidir | PAT-13 |
| Modalidad | El convenio admite archivo por diseño de registro (B.2) | PAT-11 |
| Dependencia | Alfanumérica, 15, izquierda, espacios a la derecha, coincide con el alta | PAT-2 |
| Canal de prueba documentado | Archivos de prueba a la casilla BPSUELDO indicada en PAT-DR p.1 (`DR`) | docs/04 §3.1 y §8 |

El modelo TXT del banco (`TM`) **no** se usa como confirmación de requisitos
que el banco no respondió por escrito.

#### 3.1.1 PAT-17: respuesta, implementación y propuesta

| Dimensión | Estado |
|---|---|
| Qué respondió el banco | Respuesta escrita 10: el código de banco del R2 “siempre es el mismo `034`”; las acreditaciones a banco corresponsal requieren modalidad “con fecha diferida” y ≥24 horas hábiles después de la presentación |
| Qué usa hoy el código | El R2 campo 8 toma `PAT_CODIGO_BANCO` del maestro; el `034` fijo corresponde al R0 campo 2. PAT-DR no fija `034` para el R2 |
| Propuesta técnica | PC-17 (`034` fijo en R2 + requisito de fecha diferida): propuesta `C*`, **no aplicada**. D-086 sigue congelada; no se toca la conciliación |
| Estado contractual | `ISSUES_PATAGONIA['PAT-17']` = `INTERPRETACION_PENDIENTE` |
| Pendiente | Decisión empresarial sobre el alcance corresponsal; homologación bancaria |

El paquete sintético lleva `034` en el R2 porque sus cuentas ficticias son de
Banco Patagonia (`034` es el valor del maestro sintético), no porque se haya
aplicado PC-17. Que el banco acepte ese paquete **no** resuelve PAT-17 para
todos los pagos: no prueba el tratamiento de cuentas radicadas en bancos
corresponsales, ni la modalidad diferida, ni autoriza fijar `034` en el código.

### 3.2 Preguntas prioritarias (indispensables para la primera prueba)

| # | Pregunta | Por qué | ID |
|---|---|---|---|
| 1 | ¿Disponen de un entorno o procedimiento de prueba que permita presentar un archivo B.2 con empresa, convenio, cuentas, dependencia y fechas **ficticias**, sin que se procesen acreditaciones? | Sin esto no hay prueba sin datos reales | Canal/prueba |
| 2 | En ese procedimiento, ¿validan los identificadores del archivo (convenio/número de empresa, cuentas, dependencia) contra el convenio y las cuentas dadas de alta? ¿Qué campos deben coincidir con el alta? (El DRPS menciona los campos 11, 12, 13 y 14, pero el 14 es de espacios) | Define si un archivo ficticio puede pasar la validación | PAT-2, PAT-3 |
| 3 | ¿Exigen usar datos reales de la empresa (convenio, cuentas, dependencias) incluso para una prueba técnica de estructura? Si es así, ¿bajo qué condiciones de confidencialidad y sin ejecutar acreditaciones? | D-092: los datos reales solo localmente y con autorización | Datos reales |
| 4 | Para el archivo de prueba, ¿qué nombre debe usarse? ¿`ACRE` + el convenio real, `ACRE` + un convenio ficticio, u otro? Si el convenio tiene menos de 4 dígitos, ¿se completa con ceros? ¿El banco valida el nombre contra el convenio del contenido? | La respuesta 7 fija la regla general, no el caso de prueba | PAT-10 |
| 5 | ¿Por qué canal debe presentarse el archivo de prueba? ¿Sigue vigente la casilla BPSUELDO del diseño de registro para validar archivos de prueba, o debe usarse la web? Si es la web, ¿tiene modo de prueba? | Canal documentado en DR; vigencia no confirmada | Canal |
| 6 | ¿Qué acuse, informe de validación o detalle de rechazos entrega el banco? ¿Indica registro, posición y código de error, o solo acepta/rechaza? ¿En qué plazo? | Sin detalle no se pueden cerrar PAT-12/PAT-14 | Acuse |
| 7 | ¿Qué codificación de caracteres requiere el archivo (ASCII, ANSI/Windows-1252 u otra)? ¿El separador entre registros es CRLF o LF? ¿El último registro debe terminar con salto de línea? ¿Se admite BOM? | No hay respuesta escrita; solo el modelo | PAT-14 |
| 8 | ¿Qué requisitos de fecha aplican? Anticipación mínima entre presentación y acreditación para cuentas de Banco Patagonia, horario de corte, días no hábiles, y si un archivo de prueba con fechas pasadas es rechazado | DR p.7 define el significado de las fechas, no plazos (salvo corresponsal) | Fechas |
| 9 | ¿Hay otros campos o condiciones indispensables para aceptar una prueba de ingesta (alta previa, número de envío informado en la web, cantidad mínima de registros, etc.)? | Evitar rechazos por requisitos no documentados | General |

### 3.3 Preguntas secundarias (pendientes de PAT; no bloquean la primera prueba)

| # | Pregunta | ID |
|---|---|---|
| 10 | El número de envío ¿debe ser el mismo en R0 (campo 6) y en R1 (campo 8)? Para una prueba, ¿debe informarse también en la web? | PAT-5 |
| 11 | ¿Cuál es el catálogo vigente del Anexo III para el tipo de liquidación del R2 (campo 15, posiciones 101–103) en B.2? ¿Son válidos `001` SUELDO y `002` S.A.C.? ¿Siguen vigentes `005`, `006` y `007`? ¿El banco valida el código? | PAT-7 |
| 12 | Apellido y Nombre (R2 campo 7): el DRPS lo marca obligatorio y el modelo como opcional (`a`). ¿Es obligatorio? Si se admite vacío, ¿se completa con espacios? | PAT-9 |
| 13 | Concepto del R1 (campo 4): ¿es texto libre o debe tomarse de un catálogo? El ejemplo `HAB.05/00` del DRPS contiene `.` y `/`, que la respuesta 8 excluye: ¿el ejemplo está desactualizado? | PAT-12 |
| 14 | Solo si la empresa paga a cuentas en banco corresponsal: ¿cómo se expresa en el archivo la modalidad “con fecha diferida”? ¿Basta con una fecha de acreditación ≥24 horas hábiles posteriores a la presentación? | PAT-17 |
| 15 | Solo si hay beneficiarios extranjeros: ¿sigue admitido `004` (cédula de identidad) en B.2 y qué código corresponde a documento extranjero? | PAT-8 |

### 3.4 Borrador de comunicación (no enviado)

El envío lo decide y realiza una persona autorizada (P-21). Antes de enviarlo,
completar los corchetes y revisar que no haya datos reales.

> **Asunto:** Plan Sueldos B.2 — consulta para una prueba técnica de archivo de
> acreditaciones sin datos reales
>
> Estimados:
>
> Somos [empresa], con convenio [número] de Plan Sueldos. Estamos implementando
> la generación del archivo de acreditaciones B.2 (registros 0/1/2 de 200
> posiciones) según el diseño de registro y el modelo TXT que nos enviaron.
>
> Antes de usar el archivo con datos reales, queremos validar su estructura con
> una prueba técnica. El archivo de prueba no contiene datos de empleados
> reales, no es una orden de pago y no debe acreditarse. No lo enviaremos hasta
> recibir su indicación.
>
> Les consultamos:
>
> [preguntas 1 a 9 de la §3.2]
>
> Y, si es posible en la misma respuesta:
>
> [preguntas 10 a 13 de la §3.3; 14 y 15 solo si aplican]
>
> Si autorizan la prueba, adjuntaremos el archivo y un manifiesto con cantidad
> de registros, longitud, tamaño, hash SHA-256, codificación y separadores.
>
> Saludos cordiales,
> [nombre, área, teléfono y correo]

No se adjuntan nóminas, CUIL, cuentas, importes ni nombres reales.

---

## 4. Condiciones para presentar el archivo

1.  **No presentar** el paquete sin autorización previa y escrita del banco que
    indique canal, nombre y datos admitidos.
2.  **No asumir** que convenio, cuentas, dependencia y fechas ficticias serán
    aceptados: depende de las respuestas 1–3.
3.  **No usar datos reales de empleados.** Si el banco exige datos reales, se
    detiene la prueba y decide el usuario (D-092: solo localmente, nunca en el
    repositorio).
4.  **No enviar automáticamente.** La aplicación prepara archivos y nunca inicia
    pagos ni envíos; el envío es un acto humano (CP-F7-D2).
5.  **No confundir** validación técnica con homologación: un archivo aceptado no
    abre `produccionPatagoniaHabilitada()` ni autoriza pagos (D-090).
6.  **No usar** el paquete sintético para ejecutar acreditaciones ni presentarlo
    por un canal productivo sin indicación expresa del banco de que no será
    procesado.
7.  **No modificar** el paquete (nombre, fechas, separadores) por iniciativa
    propia: cualquier cambio de bytes requiere decisión documentada del usuario y
    nuevo SHA registrado.

---

## 5. Ficha técnica del paquete

| Campo | Valor |
|---|---|
| Tipo de archivo | Acreditación de haberes Plan Sueldos B.2, detalle con cuenta confirmada; TXT de ancho fijo |
| Nombre | `ACREXXXX.TXT` (marcador; regla bancaria: `ACRE` + convenio, PAT-10) |
| Registros | 4: R0 cabecera general, R1 cabecera de lote, 2 × R2 detalle |
| Posiciones | 200 por registro |
| Tamaño | 808 bytes |
| Codificación propuesta | ASCII sin BOM (hipótesis D-101; no confirmada) |
| Separadores propuestos | CRLF entre registros y CRLF final (observados en el modelo; no confirmados) |
| SHA-256 | `a146d8adae02e82ec6f2f13038fa85c61428d25b7bf751e372fbc0b66fbb04f9` |
| Generación | Determinista desde el compositor sintético (sin fecha de generación propia) |
| Verificación | 30-11-2026: F14-D.6, commit `87eb7d4`, `npm run verify` verde; re-verificado en F14-D.7 con la prueba de integración PAT-14 |
| Datos | 100 % sintéticos; empresa `1234`; fechas ficticias 27-10-2026 / 30-10-2026 |
| Estado de homologación | PENDIENTE DE HOMOLOGACION; PAT-14 `INTERPRETACION_PENDIENTE`; compuerta productiva en `false` |
| Responsable | Pendiente de definición (P-21) |
| Canal | Pendiente de confirmación del banco (§3.2, pregunta 5) |

---

## 6. Checklist de envío humano

Cada etapa se cierra antes de pasar a la siguiente. La **etapa A** es una
consulta documental: se envía **sin** autorización bancaria previa y **sin**
adjuntar ningún TXT. Las etapas **C a G** se ejecutan **solo** después de la
autorización escrita de la etapa B: sin ella no se prepara una variante para
enviar ni se presenta ningún archivo al banco.

**A. Consulta inicial (sin TXT adjunto)**

- [ ] Responsable y suplente designados (P-21).
- [ ] Borrador de la §3.4 completado y revisado sin datos reales.
- [ ] La consulta no adjunta el TXT ni su manifiesto.
- [ ] Consulta enviada por una persona autorizada; fecha y destinatario registrados.

**B. Autorización para presentar un archivo de prueba**

- [ ] Respuesta escrita recibida y registrada en `docs/07` §4 (fecha, fuente, prueba asociada).
- [ ] La respuesta autoriza explícitamente presentar un archivo de prueba con datos ficticios; si exige datos reales, STOP y decisión del usuario.
- [ ] Canal, nombre de archivo, codificación y separadores indicados por el banco anotados.
- [ ] Se determina qué archivo se presentará (§6.1): paquete vigente, renombrado o regeneración.
- [ ] Si hace falta regenerar (otras fechas, otros separadores u otro contenido): STOP; requiere decisión documentada del usuario antes de tocar el compositor.

**C. Preparación del archivo**

- [ ] Archivo obtenido desde la descarga sintética de la aplicación (nunca desde una corrida con datos reales).
- [ ] Nombre conforme a lo autorizado por el banco.
- [ ] Manifiesto de la variante que se presentará (§6.1): registros, posiciones, tamaño, SHA, codificación, separadores, carácter sintético y origen.

**D. Verificación de integridad**

- [ ] Tamaño y SHA-256 calculados localmente y comparados con el manifiesto **de la variante que se presentará** (§6.1), no con otra.
- [ ] Registros de 200, sin BOM y con los separadores del manifiesto.
- [ ] Ningún dato real (revisión visual y `npm run check:sensitive` si el archivo pasa por el repositorio).

**E. Envío humano**

- [ ] Envío manual por el canal autorizado; nunca automático.
- [ ] Se aclara en el mensaje que es una prueba y no debe acreditarse.
- [ ] Fecha, hora, canal y destinatario registrados.

**F. Recepción del acuse**

- [ ] Acuse o informe de validación recibido y guardado fuera del repositorio si contiene datos del banco.
- [ ] Rechazos anotados por registro, posición y código, sin copiar datos sensibles.

**G. Registro del resultado**

- [ ] Resultado registrado en `docs/07` §4 y en el informe de fase.
- [ ] Estados de `docs/04` §3.5/§6.2 actualizados solo en un subpaso aprobado.
- [ ] Compuerta productiva sin cambios: una prueba aceptada no habilita producción.

### 6.1 Identidad del archivo: vigente, renombrado o regenerado

| Caso | Qué cambia | Tamaño y SHA esperados |
|---|---|---|
| **Paquete sintético vigente** | Nada | 808 bytes; SHA-256 `a146d8adae02e82ec6f2f13038fa85c61428d25b7bf751e372fbc0b66fbb04f9` |
| **Renombrado** | Solo el nombre del archivo; bytes idénticos | Los mismos: 808 bytes y el mismo SHA. El SHA identifica el contenido, no el nombre |
| **Regeneración** | Cualquier byte del TXT: contenido de un campo (por ejemplo, fechas) o separadores | Nuevos; se obtienen del archivo regenerado, nunca se reutilizan los del paquete vigente |

Una regeneración solo se hace con decisión documentada del usuario y exige:

1.  Un manifiesto propio de la variante aprobada: configuración (qué parámetros
    cambiaron y con qué valor), motivo (indicación del banco o decisión
    registrada), tamaño, SHA-256 y origen (commit y mecanismo de generación).
2.  Verificar los bytes exactos del archivo a presentar contra ese manifiesto.
3.  Conservar la referencia al paquete original (808 bytes, SHA `a146d8ad…`)
    como antecedente.
4.  No usar el SHA del paquete vigente para identificar el archivo nuevo.

Este documento no define ninguna variante: los valores de una regeneración
dependen de la respuesta del banco y de la decisión del usuario.

---

## 7. Pendientes y decisiones abiertas

| Pendiente | Quién | Bloquea |
|---|---|---|
| Responsable y canal de gestión (P-21) | Usuario | Enviar la consulta |
| Aceptación de datos ficticios, validación contra altas y canal de prueba (§3.2, 1–5) | Banco Patagonia | Presentar el paquete |
| Codificación, separador y salto final (PAT-14) | Banco Patagonia | Bytes definitivos |
| Requisitos de fecha y anticipación | Banco Patagonia | Fechas del paquete y productivas |
| Convenio real de la empresa (PAT-6/PAT-10: `2416` vs `2614` solo como referencias) | Empresa | Nombre real y producción |
| Altas A.2 y datos por empleado (P-04) | Empresa / RRHH | Archivo real |
| Catálogo Anexo III (PAT-7), concepto R1 (PAT-12), obligatoriedad del nombre (PAT-9) | Banco Patagonia | Homologación |
| Alcance corresponsal (PAT-17/P-30; D-086 congelada) | Empresa | Pagos a corresponsal |
| Homologación integral y autorización interna (D-090) | Banco + usuario | Producción |
