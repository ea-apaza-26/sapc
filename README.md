# SAPC — Sistema de Auto-pedido y Comandera Automatizada

Aplicación web y móvil para pollerías que permite al cliente hacer su pedido desde el celular (en mesa o delivery) y lo envía al instante a la recepción y a la cocina, sin comandas en papel ni errores de transcripción.

**Demo en vivo:** https://ea-apaza-26.github.io/sapc/
**Negocio de referencia:** Pollería *La Brasa*

---

## Funcionalidades

### Módulo del comensal
| ID | Funcionalidad | Descripción |
|----|---------------|-------------|
| 1.1 | Bienvenida | Elección entre pedido en mesa (por código QR) o delivery |
| 1.2 | Carta digital | Productos organizados por categorías: Pollos, Combos y Bebidas |
| 1.3 | Personalización | Parte del pollo, guarnición, hasta 3 cremas y notas para cocina |
| 1.4 | Mi pedido | Carrito con cantidades editables, subtotales y total |
| 1.5 | Confirmación | Resumen, pago simulado y seguimiento del pedido en tiempo real |
| — | Tiempo estimado | Hora aproximada de salida a reparto en pedidos delivery |

### Módulo de recepción
| ID | Funcionalidad | Descripción |
|----|---------------|-------------|
| 2.1 | Inicio de sesión | Acceso restringido para cajeros y administradores |
| 2.2 | Panel de pedidos | Tablero en vivo ordenado por número de mesa |
| 2.3 | Gestor de estados | Nuevo → En cocina → Listo → Entregado |
| 2.4 | Mantenimiento de carta | Alta y edición de platos, precios, fotos y disponibilidad |
| — | Mesas y QR | Generación e impresión de códigos QR por mesa |

### Integraciones
| ID | Funcionalidad | Descripción |
|----|---------------|-------------|
| 3.1 | Alerta sonora | Aviso audible al ingresar un pedido nuevo |
| 3.2 | Ticket de cocina | Impresión del ticket en formato de 80 mm al enviar el pedido a cocina |

---

## Arquitectura

```
 Comensal (celular)                         Recepción (PC / tablet)
 carta.html ──┐                         ┌── caja.html
              │   Cloud Firestore       │
              ├──►  (tiempo real)  ◄────┤
              │   Firebase Auth         │
              └─────────────────────────┘── Ticketera 80 mm
```

- **Frontend:** HTML5, CSS3 y JavaScript (módulos ES), sin dependencias que instalar.
- **Base de datos:** Cloud Firestore con escucha en tiempo real (latencia menor a 5 s).
- **Autenticación:** Firebase Authentication (correo y contraseña) con roles.
- **Hosting:** GitHub Pages.
- **Móvil:** Progressive Web App (PWA) instalable en Android e iOS.

---

## Estructura del proyecto

```
├── index.html             Pantalla de bienvenida
├── carta.html             Aplicación del comensal
├── caja.html              Panel de recepción
├── css/
│   └── estilos.css        Estilos e identidad visual
├── js/
│   ├── config.js          Configuración de Firebase y del negocio
│   ├── datos.js           Capa de acceso a datos
│   ├── comun.js           Utilidades y carta inicial
│   ├── carta.js           Lógica del comensal
│   └── caja.js            Lógica de recepción
├── iconos/                Íconos de la aplicación
├── manifest.webmanifest   Manifiesto PWA
├── sw.js                  Service worker
└── firestore.rules        Reglas de seguridad de la base de datos
```

---

## Modelo de datos (Firestore)

| Colección | Contenido |
|-----------|-----------|
| `productos` | Carta: nombre, precio, categoría, foto, opciones y disponibilidad |
| `pedidos` | Pedidos con ítems, tipo (mesa/delivery), estado y horas de cada etapa |
| `usuarios` | Rol de cada miembro del personal (`admin` o `cajero`) |
| `contadores` | Numeración correlativa de pedidos |

---

## Instalación y configuración

1. Crear un proyecto en [Firebase](https://console.firebase.google.com) con **Cloud Firestore** y **Authentication** (correo/contraseña).
2. Publicar el contenido de `firestore.rules` en la pestaña *Reglas* de Firestore.
3. Registrar una app web y copiar sus credenciales en `js/config.js`.
4. Crear los usuarios del personal y asignar su rol en la colección `usuarios`.
5. Publicar el repositorio con GitHub Pages y agregar el dominio en *Authentication → Dominios autorizados*.

El detalle paso a paso se encuentra en los manuales de instalación, configuración y uso del proyecto.

---

## Seguridad

- La carta es de lectura pública; solo el administrador puede modificarla.
- Cada cliente ve únicamente su propio pedido; el listado completo y los cambios de estado son exclusivos del personal autenticado.
- Ningún usuario puede eliminar pedidos desde la aplicación.
- Los pagos son simulados; el sistema no procesa transacciones reales.

---

## Alcance

Proyecto académico. Los pagos en línea, la gestión de inventario y los reportes de ventas quedan fuera del alcance de esta versión.
