# 06. Historias de usuario y aceptación

Cada historia corresponde a un RF. Los criterios iniciales usan Dado/Cuando/Entonces; se complementarán con pruebas negativas durante cada iteración.

## HU01 — Identidad (MVP)
**Traza:** RF01.  
**Historia:** Como cliente, quiero registrar cuenta de demostración e iniciar y cerrar sesión, para acceder de manera segura.
**CA01.1:** Dada una cuenta activa y credenciales correctas, al iniciar sesión se obtiene una sesión válida; con credenciales incorrectas no se crea sesión y se muestra un mensaje genérico.

## HU02 — Identidad (V1)
**Traza:** RF02.  
**Historia:** Como usuario, quiero solicitar recuperación de contraseña mediante correo de prueba y token de un solo uso, para recuperar acceso.
**CA02.1:** Dado un token válido, al restablecer la contraseña se invalida el token y las sesiones previas; un token expirado o reutilizado es rechazado.

## HU03 — Identidad (MVP)
**Traza:** RF03.  
**Historia:** Como administrador, quiero gestionar cuentas internas, asignaciones de roles y activación o desactivación, para controlar el acceso.
**CA03.1:** Dado un usuario sin rol administrativo, al intentar cambiar roles recibe 403; una cuenta desactivada no puede iniciar ni renovar sesión.

## HU04 — Clientes (MVP)
**Traza:** RF04.  
**Historia:** Como asesor, quiero registrar, consultar y actualizar perfiles de clientes ficticios, para centralizar la información.
**CA04.1:** Dado un identificador ficticio existente, al intentar registrar un duplicado se rechaza; un perfil válido se guarda y queda asociado a su titular.

## HU05 — Clientes (MVP)
**Traza:** RF05.  
**Historia:** Como asesor, quiero clasificar clientes en urbano, rural o comercial según una categoría informativa, para organizar la atención.
**CA05.1:** Dado un perfil válido, al elegir una categoría admitida se guarda; la categoría no altera automáticamente la decisión crediticia.

## HU06 — Productos (MVP)
**Traza:** RF06.  
**Historia:** Como administrador, quiero crear y versionar productos de crédito con montos, plazos, tasas y requisitos permitidos, para configurar ofertas de demostración.
**CA06.1:** Dado un producto activo, al modificar sus parámetros se crea una nueva versión; solicitudes previas conservan la versión original.

## HU07 — Simulación (MVP)
**Traza:** RF07.  
**Historia:** Como cliente, quiero simular crédito con monto, plazo y tasa efectiva anual permitidos, para conocer una cuota estimada.
**CA07.1:** Dado un producto vigente y valores dentro de límites, al simular se muestran tasa mensual, cuota, intereses y total; valores fuera del rango se rechazan.

## HU08 — Simulación (MVP)
**Traza:** RF08.  
**Historia:** Como cliente, quiero generar tabla de amortización mensual de cuota fija, para comprender la evolución del saldo.
**CA08.1:** Dada una simulación de 12 meses, al generar la tabla se obtienen 12 filas, la suma de capital coincide con el principal y el saldo final es cero.

## HU09 — Solicitudes (MVP)
**Traza:** RF09.  
**Historia:** Como cliente / asesor, quiero crear, guardar borrador y enviar solicitudes vinculadas a cliente y versión de producto, para formalizar una solicitud.
**CA09.1:** Dado un borrador completo, al enviarlo pasa a ENVIADA; si falta un requisito obligatorio se conserva como BORRADOR y se informa el error.

## HU10 — Documentos (MVP)
**Traza:** RF10.  
**Historia:** Como cliente / asesor, quiero adjuntar y consultar documentos ficticios con validación de formato, tamaño y acceso, para completar el expediente.
**CA10.1:** Dado un PDF de hasta 10 MiB autorizado, al cargarlo queda en almacenamiento privado; un ejecutable o un archivo sobredimensionado se rechaza.

## HU11 — Documentos (MVP)
**Traza:** RF11.  
**Historia:** Como analista, quiero consultar lista de requisitos documentales por versión de producto y marcar cada documento válido, observado o pendiente, para revisar el expediente.
**CA11.1:** Dada una solicitud con documento obligatorio observado, al intentar marcarla lista para decisión se rechaza hasta subsanar la observación.

## HU12 — Análisis (MVP)
**Traza:** RF12.  
**Historia:** Como cliente / asesor, quiero registrar ingresos, egresos esenciales y cuotas mensuales de obligaciones con periodicidad mensual, para consolidar información financiera.
**CA12.1:** Dados importes no negativos y un ingreso mensual válido, al guardar se persisten en COP; valores negativos se rechazan.

## HU13 — Análisis (MVP)
**Traza:** RF13.  
**Historia:** Como analista, quiero calcular flujo disponible, carga de deuda y capacidad estimada incluyendo nueva cuota, para apoyar la revisión humana.
**CA13.1:** Dados ingresos de 2000000, egresos esenciales de 1000000, obligaciones de 300000 y cuota nueva de 200000, el disponible posterior es 500000 y la carga total es 25%; no se emite decisión automática.

