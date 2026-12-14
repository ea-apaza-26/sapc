# SAPC · Sistema Web de Auto-pedido y Comandera Automatizada para Pollería

Aplicativo web y móvil (instalable) para la pollería **La Brasa**.

- **Comensal (celular):** escanea el QR de su mesa (`carta.html?mesa=4`) o pide delivery desde la web. Carta por categorías, personalización (parte, guarnición, hasta 3 cremas, nota), mi pedido, confirmación y seguimiento en tiempo real.
- **Recepción (tablet o computadora):** `caja.html` con login de cajero y administrador, tablero de pedidos en vivo ordenado por N.º de mesa, alerta sonora, ticket de cocina de 80 mm, gestor de estados (en cocina, listo, entregado), mantenimiento de carta y códigos QR de las mesas.

## Tecnologías
HTML, CSS y JavaScript (sin instalar dependencias) · Firebase Firestore (tiempo real) · Firebase Authentication · GitHub Pages · PWA instalable.

## Estructura
```
index.html          Inicio: delivery o "estoy en el local"
carta.html          App del comensal
caja.html           Panel de recepción
css/estilos.css     Diseño La Brasa
js/config.js        ← aquí se pegan los datos de Firebase
js/datos.js         Conexión con Firebase (o modo demo)
js/comun.js         Funciones compartidas y carta inicial
js/carta.js         Lógica del comensal
js/caja.js          Lógica de la caja
firestore.rules     Reglas de seguridad de la base de datos
manifest.webmanifest, sw.js, iconos/   App instalable en el celular
```

## Modo demo
Mientras `js/config.js` diga `PEGA_AQUI`, la app funciona sin Firebase: guarda todo en el navegador.
Usuarios de prueba: `admin@labrasa.pe` / `admin123` y `caja@labrasa.pe` / `caja123`.

## Equipo
Eliana Yamilet Sinram Apaza Quea · Franz Jhosep Sucapuca Condori · Juan Pablo Raziel Zuñiga Mestas · Marco Antonio Rene Quispe Mamani
