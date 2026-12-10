# Calcetines — emparejador de calcetines

App Android que, a partir de una foto de calcetines desparejados, rodea cada pareja con el mismo color y un número. Los calcetines sin pareja salen en gris con una ✕.

![Ejemplo](docs/ejemplo.jpg)

## Descargar la app

Cada vez que se sube un cambio a `main`, GitHub compila el APK solo. Lo encontrarás en la sección **Releases** de este repositorio. Descarga el `.apk` desde el móvil e instálalo; si Android lo pide, permite instalar apps de ese origen.

## Cómo hacer la foto

- Calcetines **extendidos** por el suelo. Pueden tocarse, pero que no se monten unos encima de otros.
- **Fondo liso**: suelo, manta o sábana.
- **Desde arriba**, con todos dentro y buena luz.

## Qué hace

- Hace la foto con la cámara o la coge de la galería. Todo se procesa en el móvil, sin conexión (unos 10-25 s; la primera vez algo más porque carga los modelos).
- **SlimSAM** (modelo de segmentación) recorta cada calcetín por separado, aunque estén arrugados o se toquen.
- **Dónde hay calcetines**: además del color, se usa el propio mapa de SlimSAM: cada zona de la foto se compara con lo que tiene alrededor. El suelo se parece a su entorno y un calcetín no, así que encuentra calcetines blancos sobre baldosa clara y no se confunde con las juntas de las baldosas o de las tablas.
- **Calcetines sobre una mesa o una cama** que no llena la foto: la app busca la superficie (el color que forma la mancha más grande en el centro de la foto y su contorno) y solo busca calcetines encima de ella o colgando por el canto. El suelo que asoma alrededor de la mesa ya no se toma por un calcetín, y un calcetín del color del suelo (gris sobre una mesa clara) ya no se pierde.
- **Calcetines de dos colores** (pie azul y caña blanca, puntera de otro color): se quedan en una sola pieza. Una máscara solo se divide en dos si cada parte tiene tamaño de calcetín y no tiene forma de un solo calcetín extendido.
- **Calcetines completos**: SlimSAM suele preferir el cuerpo del calcetín y dejar fuera la puntera o el talón de otro color. Si también recortó el calcetín entero, o la puntera sola pegada a él, se le añade. Un calcetín grande (de adulto entre calcetines de niño) que sale en dos mitades del mismo color se une si SlimSAM también lo vio entero y tiene forma de un solo calcetín.
- **Trozos de mesa o de suelo**: se quitan las máscaras que, en el mapa de SlimSAM, se parecen mucho al fondo de otra parte de la foto. Antes podían emparejarse entre sí y salir como parejas falsas.
- **DINOv2** (modelo de visión) saca la huella de cada trozo del dibujo del calcetín. Para comparar dos calcetines se mira, frente al resto de calcetines de la foto, el 25 % de trozos que mejor encajan (logos, rayas, tramas) y qué parte del calcetín entero encaja. Así cuenta el dibujo y no la forma con la que ha caído, y dos calcetines que solo comparten un detalle (el mismo logo o la misma puntera) no salen parecidos.
- **Diferencias generales**: al parecido de DINOv2 se le resta cuando los calcetines se diferencian a simple vista: colores que uno tiene y el otro no (un gris liso frente a uno gris con franjas rojas) y distinta cantidad de dibujo (liso frente a rombos, rayas o tramas). Dentro de la misma foto también cuenta el tamaño: un calcetín liso negro de niño y uno de adulto no se emparejan.
- Dos calcetines son pareja si cada uno es el más parecido del otro y el parecido supera el umbral.
- Si Android cierra la app mientras la cámara está abierta (pasa por falta de memoria), al volver la foto se recupera y se analiza igualmente. Si el análisis se queda sin memoria, la app se vuelve a abrir y lo avisa. Si no hay ninguno claro, se quedan sin pareja (**✕**); las parejas justas llevan **?**.
- Si el motor de IA no puede arrancar, la app usa el motor básico anterior (colores y formas) y lo indica.
- **Cajón de desparejados**: al pulsar **Hecho**, los calcetines que se quedan sin pareja se guardan en el móvil (miniatura y huella). En las fotos siguientes se comparan también con los del cajón y, si aparece su pareja, se marca con la etiqueta «cajón» y una tarjeta con la miniatura del guardado. Al confirmar, salen del cajón. Desde la pantalla del cajón se les puede poner nombre o borrarlos: uno a uno, varios a la vez (**Seleccionar** o mantener pulsada una ficha) o todos con **Vaciar cajón**, por ejemplo si les has encontrado pareja sin la app.
- **Parejas conocidas**: al pulsar **Hecho**, cada pareja confirmada se recuerda en el móvil (miniatura y huella de uno de los dos calcetines). Si más adelante un calcetín de una pareja conocida sale solo en una foto, la app lo reconoce, enseña de cuál es y avisa de que falta el otro; si va al cajón, hereda el nombre. Una pareja que ya se conocía no se duplica: suma una vista. Desde la pantalla **Parejas conocidas** se les puede poner nombre o borrarlas. Las parejas conocidas solo sirven para reconocer: no cambian qué calcetines de la foto se emparejan.
- **Revisar dudosas**: las parejas justas (con **?**) se revisan una a una con los dos calcetines lado a lado: **Sí, son pareja**, **No lo son** o **No lo sé**. Una pareja rechazada no se vuelve a proponer en esa foto, y lo que decidas cuenta para el ajuste del umbral.
- **Casos de prueba**: al pulsar **Hecho** se puede marcar «Guardar la foto como caso de prueba». La foto entera y las parejas dadas por buenas se guardan para medir el acierto del motor con fotos reales (ver «Banco de pruebas con fotos reales»).
- **Aprende de tus correcciones**: cada vez que pulsas **Hecho** se guardan las parejas confirmadas (con tus correcciones). A partir de 4 parejas confirmadas, la app ajusta el umbral de parecido al que mejor habría acertado con tus calcetines; una pareja falsa cuenta doble que una que no vio. Cuando cambia la forma de medir el parecido, el ajuste vuelve a empezar (las fotos anteriores tienen otra escala), pero en la pantalla de inicio aparece **Volver a aprender con mis fotos**: vuelve a analizar con el motor nuevo las fotos guardadas (por orden de fecha, con el cajón que había en cada una) y recupera el ajuste con las parejas que ya habías confirmado, sin hacer fotos nuevas. Tarda unos 40 s por foto y mantiene la pantalla encendida mientras tanto.
- **Exportar datos para mejorar**: genera un JSON con las fotos guardadas, las parejas confirmadas y el cajón, para compartirlo y ajustar el motor con fotos reales.
- **Exigencia** (Estricta / Normal / Flexible): cuánto se tienen que parecer dos calcetines para emparejarlos.
- **Corregir**: toca un calcetín y luego su pareja; o selecciónalo y pulsa **Separar**.
- Toca un calcetín para ver solo su pareja. Zoom con pellizco o doble toque.
- Compartir la imagen con el resultado.
- Avisa cuando hay una versión nueva en Releases y la instala desde la propia app.

