# Family-Feud-Caro-s-version
DUELO FAMILIAR

ABRIR EL JUEGO
Necesitas Node.js 18 o más nuevo (https://nodejs.org). No hay que instalar nada más y no usa internet.

Mac:     abre Terminal, escribe  cd  y un espacio, arrastra esta carpeta a la ventana y presiona Enter.
         Luego escribe  node servidor.js  y presiona Enter.
Windows: doble clic en "Iniciar en Windows.bat".

Si el sistema pregunta si Node puede aceptar conexiones de red, di que sí.
El tablero se abre solo en http://localhost:4321. Pásalo al proyector y presiona
"Activar sonido y pantalla completa".

CELULARES
Todos en el mismo WiFi que la computadora.
Host:    escanea el código "Host". Ve las respuestas, así que no enseñes esa pantalla.
Botones: escanea el código "Botones" y elige equipo A, equipo B o los dos en un mismo celular.
Conviene alargar el bloqueo automático de pantalla en los celulares.

UNA RONDA
1. Siguiente pregunta, léela y toca Mostrar pregunta.
2. Activar botones. El primero que presione se queda con el turno.
3. Toca cada respuesta correcta para destaparla. Si fallan, toca X.
   En el duelo inicial usa "X sin contar".
4. Con tres X, el otro equipo puede robar con una respuesta.
5. Da los puntos de la ronda al equipo que ganó. Si te equivocas, Deshacer.

TECLAS DE RESPALDO EN LA COMPUTADORA
1 a 8 destapan, X marca error, Espacio muestra la pregunta, Q muestra los códigos QR, F pantalla completa.

SI UN CELULAR NO ABRE LA PÁGINA
- Revisa que esté en el mismo WiFi y no en datos móviles.
- Las redes de invitados suelen bloquear la conexión entre aparatos. Usa la red normal,
  o el punto de acceso de un celular con la computadora conectada a él.
- Apaga la VPN de la computadora.

Las preguntas se editan desde el control del host. Los puntos incluidos son inventados, no de una encuesta real.
La partida se guarda sola en partida.json.
Incluye qrcode-generator (MIT, Kazuhiko Arase) y las fuentes Shrikhand y Outfit (SIL OFL 1.1).

SIN LAPTOP: VERSIÓN WEB GRATIS EN RENDER
1. En github.com crea un repositorio privado y sube el CONTENIDO de esta carpeta (servidor.js debe quedar en la raíz).
2. En render.com entra con GitHub: New > Web Service > elige el repositorio.
3. Build Command: npm install     Start Command: node servidor.js     Instance Type: Free
4. En Environment Variables agrega  CLAVE  con una clave tuya de 6 caracteres o más. Despliega.
5. Abre la dirección que te da Render en la tele, tablet o celular conectado al proyector y escribe la clave.
   Host y botones entran con los códigos QR, con WiFi o datos.
El plan gratis se duerme tras 15 minutos sin uso y tarda como un minuto en despertar: ábrelo antes de la fiesta.
Si el servidor se reinicia, el celular del host recupera la partida y las preguntas editadas.
Para que tus preguntas queden fijas, cámbialas en preguntas.json dentro de GitHub.
