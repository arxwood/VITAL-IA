/* VITALIA 1.0 · Núcleo
   Motor nutricional, motor de comportamiento (agenda, aprendizaje,
   recordatorios) y seguimiento. Sin interfaz ni almacenamiento:
   todo se comprueba con pruebas/nucleo.test.js. */
'use strict';
var VERSION = '1.0.0';

/* ---------- Utilidades ---------- */
var pad = function(n){ return String(n).padStart(2,'0'); };
var hoyKey = function(d){ d = d || new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
var fechaDeKey = function(k){ var p = k.split('-').map(Number); return new Date(p[0], p[1]-1, p[2], 12); };
var sumarDias = function(k, n){ var d = fechaDeKey(k); d.setDate(d.getDate()+n); return hoyKey(d); };
var diasEntre = function(a, b){ return Math.round((fechaDeKey(b) - fechaDeKey(a))/86400000); };
var aMin = function(hhmm){ var p = String(hhmm).split(':').map(Number); return p[0]*60+p[1]; };
var deMin = function(m){ m = Math.max(0, Math.min(1439, Math.round(m))); return pad(Math.floor(m/60))+':'+pad(m%60); };
var ahoraMin = function(){ var d = new Date(); return d.getHours()*60+d.getMinutes(); };
var redondear5 = function(m){ return Math.round(m/5)*5; };
var fmtHora = function(hhmm){ var p = String(hhmm).split(':').map(Number); var h = p[0], m = p[1]; var suf = h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'; var h12 = h % 12 === 0 ? 12 : h % 12; return h12+':'+pad(m)+'\u00a0'+suf; };
var fmtNum = function(n, dec){ dec = dec || 0; return Number(n).toLocaleString('es-CO', {minimumFractionDigits:dec, maximumFractionDigits:dec}); };
var num = function(v){ var n = parseFloat(String(v == null ? '' : v).replace(',','.')); return isNaN(n) ? NaN : n; };
var uid = function(){ return Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4); };
/* Cierra una frase con punto, salvo que ya termine en uno (por ejemplo «a. m.»). */
var frase = function(s){ return /[.!?]$/.test(s) ? s : s+'.'; };
var mediana = function(a){ if (!a.length) return NaN; var s = a.slice().sort(function(x,y){ return x-y; }); var m = Math.floor(s.length/2); return s.length % 2 ? s[m] : (s[m-1]+s[m])/2; };
var DIAS_CORTOS = ['D','L','M','X','J','V','S'];
var DIAS_LARGOS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
var TODOS_LOS_DIAS = [0,1,2,3,4,5,6];

/* ---------- Motor nutricional ---------- */
var FACTORES = {
  sedentario: {f:1.2,   t:'Sedentario', d:'Pasas casi todo el día sentado y casi no haces ejercicio.'},
  ligero:     {f:1.375, t:'Ligero',     d:'Caminas a diario o entrenas de 1 a 3 días por semana.'},
  moderado:   {f:1.55,  t:'Moderado',   d:'Entrenas de 3 a 5 días por semana.'},
  activo:     {f:1.725, t:'Activo',     d:'Entrenas fuerte 6 o 7 días por semana.'},
  muy_activo: {f:1.9,   t:'Muy activo', d:'Tienes un trabajo físico pesado o entrenas dos veces al día.'}
};

var Nutricion = {
  /* Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-7 */
  tmb: function(p){ return 10*p.peso + 6.25*p.estatura - 5*p.edad + (p.sexo === 'h' ? 5 : -161); },
  imc: function(peso, estatura){ var m = estatura/100; return peso/(m*m); },
  pesoParaImc: function(imc, estatura){ var m = estatura/100; return imc*m*m; },
  REGLAS: {deficitPct:0.20, deficitMax:500, pisoMujer:1200, pisoHombre:1500, proteinaGKg:1.6, grasaPct:0.30, imcRefProteina:25, imcMin:18.5},
  plan: function(p){
    var R = this.REGLAS;
    var tmb = this.tmb(p);
    var factor = FACTORES[p.actividad].f;
    var get = tmb*factor;
    var imc = this.imc(p.peso, p.estatura);
    var piso = p.sexo === 'h' ? R.pisoHombre : R.pisoMujer;
    var s = p.seguridad || {};
    var supervisado = !!(s.embarazo || s.lactancia || s.tca || s.medica);
    var avisos = [];
    var modo, objetivo, deficit = 0;

    if (supervisado) {
      modo = 'supervisado'; objetivo = get;
      avisos.push('Por lo que indicaste en la evaluación, VITALIA no te propone un déficit calórico. Abajo verás solo una estimación de tu gasto diario. Define tu objetivo de peso con tu médico o nutricionista.');
    } else if (imc < R.imcMin) {
      modo = 'mantener'; objetivo = get;
      avisos.push('Tu IMC actual está por debajo de 18,5, así que VITALIA no propone bajar de peso. Si te preocupa tu peso, conviene revisarlo con un profesional.');
    } else if (p.pesoObjetivo >= p.peso) {
      modo = 'mantener'; objetivo = get;
    } else {
      modo = 'bajar';
      if (get <= piso) {
        objetivo = get; deficit = 0;
        avisos.push('Tu gasto estimado ya está cerca del mínimo que VITALIA usa sin supervisión profesional, así que no te propone comer menos. Sumar actividad física es la vía más segura; un profesional puede orientarte mejor.');
      } else {
        deficit = Math.min(get*R.deficitPct, R.deficitMax);
        objetivo = get - deficit;
        if (objetivo < piso) {
          objetivo = piso; deficit = get - piso;
          avisos.push('Tu meta se ajustó a '+fmtNum(piso)+' kcal, el mínimo que VITALIA usa sin supervisión profesional.');
        }
      }
    }
    var pesoMinSano = this.pesoParaImc(R.imcMin, p.estatura);
    if (p.pesoObjetivo < pesoMinSano) {
      avisos.push('El peso objetivo que indicaste queda por debajo de un IMC de 18,5 (unos '+fmtNum(pesoMinSano,1)+' kg para tu estatura). Te recomiendo revisarlo con un profesional.');
    }
    objetivo = Math.round(objetivo/10)*10;
    var pesoRef = Math.min(p.peso, this.pesoParaImc(R.imcRefProteina, p.estatura));
    var proteina = Math.round(R.proteinaGKg*pesoRef);
    var grasa = Math.round(objetivo*R.grasaPct/9);
    var carbos = Math.max(0, Math.round((objetivo - proteina*4 - grasa*9)/4));
    return {tmb:tmb, factor:factor, get:get, imc:imc, piso:piso, modo:modo, deficit:deficit, objetivo:objetivo,
            pesoRef:pesoRef, proteina:proteina, grasa:grasa, carbos:carbos, avisos:avisos};
  }
};

/* ---------- Seguimiento de peso ----------
   Tendencia con media móvil exponencial que tiene en cuenta los días
   entre registros, para que un solo pesaje cuente poco. */
var Tendencia = {
  ALFA_DIARIO: 0.1,
  calcular: function(pesos){
    var orden = pesos.slice().sort(function(a,b){ return a.fecha < b.fecha ? -1 : 1; });
    var out = [], t = null, prev = null, self = this;
    orden.forEach(function(x){
      if (t === null) t = x.peso;
      else {
        var dias = Math.max(1, diasEntre(prev, x.fecha));
        var alfa = 1 - Math.pow(1 - self.ALFA_DIARIO, dias);
        t = t + alfa*(x.peso - t);
      }
      prev = x.fecha;
      out.push({fecha:x.fecha, peso:x.peso, tendencia:t});
    });
    return out;
  },
  /* Cambio de la tendencia en los últimos `dias`. Exige 14 días de
     historia y 4 registros para no concluir nada de un solo día. */
  cambio: function(serie, dias){
    if (serie.length < 4) return null;
    var ultimo = serie[serie.length-1];
    if (diasEntre(serie[0].fecha, ultimo.fecha) < 14) return null;
    var limite = sumarDias(ultimo.fecha, -dias);
    var base = null;
    for (var k = serie.length-1; k >= 0; k--) { if (serie[k].fecha <= limite) { base = serie[k]; break; } }
    if (!base) base = serie[0];
    return {desde:base.fecha, valor:ultimo.tendencia - base.tendencia, dias:diasEntre(base.fecha, ultimo.fecha)};
  }
};

/* ---------- Motor de comportamiento: agenda ---------- */
var TIPOS = {
  desayuno:    {n:'Desayuno',     q:'¿Ya desayunaste?',                hecho:'Ya desayuné',    curso:'Voy a desayunar',    no:'Hoy no desayuno', fin:'Terminé de desayunar'},
  almuerzo:    {n:'Almuerzo',     q:'¿Ya almorzaste?',                 hecho:'Ya almorcé',     curso:'Voy a almorzar',     no:'Hoy no almuerzo', fin:'Terminé de almorzar'},
  cena:        {n:'Cena',         q:'¿Ya cenaste?',                    hecho:'Ya cené',        curso:'Voy a cenar',        no:'Hoy no ceno',     fin:'Terminé de cenar'},
  merienda:    {n:'Merienda',     q:'¿Tomaste tu merienda?',           hecho:'Ya la tomé',     curso:'Voy a tomarla',      no:'Hoy no',          fin:'Ya la terminé'},
  hidratacion: {n:'Vaso de agua', q:'¿Tomaste un vaso de agua?',       hecho:'Sí, ya lo tomé', curso:'Voy por él',         no:'Ahora no',        fin:'Listo'},
  caminata:    {n:'Caminata',     q:'¿Saliste a caminar?',             hecho:'Ya caminé',      curso:'Voy a salir',        no:'Hoy no camino',   fin:'Terminé la caminata'},
  ejercicio:   {n:'Ejercicio',    q:'¿Hiciste tu rutina de ejercicio?', hecho:'Ya entrené',    curso:'Voy a empezar',      no:'Hoy no entreno',  fin:'Terminé la rutina'},
  descanso:    {n:'Ir a dormir',  q:'¿Ya te vas a descansar?',         hecho:'Ya me acosté',   curso:'Me estoy alistando', no:'Hoy no',          fin:'Ya me acosté'},
  personal:    {n:'Actividad',    q:null,                              hecho:'Ya lo hice',     curso:'Lo empiezo ahora',   no:'Hoy no',          fin:'Terminé'}
};
var FINALES = new Set(['completada','no_realizada','no_confirmada']);
var TRANS = {
  programada: ['en_curso','completada','pospuesta','no_realizada'],
  pendiente:  ['en_curso','completada','pospuesta','no_realizada'],
  pospuesta:  ['en_curso','completada','pospuesta','no_realizada'],
  en_curso:   ['completada','no_realizada']
};

var Agenda = {
  aplicaHoy: function(pl, fecha){ var dias = pl.dias || TODOS_LOS_DIAS; return dias.indexOf(fechaDeKey(fecha).getDay()) !== -1; },
  nueva: function(pl, fecha){
    return {id:uid(), plantillaId:pl.id, tipo:pl.tipo, nombre:pl.nombre, fecha:fecha,
            horaProgramada:pl.hora, horaActual:pl.hora, estado:'programada',
            horaReal:null, inicio:null, pospuestas:0, avisos:0, ultimoAviso:null};
  },
  /* desde (minutos): lo anterior no se crea; se usa el día en que se empieza. */
  generar: function(plantillas, fecha, desde){
    var self = this;
    return plantillas
      .filter(function(pl){ return self.aplicaHoy(pl, fecha) && (desde == null || aMin(pl.hora) >= desde); })
      .map(function(pl){ return self.nueva(pl, fecha); });
  },
  /* Al llegar su hora una actividad pasa a «por confirmar». Nunca a «hecha». */
  vencer: function(items, ahora){
    var cambios = [];
    items.forEach(function(i){
      if ((i.estado === 'programada' || i.estado === 'pospuesta') && aMin(i.horaActual) <= ahora) {
        cambios.push({i:i, de:i.estado}); i.estado = 'pendiente';
      }
    });
    return cambios;
  },
  /* Al terminar el día, lo que nadie confirmó queda «sin confirmar». */
  cerrarDia: function(items){
    var cambios = [];
    items.forEach(function(i){ if (!FINALES.has(i.estado)) { cambios.push({i:i, de:i.estado}); i.estado = 'no_confirmada'; } });
    return cambios;
  },
  puede: function(de, a){ return (TRANS[de] || []).indexOf(a) !== -1; },
  aplicar: function(i, a, opciones, ahora){
    opciones = opciones || {};
    if (!this.puede(i.estado, a)) return false;
    if (a === 'completada') {
      var h = opciones.hora || deMin(ahora);
      if (aMin(h) > ahora) return false;
      i.horaReal = h;
    }
    if (a === 'en_curso') i.inicio = deMin(ahora);
    if (a === 'pospuesta') {
      var base = Math.max(ahora, aMin(i.horaActual));
      i.horaActual = deMin(Math.min(1439, base + opciones.min));
      i.pospuestas += 1; i.avisos = 0; i.ultimoAviso = null;
    }
    i.estado = a;
    return true;
  },
  sincronizar: function(items, plantillas, fecha, desde){
    var self = this;
    var vigentes = plantillas.filter(function(pl){ return self.aplicaHoy(pl, fecha); });
    var ids = new Set(vigentes.map(function(p){ return p.id; }));
    var porPl = new Map(items.map(function(i){ return [i.plantillaId, i]; }));
    var out = items.filter(function(i){ return ids.has(i.plantillaId) || i.estado !== 'programada'; });
    vigentes.forEach(function(pl){
      var i = porPl.get(pl.id);
      if (i) {
        if (i.estado === 'programada') { i.tipo = pl.tipo; i.nombre = pl.nombre; i.horaProgramada = pl.hora; i.horaActual = pl.hora; }
      } else if (desde == null || aMin(pl.hora) >= desde) {
        out.push(self.nueva(pl, fecha));
      }
    });
    return out;
  },
  ordenar: function(items){ return items.slice().sort(function(a,b){ return aMin(a.horaActual) - aMin(b.horaActual); }); }
};

/* ---------- Recordatorios ----------
   Primer aviso al llegar la hora; luego se repite cada `intervalo`
   minutos hasta `reavisos` veces, y nunca más de `maxDia` en el día. */
var Recordatorios = {
  PREDETERMINADO: {notificaciones:false, intervalo:30, reavisos:1, maxDia:12},
  debeAvisar: function(i, ahora, prefs, avisosHoy){
    if (i.estado !== 'pendiente') return false;
    if (avisosHoy >= prefs.maxDia) return false;
    if ((i.avisos || 0) >= 1 + prefs.reavisos) return false;
    if (!i.ultimoAviso) return true;
    return ahora - aMin(i.ultimoAviso) >= prefs.intervalo;
  },
  marcar: function(i, ahora){ i.avisos = (i.avisos || 0) + 1; i.ultimoAviso = deMin(ahora); }
};

/* ---------- Aprendizaje de comportamiento ----------
   Reglas y estadística simple sobre los días guardados. */
var Aprendizaje = {
  REGLAS: {ventanaDias:14, minMuestras:5, umbralMin:20, consistencia:0.7, ventanaDificultad:7, minDificultad:5, pausaDias:7},
  /* dias: [{fecha, items}] de días ANTERIORES a hoy. */
  sugerencias: function(dias, plantillas, descartadas, hoy){
    var R = this.REGLAS, out = [];
    descartadas = descartadas || {};
    var recientes = dias.filter(function(d){ var n = diasEntre(d.fecha, hoy); return n > 0 && n <= R.ventanaDias; });
    plantillas.forEach(function(pl){
      var d = descartadas[pl.id];
      if (d && diasEntre(d, hoy) < R.pausaDias) return;
      var ocurrencias = [];
      recientes.forEach(function(dia){ dia.items.forEach(function(i){ if (i.plantillaId === pl.id) ocurrencias.push({fecha:dia.fecha, i:i}); }); });
      ocurrencias.sort(function(a,b){ return a.fecha < b.fecha ? 1 : -1; });

      // 1. El horario real se aleja de forma consistente del programado
      var reales = ocurrencias.filter(function(o){ return o.i.estado === 'completada' && o.i.horaReal; })
                              .map(function(o){ return aMin(o.i.horaReal); });
      if (reales.length >= R.minMuestras) {
        var med = mediana(reales), prog = aMin(pl.hora), delta = med - prog;
        var mismoLado = reales.filter(function(m){ return Math.sign(m - prog) === Math.sign(delta) && Math.abs(m - prog) >= 10; }).length;
        if (Math.abs(delta) >= R.umbralMin && mismoLado/reales.length >= R.consistencia) {
          var nueva = deMin(redondear5(med));
          if (nueva !== pl.hora) {
            out.push({tipo:'horario', plantillaId:pl.id, nombre:pl.nombre, actual:pl.hora, nueva:nueva, muestras:reales.length});
            return;
          }
        }
      }
      // 2. Una actividad que casi nunca se logra
      var ult = ocurrencias.slice(0, R.ventanaDificultad);
      if (ult.length >= R.ventanaDificultad) {
        var fallidas = ult.filter(function(o){ return o.i.estado === 'no_realizada' || o.i.estado === 'no_confirmada'; }).length;
        if (fallidas >= R.minDificultad) out.push({tipo:'dificultad', plantillaId:pl.id, nombre:pl.nombre, fallidas:fallidas, de:ult.length});
      }
    });
    return out;
  }
};

/* ---------- Cumplimiento (para Progreso) ---------- */
function resumenDia(items){
  var c = {total:items.length, hechas:0, noHechas:0, sinConfirmar:0};
  items.forEach(function(i){
    if (i.estado === 'completada') c.hechas++;
    else if (i.estado === 'no_realizada') c.noHechas++;
    else if (i.estado === 'no_confirmada') c.sinConfirmar++;
  });
  return c;
}

function plantillasDesde(d){
  var p = [];
  var add = function(tipo, hora, nombre){ p.push({id:uid(), tipo:tipo, nombre:nombre || TIPOS[tipo].n, hora:hora, dias:TODOS_LOS_DIAS.slice()}); };
  add('desayuno', d.horarios.desayuno);
  add('almuerzo', d.horarios.almuerzo);
  add('cena', d.horarios.cena);
  add('descanso', d.horarios.dormir);
  if (d.hidratacion) {
    add('hidratacion', deMin(aMin(d.horarios.desayuno) + 120));
    add('hidratacion', deMin(aMin(d.horarios.almuerzo) + 150));
  }
  if (d.merienda) add('merienda', d.meriendaHora);
  if (d.caminata) add('caminata', d.caminataHora, 'Caminata de '+d.caminataMin+' minutos');
  return p.sort(function(a,b){ return aMin(a.hora) - aMin(b.hora); });
}