## Estructura

- `app/src/main/assets/motor-ia.js`: el motor con IA (SlimSAM + DINOv2 con onnxruntime-web).
- `app/src/main/assets/emparejador.js`: el motor básico (separa suelo y objetos; también es el respaldo).
- Los modelos (`assets/modelos/`) y onnxruntime-web (`assets/ort/`) no están en el repositorio: el flujo de compilación los descarga y comprueba su huella SHA-256.
- `app/src/main/assets/index.html`: la interfaz.
- `app/src/main/java/es/pablo/calcetines/MainActivity.java`: la ventana Android (cámara, galería, compartir y actualizaciones).
- `.github/workflows/compilar-apk.yml`: compila y publica el APK.
- `herramientas/`: bancos de pruebas (fotos reales y sintéticas).
- `prototipo-python/`: el prototipo original en Python/OpenCV.

## Banco de pruebas con fotos reales (motor con IA)

Mide cuántas parejas acierta el motor con IA en fotos de verdad, con los mismos modelos que lleva el APK.

1. En la app, al pulsar **Hecho**, marca «Guardar la foto como caso de prueba» (solo si cada calcetín está bien rodeado y las parejas son las correctas).
2. En la pantalla de inicio, pulsa **Exportar datos para mejorar** y guarda el archivo `.json`.
3. Importa los casos y pasa el banco:

```
node herramientas/importar-casos.js calcetines-datos-AAAA-MM-DD.json --todas
npm install --no-save playwright
node herramientas/banco-reales.js --barrido
```

Sin `--todas` solo se importan las fotos marcadas como caso de prueba. Con `--todas` entran también las demás fotos en las que pulsaste **Hecho** (la app guarda de todas la foto reducida, dónde estaba cada calcetín y las parejas con las que te quedaste), y las parejas que la app propuso y deshiciste se apuntan para ver si se repiten.

`banco-reales.js` abre la app en Chrome sin ventana, analiza cada foto y compara las parejas con las guardadas. Necesita los modelos en `app/src/main/assets/modelos/` y onnxruntime-web en `app/src/main/assets/ort/` (los pasos están en el flujo de compilación). Con `--barrido` enseña los aciertos y fallos con cada umbral.

**El cajón también se mide.** Cada caso apunta qué calcetines había en el cajón y de qué foto salieron. El banco analiza las fotos por orden de fecha y toma cada calcetín del cajón de la foto en la que entró, con la huella guardada igual que en el móvil, así que mide también las parejas con el cajón (en el uso normal son la mayoría: en las fotos exportadas hasta diciembre de 2026, 23 de las 27 parejas confirmadas). Con `--sin-cajon` mide solo las parejas dentro de cada foto. No usa las parejas conocidas.