## HU14 — Flujo (MVP)
**Traza:** RF14.  
**Historia:** Como supervisor, quiero asignar o reasignar solicitudes enviadas a analistas activos, para distribuir responsabilidades.
**CA14.1:** Dada una solicitud ENVIADA, al asignar un analista activo pasa a EN_REVISION y se audita; un usuario sin rol analista no puede ser asignado.

## HU15 — Flujo (MVP)
**Traza:** RF15.  
**Historia:** Como supervisor, quiero ejecutar transiciones autorizadas de revisión y decisión según la máquina de estados, para mantener un proceso controlado.
**CA15.1:** Dada una solicitud LISTA_DECISION con documentos válidos y análisis completo, al decidir un supervisor autorizado se guarda el estado final; un analista recibe 403.

## HU16 — Flujo (MVP)
**Traza:** RF16.  
**Historia:** Como analista, quiero solicitar correcciones justificadas y permitir reenvío de la solicitud, para resolver inconsistencias.
**CA16.1:** Dada una solicitud EN_REVISION, al solicitar corrección con motivo pasa a CORRECCION; el titular puede corregir y reenviar, conservando versiones previas.

## HU17 — Flujo (MVP)
**Traza:** RF17.  
**Historia:** Como supervisor, quiero registrar observaciones, recomendación del analista y decisión final humana motivada, para explicar el resultado.
**CA17.1:** Dada una solicitud LISTA_DECISION, al rechazar o aprobar sin motivo no se guarda; una decisión con motivo queda vinculada al actor, fecha y versión.

## HU18 — Comunicaciones (MVP)
**Traza:** RF18.  
**Historia:** Como usuario, quiero consultar notificaciones internas por asignación, corrección y decisión; enviar correo simulado como mejora V1, para conocer cambios relevantes.
**CA18.1:** Dado un cambio confirmado, se crea una notificación única para el destinatario autorizado; en V1 el correo se captura en Mailpit sin salir a Internet.

## HU19 — Comunicaciones (V1)
**Traza:** RF19.  
**Historia:** Como supervisor, quiero consultar alertas por vencimiento de plazos de revisión configurables, para gestionar retrasos.
**CA19.1:** Dada una solicitud abierta cuyo plazo transcurrió, se crea una alerta única por vencimiento; las solicitudes terminales no generan alertas.

## HU20 — Consultas (MVP)
**Traza:** RF20.  
**Historia:** Como cliente / asesor, quiero consultar expedientes propios o asignados, filtrar por estado y visualizar historial, para conocer el avance.
**CA20.1:** Dado un cliente A, al solicitar datos del cliente B la API deniega acceso; los filtros devuelven solo registros permitidos y paginados.

## HU21 — Reportes (V1)
**Traza:** RF21.  
**Historia:** Como supervisor / auditor, quiero exportar reportes PDF y Excel de información autorizada con filtros, para analizar y compartir resultados.
**CA21.1:** Dado un filtro de fechas y estados, la exportación contiene solo registros autorizados coincidentes, fecha de generación y etiqueta de datos simulados.

## HU22 — Reportes (V1)
**Traza:** RF22.  
**Historia:** Como supervisor, quiero visualizar indicadores de volumen, estados y tiempos de ciclo, para identificar cuellos de botella.
**CA22.1:** Dado un conjunto de prueba conocido, los conteos por estado y medianas de tiempos coinciden con los resultados esperados; se distingue información sin datos suficientes.

## HU23 — Auditoría (MVP)
**Traza:** RF23.  
**Historia:** Como auditor, quiero registrar y consultar eventos sensibles de creación, cambios de estado, asignación, accesos documentales y cambios administrativos, para asegurar trazabilidad.
**CA23.1:** Dada una transición exitosa, se registra evento con actor, instante, acción, entidad y correlación en la misma transacción; los usuarios de aplicación no pueden modificar eventos.

## HU24 — Configuración (V1)
**Traza:** RF24.  
**Historia:** Como administrador, quiero configurar y versionar límites, umbrales informativos y plazos sin alterar expedientes anteriores, para adaptar parámetros del proceso.
**CA24.1:** Dada una regla vigente, al publicar una revisión se conserva la versión previa; indicadores muestran alertas explicables sin aprobar o rechazar automáticamente.

## Criterios transversales de rechazo
- CA-T01: solicitud sin autenticación recibe 401; actor autenticado sin permiso recibe 403.
- CA-T02: recurso ajeno nunca devuelve datos, archivos ni metadatos privados; usar 404 cuando convenga evitar enumeración.
- CA-T03: entrada inválida no modifica persistencia y devuelve error controlado.
- CA-T04: acción duplicada o concurrente no duplica efectos y respeta la versión.
- CA-T05: operaciones sensibles exitosas generan auditoría sin secretos.
- CA-T06: toda pantalla tiene estados de carga, error, vacío y éxito cuando aplican.
