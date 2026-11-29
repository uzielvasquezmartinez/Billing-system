# Sistema de Facturación Electrónica Académico — Frontend

Aplicación web tipo SPA (Single Page Application) desarrollada con **HTML5 semántico, CSS3 nativo (variables y tokens) y JavaScript moderno (ES Modules)**, sin frameworks de interfaz y empaquetada con **Vite**.

El frontend está diseñado para desplegarse como sitio estático en **Amazon S3 (Static Website Hosting)** y consumir la API REST del backend ejecutada en **Amazon EC2 (Python Flask + Gunicorn)**, respaldada por una arquitectura híbrida en AWS compuesta por doble **Amazon RDS (Oracle + PostgreSQL)**, **Amazon DynamoDB** (`ListServices` y `BillingEvents`), **Amazon Cognito** (autenticación y emisión de JWT RS256) y **Amazon S3 privado** (almacenamiento de comprobantes PDF y XML con descarga mediante URLs prefirmadas temporales).

---

## Arquitectura de Integración

```text
Navegador del Usuario
   |
   +--> Amazon S3 (Static Website Hosting) -> Frontend SPA compilado (dist/)
   |
   +--> Amazon EC2 (Nginx + Gunicorn + Python Flask) -> API REST (/auth, /servicios, /catalogos, /facturas, /auditoria)
           |
           +--> Amazon Cognito       (Autenticación USER_PASSWORD_AUTH, recuperación de contraseña y JWT RS256/JWKS)
           +--> Amazon RDS Oracle    (Catálogos SAT, clientes, facturas, detalles, impuestos y stored procedures)
           +--> Amazon RDS PostgreSQL(Soporte transaccional/relacional complementario)
           +--> Amazon DynamoDB      (Tabla ListServices con 100 servicios y tabla BillingEvents de auditoría)
           +--> Amazon S3 Privado    (Comprobantes CFDI en PDF y XML servidos mediante Pre-signed URLs)
```

---

## Paleta Oficial y Tipografía

### Paleta de Color

* **Emerald (`#065f46`):** Color institucional primario. Gobierna la barra de navegación superior (en sus tonos `#022c22` y `#064e3b`), la tarjeta lateral de Resumen, las cabeceras de tabla, las acciones principales (`Validar productos`, `Emitir factura`, `Iniciar sesión`, `Crear nueva factura`, `Generar cierre fiscal`) y los bordes estructurales.
* **Mint (`#A7F3D0`):** Color de acento e interactividad. Destaca el módulo activo en la cápsula central de navegación, los botones de acción secundaria (`Agregar servicio`, `Descargar XML`), el importe Total en la tarjeta de Resumen, las etiquetas de SKU en el catálogo y los anillos de foco accesible.
* **Cream (`#FFF8E7`):** Lienzo principal de la aplicación, superficies de contraste y texto claro sobre los paneles oscuros.

### Tipografías Oficiales

* **DM Sans:** Interfaz general, encabezados, etiquetas y lectura de formularios.
* **DM Mono:** Folios fiscales, UUIDs, RFCs, SKUs, códigos postales, claves SAT e importes monetarios.

---

## Módulos de la Interfaz y Flujo Funcional

La aplicación separa estrictamente las rutas públicas (`#login`, `#forgot`) de las rutas privadas autenticadas (`#factura-nueva`, `#catalogo`, `#auditoria`):

1. **Login (`#login`) y Recuperación de Contraseña (`#forgot`):**
   * Acceso institucional mediante `POST /auth/login` (Amazon Cognito) con persistencia segura del JWT y perfil (`id`, `email`, `name`, `role`) en `sessionStorage`.
   * Flujo de recuperación de contraseña en dos pasos conectado a `POST /auth/forgot-password` y `POST /auth/confirm-forgot-password` (código de verificación de 6 dígitos y nueva contraseña).
