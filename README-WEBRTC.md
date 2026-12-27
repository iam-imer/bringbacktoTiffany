# Videollamada del dashboard

## Probar en esta computadora

1. Abre la carpeta `anni-espanol-dashboard` en Visual Studio Code.
2. En la terminal integrada, ejecuta `npm start`.
3. Abre `http://localhost:8787` en dos ventanas o dispositivos conectados a la misma red.
4. En una ventana, pulsa **Crear sala** y comparte el código de 10 caracteres. En la otra, escríbelo y pulsa **Unirse**.
5. Cada participante activa cámara y micrófono desde su panel y acepta los permisos del navegador.

El proyecto sirve la página y la señalización desde el mismo servidor. No abras la página con `file://`. El modo Live Preview puede seguir usándose para el contenido, pero para llamadas locales debe apuntar al servidor Node en `localhost:8787`.

## Conectar desde otra ubicación

El servidor local solo es alcanzable desde la misma computadora o red. Para una clase entre países, despliega esta carpeta como un servicio Node accesible desde internet que mantenga conexiones HTTP y use HTTPS. El host debe ejecutar `npm start` o `node server.js`, respetar `process.env.PORT` y exponer la carpeta estática junto a `/api/*`. En una instalación HTTPS, la configuración del navegador usa el mismo dominio automáticamente.

La conexión intenta primero con STUN. Algunas redes, VPN y firewalls requieren TURN para retransmitir el audio y el video. El servidor acepta una lista JSON de servidores ICE en `ANNI_ICE_SERVERS_JSON`, por ejemplo:

```json
[{"urls":"stun:stun.example.net:3478"},{"urls":"turn:turn.example.net:3478?transport=udp","username":"credencial-temporal","credential":"secreto-temporal"}]
```

Configura esos datos como variables de entorno del servicio de despliegue. Para un uso real, usa credenciales TURN temporales emitidas por tu proveedor; cualquier credencial enviada al navegador puede ser vista por quien participa. Nunca publiques una clave privada de proveedor en el repositorio.

## Alcance actual

- El código de sala aleatorio funciona como invitación; compártelo solo con la persona indicada.
- Las salas y los mensajes de señalización se guardan en memoria. Si el servicio se reinicia, hay que crear otra sala.
- Cada sala admite dos participantes. No hay cuentas ni grabación.
- Para uso público sostenido, conviene añadir límites de solicitudes y protección contra abuso al servicio de señalización.
