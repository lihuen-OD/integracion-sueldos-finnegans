@AGENTS.md

# Instrucciones de Claude Code

Leé `AGENTS.md` (importado arriba) y, según la tarea, solo las
secciones indicadas en su mapa de documentación. No leer todo `docs/`.

## Flujo de trabajo

-   Trabajar **en modo plan primero**. Proponer hitos pequeños,
    criterios de aceptación y pruebas antes de programar.
-   Antes de cada fase: presentar plan, archivos a modificar, riesgos,
    casos de prueba y criterios de salida.
-   Al terminar: indicar lo implementado, lo NO implementado, lo que
    falta confirmar, pruebas ejecutadas y resultados.
-   Claude es el único agente escritor en la rama de trabajo.
-   Commit solo después de la revisión del usuario; sin push, PR ni
    merge salvo autorización.

## Gates de aprobación

-   No iniciar un subpaso o fase nueva sin instrucción explícita.
-   Cambios R3 (ver `AGENTS.md`): requieren decisión documentada del
    usuario antes de implementar.

## Informes

-   Ubicación: `docs/informes/`. El informe de la fase en curso empieza
    con `## Estado vigente` (actualizarlo al cerrar cada subpaso); al
    retomar, leer solo esa sección y la del subpaso en curso.
-   Registrar cambios documentales en `docs/07` §5.