2. **Factura Nueva (`#factura-nueva`):**
   * Captura de datos fiscales requeridos (`fechaFactura` en modo `readonly`, `rfcEmisor`, `rfcReceptor`, `razonSocial`, `codigoPostal`, `emailReceptor`, `regimenFiscal`, `usoCfdi`, `formaPago` con valor por defecto `'03'`, `metodoPago` con valor por defecto `'PUE'`, `direccion` y `comentarios`).
   * Los 4 selectores SAT se pueblan dinámicamente desde `GET /catalogos/sat`.
   * Buscador de servicios conectado a `GET /servicios?limit=100`. Al elegir un servicio por nombre, se asigna su UUID (`servicioId`) internamente y se completan en modo `readonly` el nombre del servicio, el código `sku` (`SRV-001`..`SRV-100`) y el `precioUnitario`; el usuario únicamente captura la cantidad.
   * Flujo en dos pasos: primero **Validar productos** (`POST /facturas/validar`) para obtener `subtotal`, `impuestos` y `total` autorizados por el servidor, y posteriormente **Emitir factura** (`POST /facturas` seguido de `POST /facturas/{uuid}/emitir`).
3. **Factura Emitida (integrada en `#factura-nueva`):**
   * Presenta el comprobante fiscal timbrado devuelto por el backend (`folio`, `serie`, `uuid`, `estado`, `fechaEmision`, `fechaTimbrado`, `rfcEmisor`, `formaPago`, `metodoPago`, `receptor`, `conceptos[]`, `subtotal`, `impuestos`, `total` y `comentarios`).
   * Exportación de representación impresa en PDF y archivo tributario XML mediante `GET /facturas/{uuid}/exportar?formato=pdf|xml`, abriendo la URL prefirmada temporal de Amazon S3.
   * Cancelación auditada mediante modal con motivo obligatorio (5 a 300 caracteres) conectado a `POST /facturas/{uuid}/cancelar`, actualizando el estado visible a `CANCELADA`.
4. **Catálogo (`#catalogo`):**
   * Listado paginado y buscador reactivo conectado a `GET /servicios?q=&page=&limit=12`.
   * Panel lateral de detalle conectado a `GET /servicios/{uuid}`, que despliega los SKUs asociados y 5 acordeones dinámicos (`secciones[]`) con las 50 características del servicio almacenadas en DynamoDB.
5. **Auditoría (`#auditoria`):**
   * Consulta paginada de la bitácora de eventos (`GET /auditoria/bitacora`) con fecha/hora, acción, usuario, UUID de factura, descripción e IP de origen.
   * Panel de generación de cierres fiscales por rango de fechas conectado a `POST /auditoria/cierres`.

---

## Matriz de Control de Acceso por Rol (RBAC)

El frontend lee `user.role` devuelto por `POST /auth/login`, lo muestra junto al correo en la barra superior y en el modal de cierre de sesión, y adapta rutas, pestañas y acciones disponibles:

| Rol | Ruta inicial | Vistas habilitadas | Crear / validar / emitir factura | Exportar PDF / XML | Cancelar factura | Consultar catálogo | Consultar bitácora | Generar cierre fiscal |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ADMIN_ACADEMICO` | `#factura-nueva` | `Factura nueva`, `Catálogo`, `Auditoría` | Habilitado | Habilitado | Habilitado | Habilitado | Habilitado | Habilitado |
| `FACTURADOR` | `#factura-nueva` | `Factura nueva`, `Catálogo` | Habilitado | Habilitado | Oculto | Habilitado | Oculto | Oculto |
| `AUDITOR` | `#catalogo` | `Catálogo`, `Auditoría` | Oculto / bloqueado | No aplica | No aplica | Habilitado | Habilitado | Oculto |

---

## Reglas de Negocio, Identificadores UUID y Precisión Decimal

1. **Identificadores UUID de extremo a extremo:**
   * Los servicios utilizan su UUID `id` (`servicioId`) en la consulta de detalle (`GET /servicios/{uuid}`) y en los payloads de `POST /facturas/validar` y `POST /facturas` (`{ servicioId, cantidad }`), mientras el código legible `sku` (`SRV-001`..`SRV-100`) se muestra en la interfaz en modo `readonly` para referencia del usuario.
   * Todas las operaciones sobre comprobantes operan por UUID: consulta (`GET /facturas/{uuid}`), timbrado (`POST /facturas/{uuid}/emitir`), exportación (`GET /facturas/{uuid}/exportar`) y cancelación (`POST /facturas/{uuid}/cancelar`).
2. **Soporte exacto de centavos y decimales:**
   * No se aplican conversiones a entero (`parseInt`, `Math.floor`, `Math.round`) sobre precios, cantidades, subtotales, impuestos o totales.
   * Los renglones de productos aceptan cantidades decimales con precisión de dos decimales (`step="0.01"`, `min="0.01"`), normalizadas mediante `toTwoDecimals()` en [js/utils/money.js](js/utils/money.js).
   * Todos los importes monetarios se formatean en moneda nacional (`MXN`) exactamente a 2 decimales con `Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })`.
