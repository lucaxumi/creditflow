# 08. Plan de validación y trazabilidad

## Estrategia
Unitarias (cálculos y estados), integración (API/BD/almacenamiento), E2E (Playwright), seguridad (roles, propiedad, archivos, inyección y secretos), rendimiento (carga reproducible), usabilidad y restauración. Todas las pruebas están planificadas; no se han ejecutado.

| Caso | Traza | Resultado esperado |
|---|---|---|
| CP01 | RF07–08, RN06–07 | P=1.200.000, n=12, EA=0: 12 cuotas de 100.000, saldo cero. |
| CP02 | RF07–08 | Tasa positiva: comprobar contra implementación de referencia independiente; suma de capital=P. |
| CP03 | RF07 | Monto fuera de producto, plazo cero o tasa negativa: rechazo. |
| CP04 | RF13, RN08–09 | Caso de 2M de ingresos: disponible posterior 500.000 y carga 25%; ingreso cero no calculable. |
| CP05 | RF09, RF11 | Documento obligatorio ausente impide enviar; documento observado impide recomendar. |
| CP06 | RF14–17 | Envío, asignación, corrección, reenvío, revisión, recomendación y decisión válidos. |
| CP07 | RF15, RN15 | Analista intenta decidir: 403; sin motivo: rechazo. |
| CP08 | RF20, RNF02 | Cliente A intenta consultar documento de B: 403/404 sin filtración. |
| CP09 | RF10, RN12 | Rechazo de ejecutable y archivo excesivo; documento válido privado. |
| CP10 | RF15, RN18–20 | Dos decisiones simultáneas: una sola válida; conflicto 409. |
| CP11 | RF23, RN20 | Fallo al persistir auditoría: rollback de transición. |
| CP12 | RF06, RF24 | Cambio de producto/regla no altera solicitudes históricas. |
| CP13 | RF02 | Token vencido/reutilizado no permite restablecer; revocación de sesiones. |
| CP14 | RF18–19 | Notificación sin duplicado, correo capturado localmente y alerta solo para caso abierto. |
| CP15 | RF21–22 | Reporte y dashboard coinciden con dataset de referencia y filtros. |
| CP16 | RNF08 | Medición de carga conforme a escenario definido. |
| CP17 | RNF11–13 | Tareas de usabilidad, teclado, contraste y tres tamaños de pantalla. |
| CP18 | RNF16, RNF19 | Instalación limpia y respaldo/restauración de dataset demo. |

## Experimento de eficiencia
Construir una línea base manual simulada con el mismo conjunto de expedientes sintéticos y las mismas tareas (registrar, revisar, localizar historial), compararla con CreditFlow. Medir tiempo de ejecución, errores y pasos. Usar al menos 10 expedientes por escenario, repetir y alternar orden cuando sea viable, reportar mediana y dispersión, configuración y limitaciones. No extrapolar resultados a bancos ni afirmar causalidad de campo.

## Indicadores
- Tiempo de ciclo = instante de decisión - instante del primer envío; solo expedientes decididos.
- Tasa de corrección = expedientes con al menos una solicitud de corrección / expedientes enviados, en la misma cohorte de envío.
- Volumen por estado = número de solicitudes en cada estado a fecha de corte.
- Tiempo de tarea = final - inicio en experimento; no confundir con tiempo de ciclo.
- Reducción porcentual = (línea base - resultado) / línea base * 100, solo con base positiva.

## Matriz de trazabilidad
Cada RF01–RF24 tiene HU del mismo número y criterio CAxx.1 en el documento 06; los casos de este documento son escenarios transversales adicionales. Cada RNF tiene su método de verificación en documento 04. Registrar ejecución, ambiente, evidencia, resultado y defecto en la fase de pruebas.
