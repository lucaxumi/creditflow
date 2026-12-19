# Fase 2 — Diseño arquitectónico

Estado: propuesta de diseño, no implementación. Los documentos 01–09 y el backlog de Fase 1 son la línea base y permanecen intactos. Los diagramas se abren en GitHub como SVG; los DOT se editan con Graphviz, el MMD con Mermaid y el BPMN con un modelador BPMN 2.0 (por ejemplo, bpmn.io). Los diagramas UML son vistas conceptuales, no código generado. El BPMN es descriptivo, no un motor ejecutable.

## Documentos
- [10. Arquitectura y patrones](10-arquitectura.md)
- [11. Módulos, dependencias y estructura NestJS](11-modulos-nestjs.md)
- [12. Comportamiento y contratos de comunicación](12-comunicacion-flujos.md)
- [13. Seguridad y amenazas](13-seguridad.md)
- [14. Despliegue, calidad y validación](14-despliegue-validacion.md)
- [15. Decisiones de arquitectura (ADR)](15-adr.md)
- [16. Trazabilidad de RF, RNF y RN](16-trazabilidad.csv)
- [17. Permisos por acción](17-permisos.md)
- [18. Referencias y límites](18-referencias.md)

## Diagramas
- [bpmn-01-solicitud](diagrams/bpmn-01-solicitud.svg) · [fuente editable](diagrams/bpmn-01-solicitud.bpmn)
- [c4-01-contexto](diagrams/c4-01-contexto.svg) · [fuente editable](diagrams/c4-01-contexto.dot)
- [c4-02-contenedores](diagrams/c4-02-contenedores.svg) · [fuente editable](diagrams/c4-02-contenedores.dot)
- [c4-03-componentes](diagrams/c4-03-componentes.svg) · [fuente editable](diagrams/c4-03-componentes.dot)
- [despliegue-local](diagrams/despliegue-local.svg) · [fuente editable](diagrams/despliegue-local.dot)
- [uml-01-casos-uso](diagrams/uml-01-casos-uso.svg) · [fuente editable](diagrams/uml-01-casos-uso.dot)
- [uml-02-clases](diagrams/uml-02-clases.svg) · [fuente editable](diagrams/uml-02-clases.dot)
- [uml-03-estados](diagrams/uml-03-estados.svg) · [fuente editable](diagrams/uml-03-estados.dot)
- [uml-04-secuencia-decision](diagrams/uml-04-secuencia-decision.svg) · [fuente editable](diagrams/uml-04-secuencia-decision.mmd)

## Lectura recomendada
Primero C4 contexto/contenedores/componentes; luego casos de uso, BPMN, estados, secuencia y clases. Las decisiones se deben revisar antes de programar. Las clases no fijan todavía tipos físicos ni migraciones: se detallan en Fase 3.
