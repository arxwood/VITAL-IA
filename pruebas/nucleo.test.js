/* Pruebas del núcleo de VITALIA. Ejecutar con:  node pruebas/nucleo.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({console, Set, Map, Math, Date, Number, String, Object, Array, isNaN, parseFloat});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'alimentos.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'nucleo.js'), 'utf8'), ctx);
const {Coach, Retos, Racha, Logros, Anillo, semanaDe, Nutricion, Agenda, Recordatorios, Aprendizaje, Tendencia, Ayuno, Guia, Programador, Metas, Comer, ALIMENTOS, PLATOS, PROPUESTAS, msDe, ordenMin, desdeOrden, diaKey, HORA_MS, aMin, deMin, fmtHora, fmtDur, frase, sumarDias, plantillasDesde, resumenDia} = ctx;

let fallas = 0, total = 0;
function prueba(nombre, fn){ total++; try { fn(); console.log('  ✓ '+nombre); } catch (e) { fallas++; console.log('  ✗ '+nombre+'\n      '+e.message); } }
function igual(a, b, m){ if (a !== b) throw new Error((m||'')+' esperado '+JSON.stringify(b)+', obtenido '+JSON.stringify(a)); }
function cerca(a, b, tol, m){ if (Math.abs(a-b) > tol) throw new Error((m||'')+' esperado ≈'+b+', obtenido '+a); }
function cierto(c, m){ if (!c) throw new Error(m || 'condición falsa'); }

console.log('\nMotor nutricional');
const hombre = {peso:90, estatura:175, edad:35, sexo:'h', actividad:'sedentario', pesoObjetivo:80, seguridad:{}};
const mujer  = {peso:75, estatura:160, edad:40, sexo:'m', actividad:'ligero', pesoObjetivo:65, seguridad:{}};
prueba('Mifflin-St Jeor hombre: 10×90 + 6,25×175 − 5×35 + 5 = 1823,75', () => cerca(Nutricion.tmb(hombre), 1823.75, 1e-9));
prueba('Mifflin-St Jeor mujer: 10×75 + 6,25×160 − 5×40 − 161 = 1389', () => cerca(Nutricion.tmb(mujer), 1389, 1e-9));
prueba('Gasto hombre sedentario = 1823,75 × 1,2 = 2188,5', () => cerca(Nutricion.plan(hombre).get, 2188.5, 1e-9));
prueba('Meta hombre: 2188,5 − 20 % (437,7) ≈ 1750', () => igual(Nutricion.plan(hombre).objetivo, 1750));
prueba('Meta mujer ligera: 1909,9 − 382 ≈ 1530', () => igual(Nutricion.plan(mujer).objetivo, 1530));
prueba('El déficit nunca supera 500 kcal', () => {
  const r = Nutricion.plan({...hombre, peso:140, actividad:'activo'}); cierto(r.deficit <= 500, 'déficit '+r.deficit);
});
prueba('La meta nunca baja del piso (1.200 mujer / 1.500 hombre)', () => {
  [{...mujer, peso:58, estatura:150, edad:70, pesoObjetivo:50, actividad:'sedentario'},
   {...hombre, peso:62, estatura:160, edad:75, pesoObjetivo:58}].forEach(p => {
    const r = Nutricion.plan(p); cierto(r.objetivo >= Math.min(r.piso, Math.round(r.get/10)*10), 'meta '+r.objetivo);
  });
});
prueba('Embarazo, lactancia, TCA o condición médica: sin déficit', () => {
  ['embarazo','lactancia','tca','medica'].forEach(k => {
    const r = Nutricion.plan({...mujer, seguridad:{[k]:true}}); igual(r.modo, 'supervisado', k); igual(r.deficit, 0, k);
  });
});
prueba('IMC < 18,5: no propone bajar', () => igual(Nutricion.plan({...mujer, peso:45, pesoObjetivo:42}).modo, 'mantener'));
prueba('Peso objetivo bajo IMC 18,5 genera aviso', () => cierto(Nutricion.plan({...mujer, pesoObjetivo:45}).avisos.length > 0));
prueba('Peso objetivo ≥ actual: mantener', () => igual(Nutricion.plan({...mujer, pesoObjetivo:75}).modo, 'mantener'));
prueba('Proteína usa peso de referencia con IMC 25 (hombre: 76,6 kg → 123 g)', () => igual(Nutricion.plan(hombre).proteina, 123));
prueba('Las calorías de los macros cuadran con la meta (±10 kcal)', () => {
  const r = Nutricion.plan(hombre); cerca(r.proteina*4 + r.grasa*9 + r.carbos*4, r.objetivo, 10);
});

console.log('\nAgenda');
const pl = [{id:'a', tipo:'desayuno', nombre:'Desayuno', hora:'08:00'}, {id:'b', tipo:'almuerzo', nombre:'Almuerzo', hora:'12:30'}];
prueba('Al llegar la hora pasa a «pendiente», nunca a «completada»', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:00'));
  igual(it[0].estado, 'pendiente'); igual(it[1].estado, 'programada');
});
prueba('Una hora después sigue «pendiente» si nadie responde', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:00')); Agenda.vencer(it, ordenMin('09:00'));
  igual(it[0].estado, 'pendiente');
});
prueba('Transiciones inválidas se rechazan', () => {
  const it = Agenda.generar(pl, '2026-11-27', null);
  igual(Agenda.aplicar(it[0], 'no_confirmada', {}, 500), false);
  Agenda.aplicar(it[0], 'completada', {}, 500); igual(Agenda.aplicar(it[0], 'pospuesta', {min:15}, 500), false);
});
prueba('No se puede registrar una hora real futura', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); igual(Agenda.aplicar(it[0], 'completada', {hora:'09:00'}, ordenMin('08:30')), false);
});
prueba('Posponer 30 min desde las 8:05 → 8:35 y vuelve a preguntar', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:01'));
  Agenda.aplicar(it[0], 'pospuesta', {min:30}, ordenMin('08:05')); igual(it[0].horaActual, '08:35'); igual(it[0].pospuestas, 1);
  Agenda.vencer(it, ordenMin('08:34')); igual(it[0].estado, 'pospuesta'); Agenda.vencer(it, ordenMin('08:35')); igual(it[0].estado, 'pendiente');
});
prueba('Posponer pasada la medianoche sigue en el mismo día de VITALIA', () => {
  const it = Agenda.generar([{id:'c', tipo:'cena', nombre:'Cena', hora:'23:30'}], '2026-11-27', null);
  Agenda.aplicar(it[0], 'pospuesta', {min:60}, ordenMin('23:40')); igual(it[0].horaActual, '00:40');
});
prueba('Posponer nunca pasa del cierre del día (3:59 a. m.)', () => {
  const it = Agenda.generar([{id:'c', tipo:'descanso', nombre:'Dormir', hora:'03:00'}], '2026-11-27', null);
  Agenda.aplicar(it[0], 'pospuesta', {min:60}, ordenMin('03:30')); igual(it[0].horaActual, '03:59');
});
prueba('Cierre del día: lo no respondido queda «sin confirmar»; lo hecho se conserva', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:10'}, ordenMin('08:20'));
  Agenda.cerrarDia(it); igual(it[0].estado, 'completada'); igual(it[1].estado, 'no_confirmada');
});
prueba('El primer día no crea lo que ya pasó', () => igual(Agenda.generar(pl, '2026-11-27', ordenMin('10:00')).length, 1));
prueba('Respeta los días de la semana (27/11/2026 es viernes)', () => {
  const p = [{id:'x', tipo:'ejercicio', nombre:'Gimnasio', hora:'18:00', dias:[1,3,5]}, {id:'y', tipo:'caminata', nombre:'Caminata', hora:'07:00', dias:[0,6]}];
  const it = Agenda.generar(p, '2026-11-27', null); igual(it.length, 1); igual(it[0].plantillaId, 'x');
});
prueba('Sincronizar: agrega nuevas, quita programadas eliminadas, conserva respondidas', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:00'}, ordenMin('08:10'));
  const s = Agenda.sincronizar(it, [{id:'c', tipo:'cena', nombre:'Cena', hora:'19:00'}], '2026-11-27', ordenMin('09:00'));
  igual(s.length, 2); cierto(s.some(i => i.plantillaId === 'a'), 'conserva la hecha'); cierto(s.some(i => i.plantillaId === 'c'), 'agrega');
});

console.log('\nRecordatorios');
const prefs = {notificaciones:true, intervalo:30, reavisos:1, maxDia:12};
prueba('Primer aviso al quedar pendiente, re-aviso a los 30 min y luego para', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], ordenMin('08:00'), prefs, 0), true); Recordatorios.marcar(it[0], ordenMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], ordenMin('08:20'), prefs, 1), false);
  igual(Recordatorios.debeAvisar(it[0], ordenMin('08:30'), prefs, 1), true); Recordatorios.marcar(it[0], ordenMin('08:30'));
  igual(Recordatorios.debeAvisar(it[0], ordenMin('10:00'), prefs, 2), false);
});
prueba('Respeta el máximo de avisos del día', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], ordenMin('08:00'), prefs, 12), false);
});
prueba('No avisa de lo que ya se respondió', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, ordenMin('08:00')); Agenda.aplicar(it[0], 'no_realizada', {}, ordenMin('08:01'));
  igual(Recordatorios.debeAvisar(it[0], ordenMin('09:00'), prefs, 0), false);
});

console.log('\nAprendizaje');
function historial(hoy, n, fn){ const out = []; for (let k = 1; k <= n; k++) { const f = sumarDias(hoy, -k); const it = Agenda.generar(pl, f, null); fn(it, k); out.push({fecha:f, items:it}); } return out; }
prueba('Desayuno real hacia las 8:45 durante 7 días → sugiere 8:45', () => {
  const h = historial('2026-11-27', 7, (it, k) => Agenda.aplicar(it[0], 'completada', {hora:deMin(aMin('08:40') + (k % 3)*5)}, ordenMin('09:00')));
  const s = Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.plantillaId === 'a');
  igual(s.length, 1); igual(s[0].tipo, 'horario'); igual(s[0].nueva, '08:45');
});
prueba('Con menos de 5 registros no sugiere nada', () => {
  const h = historial('2026-11-27', 4, it => Agenda.aplicar(it[0], 'completada', {hora:'08:45'}, ordenMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.tipo === 'horario').length, 0);
});
prueba('Horarios dispersos (sin patrón) no generan sugerencia', () => {
  const horas = ['07:30','08:40','07:45','08:50','07:40','08:45','07:35'];
  const h = historial('2026-11-27', 7, (it, k) => Agenda.aplicar(it[0], 'completada', {hora:horas[k-1]}, ordenMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.plantillaId === 'a' && x.tipo === 'horario').length, 0);
});
prueba('Una sugerencia descartada no vuelve antes de 7 días', () => {
  const h = historial('2026-11-27', 7, it => Agenda.aplicar(it[0], 'completada', {hora:'08:45'}, ordenMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {a:'2026-11-25'}, '2026-11-27').filter(x => x.plantillaId === 'a').length, 0);
  igual(Aprendizaje.sugerencias(h, pl, {a:'2026-11-19'}, '2026-11-27').filter(x => x.plantillaId === 'a').length, 1);
});
prueba('Actividad no lograda 5 de 7 días → propone revisarla', () => {
  const h = historial('2026-11-27', 7, (it, k) => { if (k <= 5) Agenda.cerrarDia(it); else Agenda.aplicar(it[1], 'completada', {hora:'12:30'}, ordenMin('13:00')); });
  const s = Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.plantillaId === 'b');
  igual(s.length, 1); igual(s[0].tipo, 'dificultad');
});

console.log('\nSeguimiento de peso');
prueba('Un pesaje aislado alto mueve poco la tendencia', () => {
  const s = Tendencia.calcular([{fecha:'2026-11-01', peso:80}, {fecha:'2026-11-02', peso:80}, {fecha:'2026-11-03', peso:82}]);
  cerca(s[2].tendencia, 80.2, 0.01);
});
prueba('Sin 14 días de historia no se informa cambio', () => {
  const s = Tendencia.calcular([1,2,3,4,5].map(d => ({fecha:'2026-11-0'+d, peso:80 - d*0.1})));
  igual(Tendencia.cambio(s, 28), null);
});
prueba('Con 4 semanas bajando 0,1 kg/día el cambio de tendencia es negativo', () => {
  const p = []; for (let d = 0; d < 28; d++) p.push({fecha:sumarDias('2026-10-30', d), peso:85 - d*0.1});
  const c = Tendencia.cambio(Tendencia.calcular(p), 21); cierto(c && c.valor < -1, 'cambio '+(c && c.valor));
});

console.log('\nFormato');
prueba('Hora en formato colombiano', () => igual(fmtHora('13:05'), '1:05\u00a0p.\u00a0m.'));
prueba('No duplica el punto tras «a. m.»', () => igual(frase('a las '+fmtHora('08:00')), 'a las 8:00\u00a0a.\u00a0m.'));
prueba('Plantillas iniciales ordenadas y con todos los días', () => {
  const p = plantillasDesde({horarios:{desayuno:'07:30', almuerzo:'12:30', cena:'19:00', dormir:'22:30'}, hidratacion:true, merienda:true, meriendaHora:'16:00', caminata:true, caminataHora:'18:00', caminataMin:20});
  igual(p.length, 8); igual(p[0].tipo, 'desayuno'); igual(p[p.length-1].tipo, 'descanso'); igual(p[0].dias.length, 7);
});
prueba('Resumen del día', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:00'}, ordenMin('08:00')); Agenda.cerrarDia(it);
  const r = resumenDia(it); igual(r.hechas, 1); igual(r.sinConfirmar, 1);
});

console.log('\nAyuno');
const cfg16 = {activo:true, nivel:'16:8', fin:'19:00'};
const dia = [{id:'d', tipo:'desayuno', nombre:'Desayuno', hora:'07:30'}, {id:'h', tipo:'hidratacion', nombre:'Agua', hora:'09:30'},
  {id:'a', tipo:'almuerzo', nombre:'Almuerzo', hora:'12:30'}, {id:'m', tipo:'merienda', nombre:'Merienda', hora:'16:00'},
  {id:'c', tipo:'cena', nombre:'Cena', hora:'20:00'}, {id:'z', tipo:'descanso', nombre:'Dormir', hora:'22:30'}];
prueba('Ventana 16:8 que cierra a las 7:00 p. m. abre a las 11:00 a. m.', () => { const v = Ayuno.ventana(cfg16); igual(v.inicio, '11:00'); igual(v.fin, '19:00'); });
prueba('Ventana 12:12 que cierra a las 7:30 p. m. abre a las 7:30 a. m.', () => igual(Ayuno.ventana({nivel:'12:12', fin:'19:30'}).inicio, '07:30'));
prueba('16:8: el desayuno se quita (choca con el almuerzo), la cena pasa a 6:30 p. m., agua y sueño no cambian', () => {
  const r = Ayuno.ajustarComidas(dia, cfg16);
  const porId = Object.fromEntries(r.plantillas.map(p => [p.id, p.hora]));
  igual(porId.d, undefined, 'desayuno'); igual(porId.a, '12:30'); igual(porId.m, '16:00'); igual(porId.c, '18:30'); igual(porId.h, '09:30'); igual(porId.z, '22:30');
  igual(r.cambios.length, 2);
});
prueba('12:12 con la agenda dentro de la ventana: ningún cambio', () => {
  const r = Ayuno.ajustarComidas(dia.map(p => p.id === 'c' ? {...p, hora:'19:00'} : p), {nivel:'12:12', fin:'19:30'});
  igual(r.cambios.length, 0);
});
prueba('No se ofrece ayuno con embarazo, TCA, condición médica o IMC bajo', () => {
  igual(Ayuno.elegible(mujer).ok, true);
  ['embarazo','lactancia','tca','medica'].forEach(k => igual(Ayuno.elegible({...mujer, seguridad:{[k]:true}}).ok, false, k));
  igual(Ayuno.elegible({...mujer, peso:45}).ok, false, 'imc');
});
prueba('El ayuno no se da por terminado sin confirmación: sigue «en curso» después de 16 h', () => {
  const s = Ayuno.nueva(cfg16, '2026-11-27', 0); const e = Ayuno.estado(cfg16, [s], 17*HORA_MS, '2026-11-28', ordenMin('11:00'));
  igual(e.modo, 'listo'); igual(s.estado, 'en_curso');
});
prueba('Cerrar a las 16 h = completo; a las 10 h = terminado antes', () => {
  const a = Ayuno.nueva(cfg16, 'x', 0); Ayuno.cerrar(a, 16*HORA_MS); igual(a.estado, 'completado');
  const b = Ayuno.nueva(cfg16, 'x', 0); Ayuno.cerrar(b, 10*HORA_MS); igual(b.estado, 'roto');
});
prueba('Tolerancia de 15 min: 15 h 50 min cuenta como completo', () => { const a = Ayuno.nueva(cfg16, 'x', 0); Ayuno.cerrar(a, 15*HORA_MS + 50*60000); igual(a.estado, 'completado'); });
prueba('No se puede cerrar antes de haber empezado', () => igual(Ayuno.cerrar(Ayuno.nueva(cfg16, 'x', 5*HORA_MS), 4*HORA_MS), false));
prueba('Sin cerrar en 24 h queda «sin confirmar»', () => {
  const s = Ayuno.nueva(cfg16, 'x', 0); Ayuno.vencer([s], 25*HORA_MS); igual(s.estado, 'no_confirmado');
});
prueba('Al cerrar la ventana pide iniciar el ayuno; antes, muestra la ventana', () => {
  igual(Ayuno.estado(cfg16, [], 0, '2026-11-27', ordenMin('19:05')).modo, 'iniciar');
  igual(Ayuno.estado(cfg16, [], 0, '2026-11-27', ordenMin('15:00')).modo, 'ventana');
  igual(Ayuno.estado(cfg16, [Ayuno.omitida(cfg16, '2026-11-27')], 0, '2026-11-27', ordenMin('20:00')).modo, 'ventana');
});
function sesiones(nivel, estados){ return estados.map((e, k) => ({id:'s'+k, fecha:sumarDias('2026-11-27', -(k+1)), nivel, objetivoH:14, estado:e})); }
prueba('5 de 5 completos y sin hambre alta: propone subir de 14:10 a 16:8', () => {
  const r = Ayuno.evaluarNivel(sesiones('14:10', Array(5).fill('completado')), [], {nivel:'14:10'}, '2026-11-27');
  igual(r.tipo, 'ayuno-subir'); igual(r.a, '16:8');
});
prueba('3 terminados antes: propone bajar de 14:10 a 12:12', () => {
  const r = Ayuno.evaluarNivel(sesiones('14:10', ['roto','completado','roto','completado','roto']), [], {nivel:'14:10'}, '2026-11-27');
  igual(r.tipo, 'ayuno-bajar'); igual(r.a, '12:12');
});
prueba('Mucha hambre 3 días en el diario: propone bajar aunque se completen', () => {
  const diarios = [1,2,3].map(k => ({fecha:sumarDias('2026-11-27', -k), d:{hambre:'Mucha'}}));
  igual(Ayuno.evaluarNivel(sesiones('14:10', Array(5).fill('completado')), diarios, {nivel:'14:10'}, '2026-11-27').tipo, 'ayuno-bajar');
});
prueba('En 12:12 con dificultad: propone pausar, no bajar', () => {
  igual(Ayuno.evaluarNivel(sesiones('12:12', ['roto','roto','roto','completado','completado']), [], {nivel:'12:12'}, '2026-11-27').tipo, 'ayuno-pausa');
});
prueba('Con menos de 5 ayunos no evalúa', () => igual(Ayuno.evaluarNivel(sesiones('14:10', Array(4).fill('completado')), [], {nivel:'14:10'}, '2026-11-27'), null));
prueba('En 16:8 no propone subir más', () => igual(Ayuno.evaluarNivel(sesiones('16:8', Array(6).fill('completado')), [], {nivel:'16:8'}, '2026-11-27'), null));
prueba('Duración legible', () => { igual(fmtDur(14*HORA_MS + 5*60000), '14 h 05 min'); igual(fmtDur(45*60000), '45 min'); });

console.log('\nGuía');
prueba('Reparte la meta: 1.750 kcal en desayuno, almuerzo y cena (pesos 1; 1,2; 1)', () => {
  const plan = Nutricion.plan(hombre), it = Agenda.generar(dia.filter(p => p.id !== 'm'), '2026-11-27', null);
  const al = Guia.metaComida(it.find(i => i.tipo === 'almuerzo'), it, plan), de = Guia.metaComida(it.find(i => i.tipo === 'desayuno'), it, plan);
  igual(al.kcal, 660); igual(de.kcal, 550);
});
prueba('Si una comida se marca «hoy no», las demás se reparten la meta', () => {
  const plan = Nutricion.plan(hombre), it = Agenda.generar(dia.filter(p => p.id !== 'm'), '2026-11-27', null);
  Agenda.aplicar(it.find(i => i.tipo === 'desayuno'), 'no_realizada', {}, 600);
  igual(Guia.metaComida(it.find(i => i.tipo === 'almuerzo'), it, plan).kcal, 950);
});
prueba('Sin metas de calorías en modo supervisado', () => {
  const plan = Nutricion.plan({...mujer, seguridad:{embarazo:true}}), it = Agenda.generar(dia, '2026-11-27', null);
  igual(Guia.metaComida(it[0], it, plan), null);
});
prueba('Primera comida tras el ayuno: consejo específico', () => cierto(Guia.consejo({tipo:'almuerzo'}, true).includes('después del ayuno')));

console.log('\nProgramador de avisos (Android)');
const prefsA = {notificaciones:true, intervalo:30, reavisos:1, maxDia:12};
const plA = [{id:'d', tipo:'desayuno', nombre:'Desayuno', hora:'07:30'}, {id:'a', tipo:'almuerzo', nombre:'Almuerzo', hora:'12:30'},
             {id:'g', tipo:'ejercicio', nombre:'Gimnasio', hora:'18:00', dias:[1,3,5]}];
function plan(horaAhora, mod){
  const it = Agenda.generar(plA, '2026-11-27', null); if (mod) mod(it);
  return Programador.planificar({fecha:'2026-11-27', items:it, plantillas:plA, ahoraMs:msDe('2026-11-27', horaAhora), prefs:prefsA, ayuno:{activo:false}, ayunos:[]});
}
prueba('A las 6:00 programa hoy: desayuno 7:30 y 8:00, almuerzo, gimnasio (viernes)', () => {
  const hoy = plan('06:00').filter(n => n.fecha === '2026-11-27');
  igual(hoy.length, 6); igual(hoy[0].titulo, '¿Ya desayunaste?'); igual(hoy[1].at - hoy[0].at, 30*60000);
});
prueba('Lo ya respondido no se avisa', () => {
  const p = plan('06:00', it => Agenda.aplicar(it[0], 'completada', {hora:'06:00'}, ordenMin('06:00')));
  igual(p.filter(n => n.fecha === '2026-11-27' && n.tipoAct === 'desayuno').length, 0);
});
prueba('Lo pasado no se programa; lo pendiente conserva su repetición futura', () => {
  const p = plan('07:45', it => Agenda.vencer(it, ordenMin('07:45'))).filter(n => n.fecha === '2026-11-27' && n.tipoAct === 'desayuno');
  igual(p.length, 1); igual(p[0].at, msDe('2026-11-27','08:00'));
});
prueba('Programa también los próximos días respetando sus días (sábado sin gimnasio)', () => {
  const sab = plan('06:00').filter(n => n.fecha === '2026-11-28');
  igual(sab.length, 4); cierto(!sab.some(n => n.tipoAct === 'ejercicio'), 'sin gimnasio');
});
prueba('Respeta el máximo de avisos por día', () => {
  const p = Programador.planificar({fecha:'2026-11-27', items:Agenda.generar(plA, '2026-11-27', null), plantillas:plA, ahoraMs:msDe('2026-11-27','06:00'), prefs:{...prefsA, maxDia:2}, ayuno:{activo:false}, ayunos:[]});
  igual(p.filter(n => n.fecha === '2026-11-27').length, 2);
});
prueba('Ayuno en curso: avisa cuando abre la ventana; y avisa el inicio de los próximos días', () => {
  const cfg = {activo:true, nivel:'14:10', fin:'19:00'};
  const s = Ayuno.nueva(cfg, '2026-11-26', msDe('2026-11-26','19:30'));
  const p = Programador.planificar({fecha:'2026-11-27', items:[], plantillas:[], ahoraMs:msDe('2026-11-27','06:00'), prefs:prefsA, ayuno:cfg, ayunos:[s]}).filter(n => n.tipo === 'ayuno');
  igual(p[0].at, msDe('2026-11-27','09:30')); igual(p[0].titulo, 'Tu ventana de comida está abierta');
  cierto(p.some(n => n.at === msDe('2026-11-28','19:00')), 'inicio mañana');
});
prueba('Si hoy ya hubo ayuno (o se omitió), no avisa el inicio de hoy', () => {
  const cfg = {activo:true, nivel:'12:12', fin:'19:00'};
  const p = Programador.planificar({fecha:'2026-11-27', items:[], plantillas:[], ahoraMs:msDe('2026-11-27','10:00'), prefs:prefsA, ayuno:cfg, ayunos:[Ayuno.omitida(cfg, '2026-11-27')]});
  cierto(!p.some(n => n.at === msDe('2026-11-27','19:00')), 'sin aviso hoy');
});

console.log('\nDía de VITALIA (madrugada)');
prueba('Acostarse a las 12:30 a. m. va al final del día, no al principio', () => {
  const it = Agenda.ordenar(Agenda.generar([{id:'z', tipo:'descanso', nombre:'Dormir', hora:'00:30'}, {id:'d', tipo:'desayuno', nombre:'Desayuno', hora:'07:00'}], '2026-11-27', null));
  igual(it[0].tipo, 'desayuno'); igual(it[1].tipo, 'descanso');
});
prueba('A las 11:00 p. m. lo de las 12:30 a. m. aún no ha llegado', () => {
  const it = Agenda.generar([{id:'z', tipo:'descanso', nombre:'Dormir', hora:'00:30'}], '2026-11-27', null);
  Agenda.vencer(it, ordenMin('23:00')); igual(it[0].estado, 'programada');
  Agenda.vencer(it, ordenMin('00:31')); igual(it[0].estado, 'pendiente');
});
prueba('El día cambia a las 4:00 a. m.: la 1:00 a. m. del sábado es aún viernes', () => {
  igual(diaKey(new Date(2026, 10, 28, 1, 0)), '2026-11-27'); igual(diaKey(new Date(2026, 10, 28, 4, 0)), '2026-11-28');
});
prueba('El aviso de las 12:30 a. m. se programa para la madrugada siguiente', () => igual(msDe('2026-11-27', '00:30'), new Date(2026, 10, 28, 0, 30).getTime()));

console.log('\nMetas por etapas');
prueba('Opciones de primera meta para 75 kg: 5 %, 7 % y 10 %', () => {
  const o = Metas.opciones(75, 65, 160); igual(o.map(x => x.peso).join(','), '71.5,70,67.5');
});
prueba('La meta nunca queda por debajo del peso objetivo final ni de IMC 18,5', () => {
  igual(Metas.opciones(75, 72, 160).map(x => x.peso).join(','), '72');
  cierto(Metas.opciones(50, 40, 160).every(x => x.peso >= 47.5), 'IMC');
});
prueba('Con la meta alcanzada (por tendencia) el plan pasa a mantener', () => {
  const p = {...mujer, meta:Metas.nueva(75, 71.5, '2026-11-01')};
  igual(Nutricion.plan({...p, pesoTendencia:72}).modo, 'bajar');
  const r = Nutricion.plan({...p, peso:71, pesoTendencia:71.4}); igual(r.modo, 'mantener'); igual(r.metaAlcanzada, true);
});
prueba('Un solo pesaje bajo no cambia el plan si la tendencia no ha llegado', () => {
  igual(Nutricion.plan({...mujer, peso:71, pesoTendencia:72.5, meta:Metas.nueva(75, 71.5, 'x')}).modo, 'bajar');
});
prueba('En fase de mantenimiento la meta de calorías es el gasto', () => {
  const r = Nutricion.plan({...mujer, meta:{...Metas.nueva(75, 71.5, 'x'), estado:'mantenimiento'}});
  igual(r.modo, 'mantener'); igual(r.mantenimiento, true);
});
prueba('Progreso hacia la meta', () => { cerca(Metas.progreso(Metas.nueva(75, 71, 'x'), 73), 0.5, 1e-9); igual(Metas.progreso(Metas.nueva(75, 71, 'x'), 70), 1); });

console.log('\nComer');
prueba('Todos los platos y propuestas usan alimentos de la base', () => {
  PLATOS.concat(PROPUESTAS).forEach(p => p.comp.forEach(c => cierto(ALIMENTOS[c[0]], p.id+': '+c[0])));
});
prueba('Cada alimento tiene calorías coherentes con sus macros (±25 %)', () => {
  Object.keys(ALIMENTOS).forEach(id => { const a = ALIMENTOS[id], m = a.p*4 + a.c*4 + a.gr*9;
    if (a.k > 30 && id !== 'cerveza') cierto(Math.abs(m - a.k)/a.k <= 0.25, id+': '+a.k+' kcal vs '+Math.round(m)); });
});
prueba('Porciones caseras legibles', () => {
  igual(Comer.porcion('arroz', 1.5), '1½ pocillos de arroz blanco'); igual(Comer.porcion('huevo', 2), '2 huevos'); igual(Comer.porcion('aguacate', 0.25), '¼ aguacate mediano');
});
prueba('Totales de un corrientazo', () => {
  const t = Comer.totales(PLATOS.find(p => p.id === 'corrientazo').comp.map(c => ({a:c[0], n:c[1]})));
  cierto(t.kcal > 800 && t.kcal < 1000, 'kcal '+Math.round(t.kcal));
});
prueba('Las propuestas se acercan a la meta de la comida (±20 %)', () => {
  [['almuerzo', 600, 40], ['desayuno', 450, 25], ['cena', 350, 30], ['merienda', 180, 10]].forEach(([m, k, p]) => {
    const r = Comer.sugerir({momento:m, meta:{kcal:k, proteina:p}, excluir:new Set()});
    igual(r.opciones.length, 3, m); r.opciones.forEach(o => cierto(Math.abs(o.t.kcal - k)/k <= 0.2, m+' '+o.n+' '+Math.round(o.t.kcal)));
  });
});
prueba('Respeta preferencias: vegetariano y sin lácteos', () => {
  const excl = Comer.excluidas(['vegetariano', 'sin_lacteos']);
  const r = Comer.sugerir({momento:'almuerzo', meta:{kcal:600, proteina:35}, excluir:excl});
  cierto(r.opciones.length > 0, 'hay opciones');
  r.opciones.forEach(o => o.items.forEach(x => cierto(!(ALIMENTOS[x.a].t || []).some(t => excl.has(t)), o.n+' '+x.a)));
});
prueba('Evita repetir lo de los últimos días', () => {
  const a = Comer.sugerir({momento:'almuerzo', meta:{kcal:600, proteina:40}, excluir:new Set()}).opciones[0].id;
  const b = Comer.sugerir({momento:'almuerzo', meta:{kcal:600, proteina:40}, excluir:new Set(), recientes:[a]}).opciones[0].id;
  cierto(a !== b, a);
});
prueba('Si queda muy poco para el día, no propone otra comida', () => igual(Comer.sugerir({momento:'cena', meta:{kcal:90, proteina:5}, excluir:new Set()}).ligero, true));
prueba('Método de la mano: mujer 1 y hombre 2 porciones por comida; al bajar, un puño menos', () => {
  const m = Comer.manoDelDia({sexo:'m'}, 3, 'bajar'), h = Comer.manoDelDia({sexo:'h'}, 3, 'mantener');
  igual(m.proteina, 3); igual(m.carbo, 2); igual(h.carbo, 6);
});
prueba('Registro con la mano se convierte en calorías aproximadas', () => {
  const t = Comer.totalRegistro({modo:'mano', mano:{proteina:1, carbo:1, verdura:1, grasa:1}}); igual(Math.round(t.kcal), 345); igual(t.p, 22);
});
prueba('Con comidas registradas, la guía reparte lo que falta', () => {
  const plan = Nutricion.plan(hombre), it = Agenda.generar(dia.filter(p => p.id !== 'm'), '2026-11-27', null);
  Agenda.aplicar(it.find(i => i.tipo === 'desayuno'), 'completada', {hora:'07:30'}, ordenMin('08:00'));
  const g = Guia.metaComida(it.find(i => i.tipo === 'almuerzo'), it, plan, {kcal:750, p:30});
  igual(g.kcal, 550); // (1750 − 750) × 1,2 / 2,2
});
prueba('Búsqueda sin tildes', () => cierto(Comer.buscar('platano', new Set()).includes('maduro_cocido') && Comer.buscar('frijol', new Set()).includes('frijol')));

console.log('\nCoach: ajuste por tendencia');
function pesosLineales(desde, dias, inicio, porDia){ const p = []; for (let d = 0; d < dias; d++) p.push({fecha:sumarDias(desde, d), peso:+(inicio + porDia*d).toFixed(2)}); return p; }
function diasHechos(hoy, pct){ return [1,2,3,4,5,6,7].map(k => { const it = Agenda.generar(pl, sumarDias(hoy, -k), null); if (Math.random() < 2 && k/7 <= pct) it.forEach(i => Agenda.aplicar(i, 'completada', {hora:i.horaActual}, 1400)); else Agenda.cerrarDia(it); return {fecha:sumarDias(hoy, -k), items:it}; }); }
const perfilA = {...mujer, meta:Metas.nueva(75, 71.5, '2026-10-01')};
prueba('Estancada 3 semanas con buena adherencia: propone bajar 100 kcal', () => {
  const hoy = '2026-11-28', pesos = pesosLineales('2026-11-01', 28, 74, 0);
  const r = Coach.ajustePlan({perfil:perfilA, plan:Nutricion.plan({...perfilA, peso:74}), pesos, dias:diasHechos(hoy, 1), hoy});
  igual(r.tipo, 'bajar'); igual(r.kcal, -100);
});
prueba('Estancada pero con poca adherencia: propone enfocarse en los hábitos, no comer menos', () => {
  const hoy = '2026-11-28', pesos = pesosLineales('2026-11-01', 28, 74, 0);
  igual(Coach.ajustePlan({perfil:perfilA, plan:Nutricion.plan({...perfilA, peso:74}), pesos, dias:diasHechos(hoy, 0.3), hoy}).tipo, 'adherencia');
});
prueba('Bajando más del 1 % por semana: propone subir 150 kcal', () => {
  const hoy = '2026-11-28', pesos = pesosLineales('2026-11-01', 28, 76, -0.2), pf = {...perfilA, meta:Metas.nueva(76, 68, '2026-10-01')};
  const r = Coach.ajustePlan({perfil:pf, plan:Nutricion.plan({...pf, peso:70.6}), pesos, dias:diasHechos(hoy, 1), hoy});
  igual(r.tipo, 'subir'); igual(r.kcal, 150);
});
prueba('Bajando a buen ritmo (0,5 kg/semana): no propone cambios', () => {
  const hoy = '2026-11-28', pesos = pesosLineales('2026-11-01', 28, 75, -0.07);
  igual(Coach.ajustePlan({perfil:perfilA, plan:Nutricion.plan({...perfilA, peso:73}), pesos, dias:diasHechos(hoy, 1), hoy}), null);
});
prueba('Sin 21 días de pesajes suficientes: no ajusta', () => {
  const pesos = [{fecha:'2026-11-01', peso:74}, {fecha:'2026-11-27', peso:74}];
  igual(Coach.ajustePlan({perfil:perfilA, plan:Nutricion.plan(perfilA), pesos, dias:[], hoy:'2026-11-28'}), null);
});
prueba('No vuelve a ajustar antes de 3 semanas del último ajuste', () => {
  const hoy = '2026-11-28', pesos = pesosLineales('2026-11-01', 28, 74, 0);
  igual(Coach.ajustePlan({perfil:{...perfilA, ultimoAjuste:'2026-11-20'}, plan:Nutricion.plan(perfilA), pesos, dias:diasHechos(hoy, 1), hoy}), null);
});
prueba('El ajuste se aplica al plan y nunca baja del piso', () => {
  igual(Nutricion.plan({...perfilA, peso:74, ajusteKcal:-100}).objetivo, Nutricion.plan({...perfilA, peso:74}).objetivo - 100);
  const bajo = {...mujer, peso:58, estatura:150, edad:60, pesoObjetivo:52, actividad:'sedentario', ajusteKcal:-300};
  cierto(Nutricion.plan(bajo).objetivo >= Math.min(1200, Math.round(Nutricion.plan({...bajo, ajusteKcal:0}).get)), 'piso');
});
prueba('En la fase de mantenimiento, si la tendencia sube, propone 100 kcal menos', () => {
  const p = {...perfilA, meta:{...perfilA.meta, estado:'mantenimiento'}}, pesos = pesosLineales('2026-11-01', 28, 71, 0.06);
  igual(Coach.ajustePlan({perfil:p, plan:Nutricion.plan({...p, peso:72.6}), pesos, dias:[], hoy:'2026-11-28'}).tipo, 'bajar');
});

console.log('\nCoach: seguridad');
function semanaDiario(hoy, diario, saltadas){ return [1,2,3,4,5,6,7].map(k => { const it = Agenda.generar(pl, sumarDias(hoy, -k), null);
  if (saltadas && k <= saltadas) Agenda.aplicar(it[0], 'no_realizada', {}, 300); return {fecha:sumarDias(hoy, -k), items:it, diario:k <= 4 ? diario : {}, comidas:[]}; }); }
prueba('Baja de más del 1 % semanal en 2 semanas: alerta', () => {
  const a = Coach.alertas({pesos:pesosLineales('2026-11-10', 18, 80, -0.25), dias:[], objetivo:1500, hoy:'2026-11-28'});
  cierto(a.some(x => x.tipo === 'rapido'), JSON.stringify(a));
});
prueba('Mucha hambre y comidas saltadas varios días: alerta de restricción', () => {
  cierto(Coach.alertas({pesos:[], dias:semanaDiario('2026-11-28', {hambre:'Mucha'}, 4), objetivo:1500, hoy:'2026-11-28'}).some(x => x.tipo === 'restriccion'));
});
prueba('Mucha hambre sin saltarse comidas: sin alerta de restricción', () => {
  cierto(!Coach.alertas({pesos:[], dias:semanaDiario('2026-11-28', {hambre:'Mucha'}, 0), objetivo:1500, hoy:'2026-11-28'}).some(x => x.tipo === 'restriccion'));
});
prueba('Ánimo bajo 4 días de 7: alerta de ánimo', () => {
  cierto(Coach.alertas({pesos:[], dias:semanaDiario('2026-11-28', {animo:'Bajo'}, 0), objetivo:1500, hoy:'2026-11-28'}).some(x => x.tipo === 'animo'));
});

console.log('\nRetos');
function diaCon(f, mod){ const it = Agenda.generar([{id:'h1', tipo:'hidratacion', nombre:'Agua', hora:'09:00'}, {id:'h2', tipo:'hidratacion', nombre:'Agua', hora:'15:00'}, {id:'z', tipo:'descanso', nombre:'Dormir', hora:'22:30'}], f, null); mod && mod(it); return {fecha:f, items:it, comidas:[], diario:{}}; }
prueba('Agua: el día cuenta solo si se confirmaron todos los vasos', () => {
  igual(Retos.diaOk('agua', diaCon('2026-11-27', it => { it.forEach(i => i.tipo === 'hidratacion' && Agenda.aplicar(i, 'completada', {hora:i.horaActual}, 1400)); })), true);
  igual(Retos.diaOk('agua', diaCon('2026-11-27', it => Agenda.aplicar(it[0], 'completada', {hora:'09:00'}, 1400))), false);
});
prueba('Dormir a tu hora: hasta 30 minutos de diferencia (incluida la madrugada)', () => {
  igual(Retos.diaOk('dormir', diaCon('2026-11-27', it => Agenda.aplicar(it[2], 'completada', {hora:'22:50'}, 1400))), true);
  igual(Retos.diaOk('dormir', diaCon('2026-11-27', it => Agenda.aplicar(it[2], 'completada', {hora:'00:10'}, 1400))), false);
});
prueba('Sin bebidas azucaradas: un día con gaseosa no cuenta; sin registros no aplica', () => {
  igual(Retos.diaOk('sin_azucar', {comidas:[{momento:'almuerzo', modo:'alimentos', items:[{a:'arroz', n:1}, {a:'gaseosa', n:1}]}]}), false);
  igual(Retos.diaOk('sin_azucar', {comidas:[]}), null);
});
prueba('Proteína en el desayuno: 2 huevos y arepa cuentan (≥ 15 g)', () => {
  igual(Retos.diaOk('proteina_desayuno', {comidas:[{momento:'desayuno', modo:'alimentos', items:[{a:'huevo', n:2}, {a:'arepa', n:1}, {a:'queso_campesino', n:0.5}]}]}), true);
  igual(Retos.diaOk('proteina_desayuno', {comidas:[{momento:'desayuno', modo:'alimentos', items:[{a:'pan', n:1}, {a:'tinto', n:1}]}]}), false);
});
prueba('Progreso del reto: 5 de 7 días lo supera; hoy no se cuenta como fallido', () => {
  const r = Retos.nuevo('agua', '2026-11-22'), porFecha = {};
  for (let k = 0; k < 6; k++) { const f = sumarDias('2026-11-22', k); porFecha[f] = diaCon(f, it => { if (k !== 2 && k !== 5) it.forEach(i => i.tipo === 'hidratacion' && Agenda.aplicar(i, 'completada', {hora:i.horaActual}, 1400)); }); }
  const pr = Retos.progreso(r, porFecha, '2026-11-27');
  igual(pr.logrados, 4); igual(pr.dias[5].ok, null); igual(pr.dias[6].ok, undefined); igual(pr.superado, false);
});
prueba('Sugiere retos donde hay espacio para mejorar y que apliquen', () => {
  const dias = [1,2,3,4,5,6,7].map(k => diaCon(sumarDias('2026-11-28', -k), it => it.forEach(i => i.tipo === 'hidratacion' && Agenda.aplicar(i, 'completada', {hora:i.horaActual}, 1400))));
  const s = Retos.sugeridos({dias, ayunoActivo:false, registra:false});
  cierto(!s.includes('agua') && s.includes('dormir') && !s.includes('ayuno') && !s.includes('sin_azucar'), s.join(','));
});

console.log('\nRacha y logros');
function diasRacha(hoy, patron){ return patron.map((ok, k) => { const f = sumarDias(hoy, -(k+1)), it = Agenda.generar(pl, f, null);
  if (ok) it.forEach(i => Agenda.aplicar(i, 'completada', {hora:i.horaActual}, 1400)); else Agenda.cerrarDia(it); return {fecha:f, items:it}; }); }
prueba('10 días cumplidos seguidos = racha de 10', () => igual(Racha.calcular(diasRacha('2026-11-28', Array(10).fill(true)), '2026-11-28', [], '2026-11-18').dias, 10));
prueba('Un mal día en la semana usa el comodín y la racha sigue', () => {
  const r = Racha.calcular(diasRacha('2026-11-28', [true, false, true, true, true]), '2026-11-28', [], '2026-11-23');
  igual(r.dias, 4); igual(r.comodinDisponible, false);
});
prueba('Dos malos días en la misma semana cortan la racha', () => {
  igual(Racha.calcular(diasRacha('2026-11-28', [true, false, true, false, true, true]), '2026-11-28', [], '2026-11-20').dias, 2);
});
prueba('Días sin nada programado no cuentan ni rompen', () => {
  const d = diasRacha('2026-11-28', [true, true, true]); d[1].items = [];
  igual(Racha.calcular(d, '2026-11-28', [], '2026-11-25').dias, 2);
});
prueba('Logros nuevos según el contexto, sin repetir los ya ganados', () => {
  const n = Logros.nuevos({racha:8, aguaSeguidos:0, comidasRegistradas:25, ayunosCompletos:3, retosSuperados:1, semanasConPeso:2, metasLogradas:0}, {comidas20:'2026-11-01'});
  igual(n.join(','), 'racha7,reto1');
});
prueba('Semanas seguidas con pesaje', () => igual(Logros.semanasConPeso([{fecha:'2026-11-27'}, {fecha:'2026-11-20'}, {fecha:'2026-11-12'}, {fecha:'2026-10-20'}], '2026-11-28'), 3));
prueba('Anillo del día por categorías', () => {
  const it = Agenda.generar(dia, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'07:30'}, 1400);
  const a = Anillo.calcular(it); igual(a.comida.t, 4); igual(a.comida.h, 1); igual(a.agua.t, 1); igual(a.total.t, 6);
});
prueba('Aviso de la revisión semanal el domingo a las 10:00 a. m.', () => {
  const p = Programador.planificar({fecha:'2026-11-28', items:[], plantillas:[], ahoraMs:msDe('2026-11-28','08:00'), prefs:prefsA, ayuno:{activo:false}, ayunos:[], revision:{vistas:{}}});
  igual(p.filter(n => n.tipo === 'revision').length, 1); igual(p.find(n => n.tipo === 'revision').at, msDe('2026-11-29','10:00'));
});
prueba('El lunes es el inicio de la semana del comodín', () => { igual(semanaDe('2026-11-29'), '2026-11-23'); igual(semanaDe('2026-11-30'), '2026-11-30'); });

console.log('\n'+(total - fallas)+' de '+total+' pruebas superadas'+(fallas ? ', '+fallas+' fallidas' : '')+'.\n');
process.exitCode = fallas ? 1 : 0;
