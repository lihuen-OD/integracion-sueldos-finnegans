# Conversor de Haberes · Finnegans → Bancos

Hechos y reglas del proyecto para todos los agentes. Las reglas de rol
(escritor/auditor) están en la configuración global de cada agente. Ante
conflicto con una instrucción global, prevalece la regla más restrictiva.

## Stack y arquitectura

-   Aplicación local y offline: React + TypeScript strict + Vite; pruebas
    con Vitest (unit/integración) y Playwright (E2E). Node según `.nvmrc`.
-   Capas en `src/`: `import` (parsers XLSX), `domain`, `reconciliation`
    (cruce y conciliación), `profile` (perfil de empresa), `banks`
    (motor `fixed-width/` + specs `bna/` y `patagonia-b2/`), `run`
    (fachadas de corrida, vista previa, generación), `export`, `ui`.
-   Detalle: `docs/02_ARQUITECTURA.md` §Capas y §Estructura de `src/`.

## Reglas de negocio no negociables

1.  **Exactitud de pagos y trazabilidad por encima de velocidad y
    estética.**
2.  No inferir posiciones, longitudes, códigos, rellenos o reglas
    bancarias. Cada regla debe apuntar al documento, sección/página y
    estado: `CONFIRMADA`, `INTERPRETACIÓN_PENDIENTE` o `BLOQUEADA`.
3.  No usar Internet como fuente de nuevos formatos bancarios. Toda
    regla bancaria debe rastrearse a un documento de `references/`
    (inventario en `docs/07` §3). Si falta un dato, preguntar.
4.  **Nunca** inventar un CBU, DNI, cuenta, sucursal, dependencia,
    convenio, fecha, código o importe para completar un archivo real.
5.  No hacer matching por nombre; CUIL exacto normalizado y control de
    legajo **exacto** (`007` ≠ `7`, sin normalizar). Diferencias se
    revisan manualmente (`REQUIERE_REVISION`).
6.  No cambiar importes silenciosamente; representarlos como **centavos
    enteros**. No usar `number` de coma flotante para sumar dinero.
7.  No persistir nóminas/CBU/archivos en localStorage, IndexedDB,
    cookies, archivos temporales, logs o telemetría. Estado solo en
    memoria hasta cerrar.
8.  Sin backend ni llamadas a Internet en runtime. Recursos locales y
    dependencias empaquetadas.
9.  Ningún TXT se considera listo para producción sin prueba de
    homologación y autorización del banco.
10. Nunca imprimir valores de CUIL/CBU en salidas, informes ni commits;
    sin literales con esa forma en el repo (D-042, hook `pre-commit`).

### Contratos bancarios

-   BNA: **Pagos GT / Haberes** (tipo de pago `SUE`, clase `1`,
    registros `1/2/3`, 200 posiciones).
-   Patagonia: **Plan Sueldos B.2**, registros `0/1/2`, 200 posiciones;
    revisar contradicción del relleno del registro detalle antes de
    generar TXT.
-   Las especificaciones y dudas viven en
    `docs/04_CONTRATOS_BANCARIOS.md`.
-   Layouts declarados como datos (`FieldSpec`/`RecordSpec`) sobre el
    motor genérico `src/banks/fixed-width/`. La UI no conoce posiciones
    ni construye TXT; las reglas bancarias no van en React.
-   Los bloqueos e interpretaciones de `docs/04` §6 (BNA-1, 2, 5, 6, 9;
    PAT-1, PAT-2 y demás que afecten bytes) **no se resuelven** sin
    respuesta del banco o decisión documentada del usuario. La generación
    productiva queda PENDIENTE DE HOMOLOGACION.
-   Niveles de incidencia: `CORRECTO`, `INFORMACION`,
    `REQUIERE_REVISION`, `BLOQUEANTE` (`docs/03` §E).

### Seguridad operativa

-   La app prepara archivos; nunca inicia pagos.
-   Mostrar totales, cantidad, origen, destino, fecha y excepciones
    antes de habilitar descarga.
-   No ocultar registros inválidos ni permitir exportaciones parciales
    por defecto. Si se habilita un subconjunto, debe ser una acción
    explícita con conciliación y confirmación.

### Implementación

-   Cada cambio: TypeScript strict, validaciones, tests de caso feliz y
    error, y comandos reproducibles.
