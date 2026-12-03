# Version 1.4.0 - arquitectura objetivo segun los planes de las specs 001-008 y el diseno del asistente
# (openspec/changes/asistente-catequesis). Describe como quedara el sistema, no el avance de la implementacion.
# Cambios frente a 1.2.0: web en Static Web Apps, APIM, Key Vault y Blob como contenedores propios; subida directa
# de evidencias con SAS (D-402); un componente por modulo de cada plan (002 separa inscripciones y catequizandos,
# D-711 de 007, 005 actividades, 006 sacramental, 008 ciclos); proveedor de IA y Azure Monitor externos; paleta C4;
# base local como componente embebido de la app movil, no como contenedor.
# Detalle de Flex y limites: docs/adr/20261011-configuracion-servidores-azure-flex.md.
workspace "SIGECAT" "Modelo C4: contexto, contenedores y componentes (arquitectura objetivo)" {

    model {
        # Personas (plan 001: ADM, COORD con delegacion, CAT, FAM, SUP)
        catequista = person "Catequista" "Pasa lista y escanea carnés sin conexión, evalúa oraciones y doctrina, y sigue a su grupo. Si es menor de edad, aparece con identidad operativa."
        coordinacion = person "Coordinación" "Inscribe, organiza grupos y sesiones, revisa justificaciones, decide la aptitud y atiende el riesgo. Puede delegar en un catequista."
        supervision = person "Supervisión (párroco)" "Consulta en solo lectura la asistencia, las evidencias y la aptitud sacramental."
        familia = person "Familia" "Entra por la web con su enlace: justifica faltas con foto y consulta el avance de su hijo o hija."
        administracion = person "Administración" "Gestiona cuentas y roles, abre y cierra ciclos y revisa la auditoría; solo en línea."
        equipoTecnico = person "Equipo técnico" "No es un rol del sistema: despliega, atiende las alertas y crea la administración inicial."

        sigecat = softwareSystem "SIGECAT" "Gestión de la catequesis parroquial: asistencia sin conexión, justificaciones, avance formativo, aptitud sacramental, alerta de deserción e historial de ciclos." {

            appMovil = container "Aplicación móvil" "Opera sin conexión sobre su base local embebida: pasa lista, escanea carnés y evalúa; sincroniza por lotes. Se activa con enlace y PIN local." "React Native, Expo SDK 57 (APK Android)" "Movil" {
                pantallas = component "Pantallas por rol" "Paneles de cada rol; solo presentan y delegan." "Expo Router"
                sesion = component "Sesión y acceso" "Activa el enlace, verifica el PIN en el teléfono y renueva el JWT, que solo vive en memoria." "expo-secure-store"
                escaner = component "Escáner de carnés" "Lee el QR SGC1 en ráfaga, con linterna; ignora el mismo código durante 2 s." "expo-camera"
                modulosSinConexion = component "Módulos sin conexión" "Asistencia, avance formativo, aptitud sacramental, riesgo y avisos; validan el carné contra la nómina local y escriben en la base local." "TypeScript puro"
                modulosEnLinea = component "Módulos en línea" "Inscripción y perfil, justificaciones, ciclos e historial, y asistente; sin copia local." "TypeScript puro"
                captura = component "Captura de evidencias" "Comprime la foto a menos de 300 KB, la sube con SAS y borra los temporales." "expo-image-picker, expo-image-manipulator"
                motorSync = component "Motor de sincronización" "Envía lotes (push) y aplica los cambios (pull) del alcance de la cuenta." "WatermelonDB synchronize"
                disparadores = component "Disparadores" "Lanzan la sincronización al volver la red, al pasar a primer plano o al confirmar la lista." "NetInfo, AppState"
                # SQLite corre en el proceso de la app y se instala con el APK: no es una unidad desplegable aparte,
                # asi que en C4 va dentro del limite de la app como componente y no como contenedor.
                baseLocal = component "Base de datos local" "Embebida en la app. Nómina, sesiones, marcas, evaluaciones, avisos y estados con ids del teléfono; nunca salud, documentos, apoderados ni evidencias." "WatermelonDB sobre SQLite" "BaseDatos"
                clienteApi = component "Cliente API" "Añade el JWT y la clave de suscripción; renueva el token ante un 401." "fetch"
            }

            appWeb = container "Aplicación web" "La misma app en el navegador, solo en línea y sin datos locales: familias, usuarios de iPhone e impresión de carnés." "Expo para web, Azure Static Web Apps" "Web"

            puertaApi = container "Puerta de enlace API" "Publica /v1 con los productos app-movil y web-familias; valida suscripción y JWT, aplica CORS y límite global." "Azure API Management (Consumption)"

            api = container "API serverless" "Un módulo por spec; autoriza y audita cada petición, sincroniza y ejecuta tareas programadas en UTC." "Azure Functions v4, Node.js 22 (Flex Consumption)" {
                funcionesHttp = component "Funciones HTTP" "Cada petición pasa por conAcceso: valida el JWT, carga el contexto, autoriza y audita." "HTTP triggers"
                tareas = component "Tareas programadas" "Sesiones dominicales, retención diaria, borrados pendientes, evidencias huérfanas y recálculo de riesgo." "Timer triggers (UTC)"
                seguridad = component "Seguridad y acceso" "Enlaces, JWT, cuentas, delegación, consentimiento, auditoría, límites por cuenta y motor de retención." "jose, node:crypto"
                avisos = component "Avisos" "Avisos de coordinación a los grupos, distribuidos por el pull." "Módulo TypeScript"
                sincronizacion = component "Sincronización" "Pull y push por lotes idempotentes; reparte cada tabla al módulo dueño." "Protocolo WatermelonDB"
                inscripciones = component "Inscripciones" "Alta, duplicados, anulación y estados documentales; consentimiento en la misma transacción." "Módulo TypeScript"
                catequizandos = component "Catequizandos" "Perfil, apoderados, condiciones auditadas, grupos y carné; entrega la nómina." "Módulo TypeScript"
                asistencia = component "Asistencia" "Marcas inmutables, carnés SGC1, consolidación, avisos de asistencia y reporte de misa." "Módulo TypeScript"
                justificaciones = component "Justificaciones" "Reservas con SAS, lotes, bandeja de revisión, plazos y efecto sobre las faltas." "Módulo TypeScript"
                avance = component "Avance formativo y actividades" "Oraciones, doctrina y catálogo de actividades con cumplimiento derivado de la asistencia." "Módulo TypeScript"
                sacramental = component "Aptitud sacramental" "Consolida misa, oraciones y doctrina; propuesta, decisión y lista de aptos." "Módulo TypeScript"
                riesgo = component "Detección de Riesgo de Deserción" "Paso de seguimiento y alertas explicables; recálculo por bandeja, sin endpoints propios (D-711)." "Módulo TypeScript"
                ciclos = component "Ciclos e historial" "Abre y cierra ciclos, constancias, reinscripción y retención; guardia de ciclo abierto." "Módulo TypeScript"
                asistente = component "Asistente" "Guardia de temas sensibles, recuperación BM25 sobre corpus público y validación de citas." "Módulo TypeScript"
                accesoDatos = component "Acceso a datos" "Lo usan todos los módulos: pool de 3 conexiones por proceso, transacciones compartidas y logs con redacción." "pg"
            }

            bd = container "Base de datos central" "Fuente de verdad: perfiles, marcas inmutables, evaluaciones, justificaciones, auditoría y límites por cuenta." "Azure Database for PostgreSQL 16 (Flexible)" "BaseDatos"

            evidencias = container "Almacén de evidencias" "Contenedor privado solo para fotos de justificaciones." "Azure Blob Storage" "BaseDatos"

            boveda = container "Bóveda de secretos" "Clave de firma JWT, contraseña de la base y clave de host." "Azure Key Vault"
        }

        proveedorIA = softwareSystem "Proveedor de IA generativa" "Gemini o Groq en capa gratuita, u Ollama local; si falla, el asistente responde en modo extractivo." "Externo"
        azureMonitor = softwareSystem "Azure Monitor" "Application Insights, prueba de disponibilidad y alerta de caída por correo." "Externo"

        # C1. Se declaran primero para que Structurizr no infiera otras descripciones.
        catequista -> sigecat "Pasa lista, evalúa y sigue a su grupo"
        coordinacion -> sigecat "Gestiona el ciclo, revisa y decide"
        supervision -> sigecat "Consulta en solo lectura"
        familia -> sigecat "Justifica faltas y consulta el avance"
        administracion -> sigecat "Gestiona cuentas, roles y ciclos"
        sigecat -> proveedorIA "Pide redactar respuestas del asistente" "HTTPS"
        sigecat -> azureMonitor "Envía telemetría"
        azureMonitor -> sigecat "Prueba la disponibilidad"
        azureMonitor -> equipoTecnico "Avisa la caída de la API" "Correo"

        # C2
        catequista -> appMovil "Pasa lista, escanea y evalúa"
        coordinacion -> appMovil "Gestiona el ciclo, revisa y decide"
        supervision -> appMovil "Consulta en solo lectura"
        administracion -> appMovil "Gestiona cuentas, roles y ciclos"
        familia -> appWeb "Justifica faltas y consulta el avance"
        appMovil -> puertaApi "Sincroniza por lotes y consulta en línea" "HTTPS/JSON"
        appWeb -> puertaApi "Consulta y envía en línea" "HTTPS/JSON"
        appMovil -> evidencias "Sube la foto comprimida" "HTTPS, SAS de creación"
        appWeb -> evidencias "Sube la foto comprimida" "HTTPS, SAS de creación"
        puertaApi -> api "Reenvía peticiones autorizadas" "HTTPS"
        api -> bd "Lee y escribe" "SQL/TLS"
        api -> evidencias "Emite SAS, lee y borra" "Identidad administrada"
        api -> boveda "Lee secretos" "Identidad administrada"
        api -> proveedorIA "Redacta con fragmentos citados" "HTTPS"
        api -> azureMonitor "Envía trazas y métricas" "Application Insights"
        azureMonitor -> puertaApi "Prueba /estado" "HTTPS"

        # C3 aplicación móvil
        catequista -> pantallas "Usa"
        coordinacion -> pantallas "Usa"
        supervision -> pantallas "Usa"
        administracion -> pantallas "Usa"
        pantallas -> sesion "Desbloquea con PIN"
        # Plan 003: la pantalla de escaneo recibe el codigo de la camara y llama a procesarEscaneo (D-315).
        pantallas -> escaner "Lee carnés con la cámara"
        pantallas -> modulosSinConexion "Registra y consulta"
        pantallas -> modulosEnLinea "Consulta y envía"
        modulosSinConexion -> baseLocal "Lee y escribe"
        modulosEnLinea -> captura "Adjunta evidencias"
        modulosEnLinea -> clienteApi "Llama en línea"
        captura -> evidencias "Sube la foto" "HTTPS, SAS de creación"
        disparadores -> motorSync "Dispara la sincronización"
        motorSync -> baseLocal "Lee pendientes y aplica cambios"
        motorSync -> sesion "Renueva el token antes del push"
        motorSync -> clienteApi "Envía lotes y pide cambios"
        sesion -> clienteApi "Canjea el enlace; nunca envía el PIN"
        clienteApi -> puertaApi "Envía peticiones" "HTTPS/JSON"

        # C3 API
        puertaApi -> funcionesHttp "Reenvía peticiones autorizadas" "HTTPS"
        funcionesHttp -> seguridad "Autoriza y audita cada petición"
        funcionesHttp -> sincronizacion "Delega pull y push"
        funcionesHttp -> asistencia "Carnés, avisos y reporte de misa"
        funcionesHttp -> justificaciones "Reservas, lotes y bandeja"
        funcionesHttp -> avance "Catálogos y pendientes"
        funcionesHttp -> inscripciones "Alta y estados documentales"
        funcionesHttp -> catequizandos "Perfil, grupos y carné"
        funcionesHttp -> sacramental "Tablero y lista de aptos"
        funcionesHttp -> ciclos "Ciclos, constancias y reinscripción"
        funcionesHttp -> asistente "Preguntas"
        funcionesHttp -> avisos "Publica y retira avisos"
        sincronizacion -> catequizandos "Pide la nómina"
        sincronizacion -> asistencia "Aplica marcas y listas"
        sincronizacion -> justificaciones "Entrega estados"
        sincronizacion -> avance "Aplica evaluaciones"
        sincronizacion -> sacramental "Aplica decisiones"
        sincronizacion -> riesgo "Entrega alertas y registra contactos"
        sincronizacion -> avisos "Entrega avisos"
        tareas -> asistencia "Genera sesiones dominicales"
        tareas -> justificaciones "Limpia evidencias huérfanas"
        tareas -> riesgo "Recalcula y concilia" "" "EtiquetaCercaDelOrigen"
        tareas -> seguridad "Retención y borrados pendientes"
        asistencia -> catequizandos "Resuelve carnés e inscripciones"
        asistencia -> justificaciones "Consulta faltas justificadas"
        avance -> asistencia "Crea sesiones de actividad"
        riesgo -> asistencia "Consulta faltas del ciclo"
        riesgo -> justificaciones "Descarta faltas justificadas"
        riesgo -> catequizandos "Marca inactivos"
        sacramental -> asistencia "Porcentaje de misa"
        sacramental -> avance "Oraciones y doctrina"
        inscripciones -> seguridad "Registra el consentimiento"
        catequizandos -> seguridad "Emite y revoca enlaces"
        ciclos -> sacramental "Cuenta aptos al cerrar"
        ciclos -> seguridad "Suspende enlaces al cierre"
        asistente -> proveedorIA "Redacta con fragmentos citados" "HTTPS"
        justificaciones -> evidencias "Emite SAS, lee y borra" "Identidad administrada"
        seguridad -> accesoDatos "Usa"
        avisos -> accesoDatos "Usa"
        sincronizacion -> accesoDatos "Usa"
        inscripciones -> accesoDatos "Usa"
        catequizandos -> accesoDatos "Usa"
        asistencia -> accesoDatos "Usa"
        justificaciones -> accesoDatos "Usa"
        avance -> accesoDatos "Usa"
        sacramental -> accesoDatos "Usa"
        riesgo -> accesoDatos "Usa"
        ciclos -> accesoDatos "Usa"
        accesoDatos -> bd "Lee y escribe" "SQL/TLS"
    }

    views {
        systemContext sigecat "DiagramaContextoC1" "Contexto (C1) de SIGECAT" {
            include *
            include equipoTecnico
            autoLayout tb 150 100
        }

        container sigecat "DiagramaContenedoresC2" "Contenedores (C2) de SIGECAT" {
            include *
            autoLayout tb 220 80
        }

        # Las personas ya aparecen en el C2; aqui solo desordenan el layout.
        component appMovil "DiagramaComponentesC3_Movil" "Componentes (C3) de la aplicación móvil" {
            include *
            exclude "element.type==Person"
            autoLayout lr 150 80
        }

        # La API tiene demasiados componentes para un solo diagrama legible: se divide por área funcional.
        # Todos los modulos usan accesoDatos; esas flechas se omiten en las vistas y lo dice su descripcion.
        # funcionesHttp -> catequizandos se muestra en la vista de gestion.
        component api "DiagramaComponentesC3_ApiOperacion" "Componentes (C3) de la API: operación dominical (003, 004, 005, 007)" {
            include puertaApi funcionesHttp tareas sincronizacion catequizandos asistencia justificaciones avance riesgo accesoDatos bd evidencias
            exclude "* -> accesoDatos"
            exclude "funcionesHttp -> catequizandos"
            autoLayout lr 200 120
        }

        component api "DiagramaComponentesC3_ApiGestion" "Componentes (C3) de la API: acceso, inscripción, aptitud, ciclos y asistente (001, 002, 006, 008)" {
            include puertaApi funcionesHttp tareas seguridad avisos inscripciones catequizandos sacramental ciclos asistente accesoDatos bd proveedorIA
            exclude "* -> accesoDatos"
            autoLayout tb 150 80
        }

        terminology {
            person "Persona"
            softwareSystem "Sistema de software"
            container "Contenedor"
            component "Componente"
            relationship "Relación"
        }

        # Paleta C4 estandar (c4model.com)
        styles {
            element "Person" {
                shape Person
                background "#08427b"
                color "#ffffff"
            }
            element "Software System" {
                background "#1168bd"
                color "#ffffff"
            }
            element "Container" {
                background "#438dd5"
                color "#ffffff"
            }
            element "Component" {
                background "#85bbf0"
                color "#000000"
            }
            element "Externo" {
                background "#999999"
                color "#ffffff"
            }
            element "BaseDatos" {
                shape Cylinder
            }
            element "Movil" {
                shape MobileDevicePortrait
            }
            element "Web" {
                shape WebBrowser
            }
            relationship "Relationship" {
                color "#707070"
            }
            # Aleja la etiqueta del cruce con "Aplica evaluaciones" en la vista de operacion.
            relationship "EtiquetaCercaDelOrigen" {
                position 25
            }
        }
    }

}