3. **Autoridad de cálculo en el servidor:**
   * El cliente calcula un subtotal preliminar mientras se editan cantidades, pero los valores oficiales de `subtotal`, `impuestos` (IVA) y `total` provienen exclusivamente del backend. Si se modifica cualquier renglón, la UI invalida la validación (`—`) hasta que se ejecute nuevamente `POST /facturas/validar`.
4. **Rechazo consolidado en validación (HTTP 422):**
   * Si el backend rechaza uno o más renglones en `POST /facturas/validar`, la interfaz muestra un banner superior con `role="alert"` y marca en rojo todos los renglones reportados en `errores[{ renglon, sku, mensaje }]` (base 1).
5. **Mínimo un renglón:**
   * La tabla de productos conserva siempre al menos una fila; el botón de eliminación se deshabilita cuando solo existe un renglón.

---

## Estructura del Proyecto

```text
.
├── index.html                        # App Shell SPA (CSP, carga de CSS y /js/main.js)
├── package.json                      # Scripts de Vite (dev, build, preview) y dependencias
├── .gitignore                        # Excluye node_modules, dist y archivos .env del repositorio
├── PRODUCT.md                        # Definición de producto, contexto operativo y principios
├── README.md                         # Documentación técnica del repositorio
├── css/
│   ├── variables.css                 # Tokens de paleta (Emerald, Mint, Cream), radios y sombras
│   ├── base.css                      # Reset, carga de DM Sans / DM Mono y reglas de accesibilidad
│   ├── layout.css                    # Rejillas responsive, barra encapsulada, badges RBAC y modales
│   └── components.css                # Formularios, buscador, tablas dinámicas, alertas y acordeones
├── public/
│   ├── favicon.svg                   # Icono institucional SVG
│   └── views/                        # Plantillas HTML modulares servidas en /views/*.html
│       ├── navbar.html               # Barra superior encapsulada, rol/usuario y modal de salida
│       ├── login.html                # Pantalla de acceso institucional
│       ├── forgot.html               # Flujo de recuperación de contraseña en 2 pasos
│       ├── factura-nueva.html        # Captura fiscal, buscador de servicios, comprobante emitido y cancelación
│       ├── factura-emitida.html      # Plantilla histórica conservada (flujo integrado en factura-nueva.html)
│       ├── catalogo.html             # Buscador, tabla paginada y acordeones de detalle del servicio
│       └── auditoria.html            # Consulta de bitácora y generación de cierre fiscal
├── js/
│   ├── main.js                       # Punto de entrada y registro de rutas públicas y privadas (RBAC)
│   ├── config.js                     # Lectura de VITE_API_BASE_URL, constantes de Cognito y timeouts
│   ├── api/
│   │   ├── client.js                 # Cliente fetch con AbortController, Bearer JWT y manejo de 401
│   │   ├── facturas.js               # validarProductos, crearFactura, consultarFactura, emitirFactura, cancelarFactura, exportarFactura
│   │   ├── servicios.js              # getServicios, getServicioById, getCatalogosSat
│   │   └── auditoria.js              # getBitacora, generarCierreFiscal
│   ├── auth/
│   │   └── session.js                # Gestión de JWT/perfil en sessionStorage, expiración y rol activo
│   ├── state/
│   │   └── factura-store.js          # Store reactivo del formulario y partidas de facturación
│   ├── ui/
│   │   ├── view-loader.js            # Cargador asíncrono con caché de plantillas desde /views/*.html
│   │   ├── navbar.js                 # Enrutador por hash, guardias de sesión/RBAC y modal de cierre
│   │   ├── login-form.js             # Controlador del formulario de inicio de sesión
│   │   ├── forgot-form.js            # Controlador de recuperación de contraseña en 2 pasos
│   │   ├── form.js                   # Controlador de campos fiscales y poblado de catálogos SAT
│   │   ├── items-table.js            # Buscador del catálogo y tabla de partidas (SKU readonly, cantidad decimal)
│   │   ├── summary.js                # Resumen lateral y orquestación Validar -> Crear -> Emitir
│   │   ├── emitted.js                # Comprobante timbrado dinámico, exportación PDF/XML y cancelación
│   │   ├── catalog.js                # Catálogo paginado y renderizado dinámico de 50 características
│   │   ├── auditoria.js              # Bitácora de auditoría y generación de cierres fiscales
│   │   └── alerts.js                 # Gestor de alertas accesibles (role="alert", aria-live="assertive")
│   └── utils/
│       ├── money.js                  # formatMoney (MXN 2 decimales) y toTwoDecimals()
│       └── validators.js             # Validaciones de correo, contraseña, RFC SAT, CP, razón social y UUID/SKU
└── src/
    └── assets/                       # Referencias visuales y documentación de diseño
```

