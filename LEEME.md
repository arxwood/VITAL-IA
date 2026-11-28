# VITALIA 1.4.1

Acompañamiento diario de hábitos saludables. Funciona como aplicación web instalable (PWA) y como app de Android (APK), con el mismo código: HTML, CSS y JavaScript propios, sin inteligencia artificial externa.

## App para Android (APK)

GitHub compila el APK por ti cada vez que subes cambios; no necesitas Android Studio.

**1. Sube los archivos al repositorio.** Sube todo el contenido de esta carpeta, incluida la carpeta `.github` (en algunos sistemas aparece oculta). Si no logras subirla, en GitHub usa *Add file → Create new file*, escribe como nombre `.github/workflows/android.yml` y pega el contenido de ese archivo.

**2. Agrega la llave de firma (solo una vez).** Abre `SECRETOS-PARA-GITHUB.txt`, que viene aparte, en el ZIP de la llave. En GitHub ve a *Settings → Secrets and variables → Actions → New repository secret* y crea los dos secretos que indica el archivo. La llave nunca se sube al repositorio.

**3. Espera la compilación.** En la pestaña *Actions* verás «APK Android» en curso (tarda de 5 a 10 minutos). Si termina en verde, el APK queda en *Releases*. Si termina en rojo, abre el paso que falló y copia el mensaje.

**4. Instálalo en el celular.** Abre en el celular `https://github.com/TU-USUARIO/vitalia/releases/latest` y descarga `vitalia.apk`. Android te pedirá permitir instalar apps desde el navegador; si Play Protect advierte que la app no es conocida, elige *Instalar de todas formas*. Para actualizar, repite este paso: se instala encima y tus datos se conservan.

**5. Configúrala.** Si ya usabas la PWA, descarga allí un respaldo (*Perfil → Respaldo*) e impórtalo en la app, porque cada una guarda sus datos por separado. Después, en *Perfil → Recordatorios*, enciende *Avisos en el teléfono* y toca *Permitir* en *Avisos a la hora exacta*.

**Consejo:** algunos teléfonos (Xiaomi, Huawei, Samsung, Oppo) cierran las apps en segundo plano para ahorrar batería y pueden retrasar los avisos. En *Ajustes → Batería*, deja a VITALIA *sin restricciones*.

## Cómo usarla

**Para probarla ya:** abre `vitalia-portable.html` con doble clic. Funciona en cualquier navegador moderno, pero así no se instala como app ni funciona sin conexión.

**Para instalarla en el celular o el computador:** publica esta carpeta en un servidor con HTTPS. Opciones gratuitas: GitHub Pages, Netlify o Cloudflare Pages (basta con subir la carpeta). Luego, desde el navegador del celular:

- Android (Chrome): menú ⋮ → *Instalar aplicación*.
- iPhone (Safari): botón Compartir → *Agregar a inicio*. Los avisos en iPhone solo funcionan con la app instalada (iOS 16.4 o superior).