-   No introducir frameworks/servicios no aprobados ni refactorizaciones
    grandes no relacionadas (dependencias aprobadas: `docs/07` §3.1).
-   Usar datos **sintéticos** en fixtures, capturas y commits. Agregar
    patrones de datos reales a `.gitignore`.
-   No conectar GitHub, publicar o desplegar sin autorización explícita.

## Mapa de documentación

No leer toda la documentación. Ubicar la sección (`grep -n '^##'`) y
leer solo ese rango.

| Tarea | Documento y sección |
|---|---|
| Retomar F16 | `docs/informes/F16_UX_OPERATIVA.md` §Estado vigente; D-107 en `docs/07` |
| Retomar F15 | `docs/informes/F15_GENERACION_TECNICA_GENERAL.md` §Estado vigente; D-106 en `docs/07` |
| Retomar F14 | `docs/informes/F14_PRUEBAS_CONTROLADAS_PATAGONIA.md` §Estado vigente; luego solo la §10.x del subpaso |
| Bytes/layout Patagonia B.2 | `docs/04` §3 y §6 |
| Bytes/layout BNA GT | `docs/04` §2 y §6; `docs/homologacion/BNA_REQUISITOS_PARA_HOMOLOGACION.md` |
| Mapeo de liquidaciones, validaciones externas | `docs/04` §4 y §5 |
| Estado de generadores y homologación | `docs/04` §7 y §8 |
| Motor fixed-width | `docs/02` §Motor fixed-width; §Reglas de implementación |
| Finnegans, maestro, perfil, destino | `docs/03` §A, §B, §C, §D |
| Cruce, nombre Patagonia, conciliación, modelo | `docs/03` §E, §F, §G, §H |
| Privacidad | `docs/03` §I; `docs/06` §Privacidad y seguridad |
| Pruebas y terminado | `docs/06`, sección del CP correspondiente; §Definición de terminado |
| Decisiones y preguntas | `docs/07` §1/§2 (`grep -n 'D-0xx\|P-xx\|PAT-xx'`) |
| Fuentes y dependencias | `docs/07` §3 y §3.1 |
| Riesgos técnicos | `docs/07` §6 |
| Fase vigente | `docs/05`, solo la fase en curso |
| Alcance y requisitos | `docs/01` |

Fuera de la lectura habitual (solo si una tarea lo cita): 
`docs/08_PROMPT_CLAUDE_CODE.md` (prompt histórico de F0),
informes de fases cerradas (`docs/informes/F2`–`F12`, `F7_*`, `F8_*`),
`docs/spikes/`.

## Comandos

-   Iteración: `npm run typecheck`, `npm run lint`,
    `npx vitest run <archivo> --reporter=dot`.
-   Datos sensibles: `npm run check:sensitive`.
-   Validación obligatoria completa: `npm run verify` (typecheck, lint,
    format:check, check:sensitive, test:coverage, build, check:dist,
    test:e2e). Correr antes de presentar un subpaso y repetir tras
    correcciones posteriores.
-   No ejecutar comandos que instalen dependencias sin autorización.

## Criterios de aceptación

Definición de terminado: `docs/06` §Definición de terminado. La parte
técnica se cumple con `npm run verify` en verde; los criterios
funcionales y bancarios (validación independiente de TXT, matriz
trazable, sin bloqueantes abiertos del banco, riesgos y evidencia de
homologación antes de producción) se mantienen íntegros.

## Clasificación de riesgo R0–R3

Se clasifica por **impacto real** (qué puede romperse, a quién afecta,
cuán reversible es). Las rutas listadas son indicadores de riesgo, no
una clasificación automática; un cambio documental que altere
contratos, decisiones bancarias o criterios de aceptación puede ser R2
o R3.

-   **R0**: formato, redacción o informes sin cambio de contenido
    normativo.
-   **R1**: UI o lógica local sin efecto en importes, bytes, conciliación
    ni compuertas; tests nuevos que no alteran golden.
-   **R2**: cambios con efecto en dinero, conciliación, serialización,
    privacidad o compuertas; cambios en contratos de `docs/03`/`docs/04`,
    decisiones de `docs/07` o criterios de `docs/06`.
