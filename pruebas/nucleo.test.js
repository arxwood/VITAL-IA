/* Pruebas del núcleo de VITALIA. Ejecutar con:  node pruebas/nucleo.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({console, Set, Map, Math, Date, Number, String, Object, Array, isNaN, parseFloat});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'nucleo.js'), 'utf8'), ctx);
const {Nutricion, Agenda, Recordatorios, Aprendizaje, Tendencia, aMin, deMin, fmtHora, frase, sumarDias, plantillasDesde, resumenDia} = ctx;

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
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:00'));
  igual(it[0].estado, 'pendiente'); igual(it[1].estado, 'programada');
});
prueba('Una hora después sigue «pendiente» si nadie responde', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:00')); Agenda.vencer(it, aMin('09:00'));
  igual(it[0].estado, 'pendiente');
});
prueba('Transiciones inválidas se rechazan', () => {
  const it = Agenda.generar(pl, '2026-11-27', null);
  igual(Agenda.aplicar(it[0], 'no_confirmada', {}, 500), false);
  Agenda.aplicar(it[0], 'completada', {}, 500); igual(Agenda.aplicar(it[0], 'pospuesta', {min:15}, 500), false);
});
prueba('No se puede registrar una hora real futura', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); igual(Agenda.aplicar(it[0], 'completada', {hora:'09:00'}, aMin('08:30')), false);
});
prueba('Posponer 30 min desde las 8:05 → 8:35 y vuelve a preguntar', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:01'));
  Agenda.aplicar(it[0], 'pospuesta', {min:30}, aMin('08:05')); igual(it[0].horaActual, '08:35'); igual(it[0].pospuestas, 1);
  Agenda.vencer(it, aMin('08:34')); igual(it[0].estado, 'pospuesta'); Agenda.vencer(it, aMin('08:35')); igual(it[0].estado, 'pendiente');
});
prueba('Posponer cerca de medianoche no pasa de 23:59', () => {
  const it = Agenda.generar([{id:'c', tipo:'cena', nombre:'Cena', hora:'23:30'}], '2026-11-27', null);
  Agenda.aplicar(it[0], 'pospuesta', {min:60}, aMin('23:40')); igual(it[0].horaActual, '23:59');
});
prueba('Cierre del día: lo no respondido queda «sin confirmar»; lo hecho se conserva', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:10'}, aMin('08:20'));
  Agenda.cerrarDia(it); igual(it[0].estado, 'completada'); igual(it[1].estado, 'no_confirmada');
});
prueba('El primer día no crea lo que ya pasó', () => igual(Agenda.generar(pl, '2026-11-27', aMin('10:00')).length, 1));
prueba('Respeta los días de la semana (27/11/2026 es viernes)', () => {
  const p = [{id:'x', tipo:'ejercicio', nombre:'Gimnasio', hora:'18:00', dias:[1,3,5]}, {id:'y', tipo:'caminata', nombre:'Caminata', hora:'07:00', dias:[0,6]}];
  const it = Agenda.generar(p, '2026-11-27', null); igual(it.length, 1); igual(it[0].plantillaId, 'x');
});
prueba('Sincronizar: agrega nuevas, quita programadas eliminadas, conserva respondidas', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:00'}, aMin('08:10'));
  const s = Agenda.sincronizar(it, [{id:'c', tipo:'cena', nombre:'Cena', hora:'19:00'}], '2026-11-27', aMin('09:00'));
  igual(s.length, 2); cierto(s.some(i => i.plantillaId === 'a'), 'conserva la hecha'); cierto(s.some(i => i.plantillaId === 'c'), 'agrega');
});

console.log('\nRecordatorios');
const prefs = {notificaciones:true, intervalo:30, reavisos:1, maxDia:12};
prueba('Primer aviso al quedar pendiente, re-aviso a los 30 min y luego para', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], aMin('08:00'), prefs, 0), true); Recordatorios.marcar(it[0], aMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], aMin('08:20'), prefs, 1), false);
  igual(Recordatorios.debeAvisar(it[0], aMin('08:30'), prefs, 1), true); Recordatorios.marcar(it[0], aMin('08:30'));
  igual(Recordatorios.debeAvisar(it[0], aMin('10:00'), prefs, 2), false);
});
prueba('Respeta el máximo de avisos del día', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:00'));
  igual(Recordatorios.debeAvisar(it[0], aMin('08:00'), prefs, 12), false);
});
prueba('No avisa de lo que ya se respondió', () => {
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.vencer(it, aMin('08:00')); Agenda.aplicar(it[0], 'no_realizada', {}, aMin('08:01'));
  igual(Recordatorios.debeAvisar(it[0], aMin('09:00'), prefs, 0), false);
});

console.log('\nAprendizaje');
function historial(hoy, n, fn){ const out = []; for (let k = 1; k <= n; k++) { const f = sumarDias(hoy, -k); const it = Agenda.generar(pl, f, null); fn(it, k); out.push({fecha:f, items:it}); } return out; }
prueba('Desayuno real hacia las 8:45 durante 7 días → sugiere 8:45', () => {
  const h = historial('2026-11-27', 7, (it, k) => Agenda.aplicar(it[0], 'completada', {hora:deMin(aMin('08:40') + (k % 3)*5)}, aMin('09:00')));
  const s = Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.plantillaId === 'a');
  igual(s.length, 1); igual(s[0].tipo, 'horario'); igual(s[0].nueva, '08:45');
});
prueba('Con menos de 5 registros no sugiere nada', () => {
  const h = historial('2026-11-27', 4, it => Agenda.aplicar(it[0], 'completada', {hora:'08:45'}, aMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.tipo === 'horario').length, 0);
});
prueba('Horarios dispersos (sin patrón) no generan sugerencia', () => {
  const horas = ['07:30','08:40','07:45','08:50','07:40','08:45','07:35'];
  const h = historial('2026-11-27', 7, (it, k) => Agenda.aplicar(it[0], 'completada', {hora:horas[k-1]}, aMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {}, '2026-11-27').filter(x => x.plantillaId === 'a' && x.tipo === 'horario').length, 0);
});
prueba('Una sugerencia descartada no vuelve antes de 7 días', () => {
  const h = historial('2026-11-27', 7, it => Agenda.aplicar(it[0], 'completada', {hora:'08:45'}, aMin('09:00')));
  igual(Aprendizaje.sugerencias(h, pl, {a:'2026-11-25'}, '2026-11-27').filter(x => x.plantillaId === 'a').length, 0);
  igual(Aprendizaje.sugerencias(h, pl, {a:'2026-11-19'}, '2026-11-27').filter(x => x.plantillaId === 'a').length, 1);
});
prueba('Actividad no lograda 5 de 7 días → propone revisarla', () => {
  const h = historial('2026-11-27', 7, (it, k) => { if (k <= 5) Agenda.cerrarDia(it); else Agenda.aplicar(it[1], 'completada', {hora:'12:30'}, aMin('13:00')); });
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
  const it = Agenda.generar(pl, '2026-11-27', null); Agenda.aplicar(it[0], 'completada', {hora:'08:00'}, aMin('08:00')); Agenda.cerrarDia(it);
  const r = resumenDia(it); igual(r.hechas, 1); igual(r.sinConfirmar, 1);
});

console.log('\n'+(total - fallas)+' de '+total+' pruebas superadas'+(fallas ? ', '+fallas+' fallidas' : '')+'.\n');
process.exitCode = fallas ? 1 : 0;