**Para probarla en tu computador como PWA:** desde esta carpeta ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`.

## Estructura

```
index.html               Página principal
css/estilos.css          Estilos (modo claro y oscuro)
js/alimentos.js          Base de alimentos colombianos, platos típicos y propuestas
js/visual.js             Íconos, ilustraciones, plato, animaciones y celebraciones
js/nucleo.js             Motores: nutrición, agenda, ayuno, guía, comidas, metas, coach, retos, racha, logros, recordatorios, programador de avisos, aprendizaje, tendencia
js/app.js                Interfaz, almacenamiento (IndexedDB), avisos y respaldo
sw.js                    Service Worker: sin conexión y botones de las notificaciones
manifest.webmanifest     Datos para instalar la app
iconos/                  Íconos de la app
pruebas/nucleo.test.js   117 pruebas del núcleo con casos de referencia
construir_portable.py    Genera vitalia-portable.html a partir de los archivos anteriores
package.json             Dependencias de la app Android (Capacitor)
capacitor.config.json    Configuración de la app Android
scripts/                 Preparación del proyecto Android
assets/                  Íconos y pantalla de inicio de Android
.github/workflows/       Compilación automática del APK en GitHub
```

Para compilar en tu propio computador (opcional): `npm install`, `npm run android:preparar` y abrir la carpeta `android` con Android Studio.

## Pruebas

```
node pruebas/nucleo.test.js
```

Comprueban, entre otras cosas, la ecuación de Mifflin-St Jeor con casos calculados a mano, los límites de seguridad (déficit máximo, pisos calóricos, situaciones que requieren supervisión), que ninguna actividad se marque como hecha sin confirmación, los límites de los recordatorios y las reglas de aprendizaje.

## Reglas que usa

| Tema | Regla |
|---|---|
| Metabolismo basal | Mifflin-St Jeor (1990) |
| Meta para bajar de peso | 20 % menos que el gasto, máximo 500 kcal; nunca por debajo de 1.200 kcal (mujer) o 1.500 kcal (hombre) |
| Sin déficit | Embarazo, lactancia, trastorno de la conducta alimentaria, condición médica en tratamiento o IMC menor de 18,5 |
| Proteína | 1,6 g por kg del peso de referencia (el menor entre el peso actual y el de IMC 25) |
| Grasas y carbohidratos | 30 % de las calorías en grasas; el resto en carbohidratos |
| Tendencia de peso | Media móvil exponencial ajustada a los días entre pesajes; solo se informa con 14 días y 4 registros |
| Sugerencia de horario | 5 o más registros en 14 días, mediana alejada 20 minutos o más y 70 % de los días del mismo lado |
| Actividad difícil | 5 de los últimos 7 días sin hacer o sin responder |
| Recordatorios | Primer aviso a la hora; repeticiones e intervalo configurables; máximo diario configurable |
| Ayuno: niveles | 12:12 (inicio recomendado), 14:10 y 16:8. Sin ayunos de más de 24 horas |
| Ayuno: no se ofrece | Embarazo, lactancia, trastorno de la conducta alimentaria, condición médica en tratamiento, IMC menor de 18,5, diabetes con insulina u otro medicamento para el azúcar, bajones de azúcar o desmayos, medicamentos con comida a horas fijas, cirugía bariátrica, enfermedad renal o hepática, 70 años o más con pérdida de peso o fuerza |
| Ayuno: inicio y fin | Solo cuando la persona lo confirma. Registrar una comida cierra el ayuno a esa hora. Sin cerrar en 24 horas queda «sin confirmar» |
| Ayuno: completo | Duración igual o mayor a la meta, con 15 minutos de tolerancia |
| Ayuno: subir de nivel | 5 ayunos completos en 7 días al mismo nivel y hambre «mucha» en el diario como máximo 1 día |
| Ayuno: bajar o pausar | 3 ayunos terminados antes de tiempo o 3 días con hambre «mucha»; en 12:12 se propone pausar |
| Ayuno: agenda | Las comidas fuera de la ventana se mueven a su apertura o a 30 minutos antes del cierre; si una movida queda a menos de 2 horas de otra, se propone quitarla. Al pausar, la agenda vuelve a como estaba |
| Primera meta | 5, 7 o 10 % del peso (redondeado a medio kilo), nunca por debajo de la meta final ni de un IMC de 18,5 |
| Meta lograda | Cuando la tendencia de peso (no un solo pesaje) llega a la meta. Se proponen 4 semanas de mantenimiento |
| Método de la mano | Por comida: mujer 1 palma de proteína, 1 puño de carbohidrato, 1 mano de verdura y 1 pulgar de grasa; hombre, el doble. Para bajar, 1 puño menos al día (2 en hombres) |
| «¿Qué como ahora?» | Ajusta la porción del acompañante para acercarse a lo que falta; prefiere opciones con proteína suficiente, económicas y no repetidas en 3 días. Si falta menos de 150 kcal, no propone otra comida |
| Racha | Día cumplido con 60 % o más de lo programado; un comodín por semana (lunes a domingo); los días sin nada programado no cuentan ni rompen |
| Ajuste por tendencia | 21 días con al menos 6 pesajes. Estancada (menos de 0,1 kg/semana) con 60 % o más de adherencia: −100 kcal (máximo −300, nunca bajo el piso). Bajando más de 1 %/semana: +150 kcal. En mantenimiento: ±100 kcal si la tendencia se mueve más de 0,25 kg/semana. Pausa de 21 días entre ajustes |
| Alertas | Baja de más de 1 %/semana en 14 días; 3 días o más con mucha hambre junto con 3 comidas saltadas o 3 días comiendo menos del 70 % de la meta; ánimo bajo 4 de 7 días. Cada una se puede cerrar por 7 días |
| Retos | 7 días; se superan con 4 o 5 días logrados según el reto. Hoy nunca cuenta como fallido |
| Día de VITALIA | De 4:00 a. m. a 4:00 a. m. |
| Guía por comida | La meta del día se reparte entre las comidas programadas (desayuno 1; almuerzo 1,2; cena 1; merienda 0,5) |

Todas las reglas están en `js/nucleo.js` (objetos `REGLAS`, `CONDICIONES`, `PESOS` y `PREDETERMINADO`) para revisarlas o ajustarlas.

## Novedades de la 1.4.1: diseño e interacción

- **Cordillera en la tarjeta «Ahora»:** el paisaje cambia con la hora (sol que sale, sol alto, luna y estrellas) y aparece con una animación suave al abrir la app.
- **Íconos propios** para cada actividad, en la línea del día y en la barra de navegación. Al confirmar algo, su ícono se convierte en un visto y «salta».
- **Reloj circular del ayuno** en la tarjeta principal.
- **Tu plato:** al registrar una comida y en cada propuesta de «¿Qué como ahora?» ves cómo queda frente al plato ideal (mitad verduras, un cuarto proteína, un cuarto carbohidratos), con un consejo concreto.
- **Animaciones con propósito:** el anillo y las barras crecen desde su valor anterior, las tarjetas cambian con una transición corta y los botones responden al tocarlos.
- **Celebraciones** discretas (confeti y vibración corta) al ganar un logro, lograr una meta, superar un reto o completar un ayuno.
- Todas las animaciones se desactivan si el teléfono tiene activada la opción de reducir movimiento.

## Novedades de la 1.4: el coach semanal

- **Anillo del día:** comida, agua, movimiento y descanso de un vistazo; tócalo para ver el detalle.
- **Racha con comodines:** un día cuenta si haces al menos el 60 % de lo programado. Cada semana tienes un comodín, así que un mal día no borra la racha.
- **Revisión semanal (domingo):** tu mejor hábito, el porcentaje de lo programado, la tendencia de peso, una propuesta de ajuste del plan si hace falta, y la elección de tu reto para la semana. Llega como aviso el domingo a las 10:00 a. m. en la app de Android.
- **Ajuste del plan según tu tendencia:** si en 3 semanas la tendencia no se mueve y cumpliste tu agenda, propone 100 kcal menos (o más movimiento si ya estás en el mínimo). Si bajas más de 1 % por semana, propone 150 kcal más. Tú decides, y no vuelve a proponer cambios antes de 3 semanas.
- **Vigilancia de seguridad:** avisos amables si bajas demasiado rápido, si hay mucha hambre junto con comidas saltadas, o si el ánimo está bajo varios días.
- **Retos de una semana:** agua, movimiento, hora de dormir, proteína en el desayuno, sin bebidas azucaradas, verduras, diario o ayunos. VITALIA propone los tres donde tienes más espacio para mejorar.
- **Logros por hábitos, no por kilos**, visibles en Progreso.

## Novedades de la 1.3

- **Comida de hoy:** cuánto llevas y cuánto te falta (calorías y proteína, o porciones con la mano).
- **«¿Qué como ahora?»:** tres propuestas colombianas ajustadas a lo que te falta para esa comida, a tus preferencias y sin repetir lo de los últimos días.
- **Registro en dos toques:** al confirmar una comida, VITALIA pregunta qué comiste. Puedes elegir un plato típico y ajustarlo, armar tu plato con porciones caseras (pocillo, palma, cucharada) o contar con la mano. Siempre puedes responder «Ahora no».
- **Método de la mano** como alternativa a contar calorías, y preferencias: vegetariano, sin cerdo, sin pescado, sin lácteos, sin huevo.
- **Metas por etapas:** primero bajar entre 5 y 10 %. Al lograrlo (según la tendencia, no un solo pesaje), VITALIA propone 4 semanas de mantenimiento antes de la siguiente meta.
- **El día termina a las 4:00 a. m.:** acostarse a las 12:30 a. m. o una cena tardía cuentan como parte del día anterior.
- Con antecedente de trastorno de la conducta alimentaria, VITALIA no muestra números de comida ni pide registrar: guía con la forma de armar el plato.

## Novedades de la 1.2

- App para Android compilada automáticamente en GitHub.
- Avisos que llegan con la app cerrada: se programan en el teléfono para hoy y los dos días siguientes, y se recalculan con cada cambio.
- Botones en la notificación para responder sin abrir la app («Ya desayuné», «Posponer 15 min»).
- Botón Atrás de Android y respaldo por el menú de compartir (Drive, WhatsApp, correo).

## Novedades de la 1.1

- Ayuno intermitente guiado: configuración con revisión de seguridad, vista previa de cómo queda el día, avisos de inicio y de ventana abierta, y progresión automática de nivel.
- Instrucciones concretas en cada actividad: cuántas calorías y cuánta proteína apuntar en cada comida, cómo armar el plato y qué hacer en cada fase del ayuno.
- La pantalla principal muestra lo más reciente por confirmar, no lo más antiguo.

## Sobre los valores de los alimentos

Los valores de `js/alimentos.js` son aproximados por porción casera, tomando como referencia la Tabla de Composición de Alimentos Colombianos del ICBF y tablas internacionales. Fueron preparados sin consultar la tabla en línea, así que conviene verificarlos con la edición vigente antes de usar la app con otras personas. Las pruebas comprueban que las calorías de cada alimento cuadren con sus proteínas, carbohidratos y grasas.

## Datos y privacidad

Todo se guarda en el propio dispositivo (IndexedDB). No hay cuentas ni servidores. Desde *Perfil → Respaldo* se descarga un archivo JSON con todos los datos, que también sirve para pasarlos a otro dispositivo. *Borrar todos mis datos* elimina todo.

Los cálculos son orientativos y no reemplazan una evaluación médica o nutricional.

## Limitaciones conocidas

- En la versión web (PWA), los avisos llegan solo con la app abierta o en segundo plano. En la app de Android llegan siempre.
- Los datos no se sincronizan entre dispositivos; el respaldo cubre ese caso por ahora.
- Las actividades después de medianoche se tratan como del mismo día.