-   **R3**: abrir una compuerta productiva
    (`produccion*Habilitada()`), resolver bloqueos de `docs/04` §6,
    cambiar bytes/layout/golden/SHA, agregar persistencia, red o
    dependencias, migrar formatos contractuales.

Indicadores de riesgo (R2 probable):
-   `src/banks/**` (incl. `autorizacion.ts`), `src/run/**`,
    `src/domain/`, `src/reconciliation/`, `src/import/`, `src/export/`,
    `src/profile/`; paneles de descarga/confirmación en `src/ui/`.
-   `tests/integration/golden*`, `tests/guardrails/**`,
    `tests/fixtures/synthetic/**`, `eslint.guardrails.js`.
-   `scripts/check-*.ts`, `scripts/lib/sensitive.ts`, `.githooks/`,
    `.gitignore`.

## Rutas prohibidas y protegidas

No leer, copiar ni enviar a servicios externos:
-   `references/`: fuentes bancarias oficiales y archivos de ejemplo.
-   `private/`, `real-data/`, `MAESTRO_*`, `PERFIL_EMPRESA*.json`,
    `*.perfil.json`: datos reales.
-   `../respaldos/`: respaldos fuera del repo.

No modificar sin autorización: golden y SHA, `tests/fixtures/synthetic/`,
`local-output/`, paquetes sintéticos (`../PAQUETE_F13_*`).

Estas prohibiciones son instruccionales. Los controles técnicos son
`.claude/settings.json` (Claude), el hook `pre-commit` y
`check:sensitive`; ninguno es una barrera completa.

## Flujo de ramas

-   Una rama por fase (`fN-<tema>`); `main` solo recibe fases aprobadas.
-   Un único agente escritor por rama.

## Política Codex

-   Permitido: **colaboración selectiva**. El usuario habilitó Codex
    para el código del proyecto (30-11-2026, D-102) con conocimiento de
    que no existe aislamiento técnico de lectura: Codex puede leer
    cualquier archivo local del usuario. El riesgo residual queda
    aceptado por el usuario; las exclusiones de abajo siguen vigentes.
-   `codex@openai-codex` habilitado en `.claude/settings.json`.
-   El diff y los archivos sin seguimiento no ignorados se envían a
    OpenAI.
-   Rol: auditor de solo lectura y segunda opinión técnica. Claude es el
    único agente escritor; Codex no implementa ni modifica archivos.
-   Uso según nivel R0–R3: nada en R0/R1; R2 → `/codex:review`;
    R3 → `/codex:adversarial-review` con foco. Cupo por fase ≤ 3 review
    R2 y ≤ 1 adversarial-review R3 (límite, no objetivo); foco en
    `src/banks/`, `src/run/` y guardrails.
-   Ampliaciones de cupo: solo por autorización expresa del responsable
    para una fase concreta, con justificación técnica documentada y el
    nuevo máximo fijado antes de consumir revisiones adicionales; no
    retroactivas ni extensibles a otras fases o proyectos (excepción de
    la regla global). Vigente: **F15 ≤ 8 R2** (D-106; ampliado de 3 a 5,
    de 5 a 7 y de 7 a 8 el 01-12-2026); R3 sigue ≤ 1.
    **F16 ≤ 7 R2 y ≤ 1 R3** (D-107; ampliado de 3 a 5 y de 5 a 7 el
    01-12-2026 por autorización expresa del responsable, antes de consumir
    revisiones adicionales; usadas 5: R2 #1–#5 sobre F16-B; R3 usada 1 de 1
    sobre F16-C/D/E).
-   Los comandos de revisión los ejecuta el usuario; Claude solo los
    recomienda. Rescue y Transfer restringidos; Review Gate desactivado.
-   Antes de cada revisión, comprobar que el material sensible no
    autorizado quede fuera del alcance efectivo de la revisión:
    working tree sin archivos sin seguimiento ajenos al cambio
    (`git status --short --untracked-files=all`); diff y archivos sin
    seguimiento sin rutas prohibidas ni datos reales
    (`git diff --name-only`, `npm run check:sensitive`). Si la
    comprobación falla, no recomendar la revisión.
-   Excluido siempre: `references/`, datos reales, respaldos,
    credenciales, rutas prohibidas. Estas exclusiones y el sandbox de
    solo lectura de Codex son instruccionales o parciales: no aíslan la
    información (Codex puede leer cualquier archivo local).