Los casos se guardan en `herramientas/casos-reales/`, que **no se sube** al repositorio (son fotos de tu casa y el repositorio es público). Si se suben, el flujo de compilación pasa el banco con ellos en cada versión.

El flujo de compilación pasa siempre el banco con unos casos sintéticos de control (`herramientas/casos-control.py`), para comprobar que el motor arranca y empareja de principio a fin. Son dibujos planos, no fotos: el motor acierta 32 de sus 36 parejas, sin ninguna falsa, y el paso avisa si baja de 28. El resultado sale en el resumen de la ejecución y no impide publicar.

## Banco de escenas con calcetines reales

`herramientas/escenas.py` monta fotos de prueba con recortes de calcetines de verdad (una carpeta por pareja, con fondo negro) sobre suelos de madera, sábana, baldosa o alfombra, con sombras, luz desigual, calcetines que se tocan o se montan y muchos blancos u oscuros parecidos. Con `--mesa`, los calcetines van sobre una mesa que no llena la foto, con otro suelo alrededor, y alguno cuelga por el canto. Guarda también el mapa de qué píxel es de qué calcetín, y `herramientas/evaluar-escenas.js` mide, con los mismos modelos que el APK, el recorte (calcetines perdidos, unidos, partidos, a medias o suelo tomado por calcetín) y las parejas:

```
pip install opencv-python numpy
python herramientas/escenas.py --recortes <carpeta de recortes> --n 16 --semilla 1 -o herramientas/escenas
python herramientas/escenas.py --recortes <carpeta de recortes> --n 16 --semilla 2 --mesa -o herramientas/mesas
npm install --no-save playwright
node herramientas/evaluar-escenas.js herramientas/escenas
```

Los recortes no están en el repositorio. Con 64 escenas (910 calcetines, 421 parejas; cada calcetín de una pareja fotografiado por separado, así que son más difíciles que una foto real), la versión 1.0.10 frente a la 1.0.9:

| | 1.0.9 | 1.0.10 |
|---|---|---|
| Calcetines perdidos | 113 | 6 |
| Calcetines partidos | 22 | 3 |
| Calcetines unidos | 3 | 2 |
| Parejas acertadas (umbral por defecto) | 120 | 222 |
| Parejas falsas (umbral por defecto) | 0 | 0 |
| Parejas acertadas con 3 falsas como mucho (mejor umbral) | 165 | 245 |

Casi todos los perdidos de la 1.0.9 eran calcetines claros sobre baldosa clara o con juntas marcadas.

Con calcetines sobre una mesa (16 escenas `--mesa`, 246 calcetines, 113 parejas) y en las 24 escenas normales, la versión 1.0.11 frente a la siguiente (superficie, calcetines completos y trozos de fondo):

| | Mesa 1.0.11 | Mesa nueva | Suelo 1.0.11 | Suelo nueva |
|---|---|---|---|---|
| Trozos de mesa o suelo tomados por calcetín | 184 | 4 | 0 | 0 |
| Calcetines perdidos | 24 | 11 | 4 | 4 |
| Parejas acertadas (umbral por defecto) | 55 | 52 | 65 | 63 |
| Parejas falsas (umbral por defecto) | 43 | 0 | 2 | 2 |
| Segundos por foto (en el PC) | 32,8 | 19,0 | 16,0 | 16,1 |

Las parejas falsas de la 1.0.11 sobre mesa eran trozos de suelo emparejados entre sí. En las escenas los recortes de calcetín ya son completos (casi no hay punteras de otro color), así que la mejora en calcetines a medias se ha comprobado con una foto real: de 21 detectados (uno era suelo, uno estaba partido en dos y faltaba uno; 8 sin puntera o talón) a los 20 calcetines, 18 enteros.

## Banco de pruebas (motor básico)

Para medir el acierto del motor básico con fotos sintéticas:

```
pip install opencv-python numpy
python herramientas/preparar_banco.py
node herramientas/banco-pruebas.js
```

Genera fotos sintéticas (fondo de madera y sábana beige) con parejas conocidas y un calcetín huérfano, y comprueba cuántas parejas acierta. El motor con IA se ha ajustado con fotos reales.

Para la penalización por colores y dibujo del motor con IA (no necesita los modelos):

```
node herramientas/prueba-diferencias.js
```

Las sesiones exportadas guardan esa penalización (`P`) junto al parecido (`S`) para poder reajustarla con fotos reales.

## Actualizaciones

La app comprueba al abrirse si hay una versión nueva en Releases. Para que funcione, el repositorio tiene que ser público.

La clave de firma (`app/calcetines.jks`) está en el repositorio para que cada versión se pueda instalar encima de la anterior.

## Modelos y licencias

- SlimSAM (`Xenova/slimsam-77-uniform`), derivado de Segment Anything (Apache 2.0).
- DINOv2 small (`Xenova/dinov2-small`), de Meta (Apache 2.0).
- onnxruntime-web, de Microsoft (MIT).
