# VITALIA 1.0

Acompañamiento diario de hábitos saludables. Aplicación web progresiva (PWA) hecha con HTML, CSS y JavaScript propios, sin inteligencia artificial externa y sin dependencias.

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
js/nucleo.js             Motores: nutrición, agenda, recordatorios, aprendizaje, tendencia
js/app.js                Interfaz, almacenamiento (IndexedDB), avisos y respaldo
sw.js                    Service Worker: sin conexión y botones de las notificaciones
manifest.webmanifest     Datos para instalar la app
iconos/                  Íconos de la app
pruebas/nucleo.test.js   38 pruebas del núcleo con casos de referencia
construir_portable.py    Genera vitalia-portable.html a partir de los archivos anteriores
```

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

Todas las reglas están en `js/nucleo.js` (objetos `REGLAS` y `PREDETERMINADO`) para revisarlas o ajustarlas.

## Datos y privacidad

Todo se guarda en el propio dispositivo (IndexedDB). No hay cuentas ni servidores. Desde *Perfil → Respaldo* se descarga un archivo JSON con todos los datos, que también sirve para pasarlos a otro dispositivo. *Borrar todos mis datos* elimina todo.

Los cálculos son orientativos y no reemplazan una evaluación médica o nutricional.

## Limitaciones conocidas

- Los avisos llegan mientras la app está abierta o en segundo plano. Con la app cerrada se necesita un servidor de notificaciones (Web Push), previsto para la siguiente fase.
- Los datos no se sincronizan entre dispositivos; el respaldo cubre ese caso por ahora.
- Las actividades después de medianoche se tratan como del mismo día.