---

## Seguridad Frontend (OWASP)

* **Content-Security-Policy (CSP):** Definida en [index.html](file:///Users/uzielabraham/FrontBilling/Billing-system/index.html) para restringir la ejecución de scripts (`'self'`), fuentes, estilos, imágenes y orígenes autorizados en `connect-src` (API backend y `https://*.s3.amazonaws.com` para descargas).
* **Autenticación Bearer JWT y gestión de sesión:** El token JWT (RS256 de Amazon Cognito) y el perfil del usuario se almacenan exclusivamente en `sessionStorage` mediante bloques protegidos `try/catch` en [js/auth/session.js](file:///Users/uzielabraham/FrontBilling/Billing-system/js/auth/session.js), verificando el claim `exp` antes de permitir rutas o peticiones privadas.
* **Control preventivo y manejo de HTTP `401` / `403`:**
  * [js/api/client.js](file:///Users/uzielabraham/FrontBilling/Billing-system/js/api/client.js) inyecta `Authorization: Bearer <token>` únicamente en rutas protegidas y bloquea cualquier petición sin token válido antes de enviarla a la red.
  * Ante una respuesta HTTP `401` en una ruta protegida, limpia por completo `sessionStorage`, registra el aviso de sesión expirada y redirige a `#login`.
  * Ante respuestas `403` o restricciones RBAC, las vistas y acciones no autorizadas se ocultan/bloquean en la interfaz y se notifica el mensaje controlado del servidor.
* **Prevención de XSS y manipulación de DOM:** Todos los datos provenientes del backend (catálogo, catálogos SAT, comprobante emitido, errores de validación y bitácora) se insertan únicamente mediante `textContent` y creación explícita de nodos DOM (`document.createElement`), sin usar `innerHTML` con datos externos.
* **Validación estricta de entradas y timeouts diferenciados:** [js/utils/validators.js](file:///Users/uzielabraham/FrontBilling/Billing-system/js/utils/validators.js) valida formato de correo, contraseña, RFC SAT (12–13 caracteres), código postal de 5 dígitos, razón social, dirección y UUID/SKU. El cliente HTTP aplica `AbortController` con `30000 ms` para operaciones estándar y `45000 ms` para `POST /facturas` y `POST /facturas/{uuid}/emitir`.
* **Configuración sin secretos:** Toda configuración de entorno se gestiona mediante `import.meta.env.VITE_API_BASE_URL` sin almacenar credenciales ni llaves privadas en el código cliente.

---

## Ejecución Local y Despliegue en Amazon S3 con Vite

### 1. Instalación de dependencias

```bash
npm install
```

### 2. Creación del archivo `.env` local

Los archivos `.env` no deben formar parte del repositorio (están excluidos en `.gitignore`). Antes de ejecutar o compilar el proyecto, crea un archivo `.env` en la raíz con la URL e IP pública o local de tu backend:

```env
VITE_API_BASE_URL=http://<IP_O_DOMINIO_BACKEND>:<PUERTO>
```

Ejemplos según entorno:
* **Desarrollo local:** `VITE_API_BASE_URL=http://127.0.0.1:5001`
* **Producción (EC2):** `VITE_API_BASE_URL=http://<IP_PUBLICA_EC2>:<PUERTO>`

> Verifica que el origen configurado en `VITE_API_BASE_URL` esté permitido en la directiva `connect-src` de `index.html` y en `CORS_ALLOWED_ORIGINS` del backend.

### 3. Servidor de desarrollo local

```bash
npm run dev
```

### 4. Compilación para producción y despliegue en Amazon S3

Genera los archivos estáticos optimizados en la carpeta `dist/`:

```bash
npm run build
```

Sincroniza exclusivamente el contenido compilado de `dist/` hacia tu bucket de **Amazon S3 Static Website Hosting**:

```bash
aws s3 sync dist/ s3://<TU_BUCKET>/ --delete
```
