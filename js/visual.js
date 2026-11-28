/* VITALIA 1.4.1 · Visual
   Íconos propios (trazo de 24 px), ilustración de cordillera para la tarjeta «Ahora»,
   el plato balanceado, animaciones de progreso y celebraciones. Todo en SVG y CSS:
   funciona sin internet y respeta «reducir movimiento». */
'use strict';

/* ---------- Íconos ---------- */
var ICONOS = {
  desayuno:    '<path d="M5 10h11v3.5a5.5 5.5 0 0 1-5.5 5.5h0A5.5 5.5 0 0 1 5 13.5z"/><path d="M16 11.5h1.2a2.4 2.4 0 0 1 0 4.8H15.6"/><path d="M8.5 3.8c-.9 1 .9 2 0 3.2M12 3.8c-.9 1 .9 2 0 3.2"/>',
  almuerzo:    '<circle cx="12" cy="12.5" r="6.5"/><circle cx="12" cy="12.5" r="3.4"/><path d="M2.8 5v5.5M2.8 7.8h0M2.8 10.5v9M21.2 5c-1.4 1-1.8 3-1.8 5.5h1.8v9"/>',
  cena:        '<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z"/><path d="M9 20h6"/><path d="M9 7.5c-.8-1 .8-2 0-3M13 7.5c-.8-1 .8-2 0-3"/>',
  merienda:    '<path d="M12 7.5c-2.2-1.6-6.5-1.2-6.5 3.8 0 4.2 3.1 8.7 6.5 8.7s6.5-4.5 6.5-8.7c0-5-4.3-5.4-6.5-3.8z"/><path d="M12 7.5c0-2 1-3.4 3.2-3.8"/>',
  hidratacion: '<path d="M6 3.5h12l-1.6 17H7.6z"/><path d="M6.8 9.5c2.2-1 4.6 1 7 0 1-.4 2-.5 3.4-.2"/>',
  caminata:    '<path d="M4 16.5c2.3 0 3.1-6.5 6.2-6.5l2.1 3.2c2 1 5 1 7 2.2 1.6 1 1 3.6-1 3.6H5a1 1 0 0 1-1-1z"/><path d="M10.5 13.2l1.4-1M12.6 14.7l1.4-1.1"/>',
  ejercicio:   '<path d="M6.5 7.5v9M3.5 9.5v5M17.5 7.5v9M20.5 9.5v5M6.5 12h11"/>',
  descanso:    '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"/><path d="M15.5 4.5h3l-3 3h3"/>',
  personal:    '<circle cx="12" cy="12" r="8"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8"/>',
  hoy:         '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  agenda:      '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17h2"/>',
  progreso:    '<path d="M4 19.5h16"/><path d="M5.5 15.5l4-4.5 3.5 3 5.5-7"/><path d="M15 7h3.5v3.5"/>',
  plan:        '<path d="M5 19.5c0-8.5 5.3-14.5 14.5-14.5 0 9.2-6 14.5-14.5 14.5z"/><path d="M5 19.5l7.5-7.5"/>',
  perfil:      '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c1.5-4 4.6-6 8-6s6.5 2 8 6"/>',
  check:       '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  llama:       '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4.5-9.5C12.5 8 11 9 10 8 9 10 6 11.5 6 15a6 6 0 0 0 6 6z"/><path d="M12 21a2.5 2.5 0 0 0 2.5-2.5c0-1.7-1.5-2.5-2.5-4-1 1.5-2.5 2.3-2.5 4A2.5 2.5 0 0 0 12 21z"/>',
  reloj:       '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.8 1.8M9.5 2.8h5"/>',
  medalla:     '<circle cx="12" cy="15" r="5.5"/><path d="M8.6 10.6L6 3.5h3.4l2.6 5.2M15.4 10.6L18 3.5h-3.4L12 8.7"/><path d="M12 12.6l.8 1.6 1.7.2-1.3 1.2.4 1.7-1.6-.9-1.6.9.4-1.7-1.3-1.2 1.7-.2z"/>',
  corazon:     '<path d="M12 20s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.6 12 20 12 20z"/>',
  balanza:     '<path d="M5 20.5h14l-1.5-12h-11z"/><path d="M9 8.5a3 3 0 0 1 6 0"/><path d="M12 12v3"/>'
};
function icono(nombre, clase){
  return '<svg class="ico'+(clase ? ' '+clase : '')+'" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(ICONOS[nombre] || ICONOS.personal)+'</svg>';
}

/* ---------- Cordillera de la tarjeta «Ahora» ---------- */
function paisajeSVG(momento){
  var cielo = momento === 'manana'
    ? '<g class="astro"><circle cx="338" cy="112" r="30"/><g class="rayos"><path d="M338 66v-12M304 80l-8-9M372 80l8-9"/></g></g>'
    : momento === 'tarde'
    ? '<g class="astro"><circle cx="352" cy="58" r="20"/><path class="nube" d="M262 66a12 12 0 0 1 22-5 9 9 0 0 1 15 7h-41a5 5 0 0 1 4-2z"/></g>'
    : '<g class="astro"><path d="M344 52a22 22 0 1 0 22 29 18 18 0 0 1-22-29z"/><circle class="estrella" cx="286" cy="50" r="2"/><circle class="estrella e2" cx="306" cy="78" r="1.5"/><circle class="estrella e3" cx="384" cy="44" r="1.7"/></g>';
  return '<svg class="paisaje" viewBox="0 0 400 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">'+cielo+
    '<path class="cerro c1" d="M0 150V112l52-30 40 18 58-46 46 30 44-22 60 38 50-34 50 32v52z"/>'+
    '<path class="cerro c2" d="M0 150v-22l70-24 54 16 62-34 58 28 48-12 56 22 52-16v42z"/></svg>';
}

/* ---------- Plato balanceado ---------- */
function sector(cx, cy, r, a0, a1){
  if (a1 - a0 >= 359.9) return 'M'+cx+' '+(cy - r)+'A'+r+' '+r+' 0 1 1 '+(cx - 0.01)+' '+(cy - r)+'Z';
  var p = function(a){ var rad = (a - 90)*Math.PI/180; return (cx + r*Math.cos(rad)).toFixed(2)+' '+(cy + r*Math.sin(rad)).toFixed(2); };
  return 'M'+cx+' '+cy+'L'+p(a0)+'A'+r+' '+r+' 0 '+(a1 - a0 > 180 ? 1 : 0)+' 1 '+p(a1)+'Z';
}
/* Partes del plato a partir de las porciones de la mano. */
function partesPlato(m){
  var v = m.verdura || 0, p = m.proteina || 0, c = m.carbo || 0, t = v + p + c;
  if (!t) return null;
  return {verdura:v/t, proteina:p/t, carbo:c/t};
}
function platoSVG(partes, tam){
  tam = tam || 120;
  var cx = 60, cy = 60, r = 44, g = '', a = 0;
  var orden = [['verdura','var(--c-verdura)'], ['proteina','var(--c-proteina)'], ['carbo','var(--c-carbo)']];
  if (partes) orden.forEach(function(o){
    var ang = partes[o[0]]*360; if (ang < 0.5) return;
    g += '<path d="'+sector(cx, cy, r, a, a + ang)+'" fill="'+o[1]+'"/>'; a += ang;
  });
  // Guía del plato ideal: marcas en 0°, 180° y 270°
  var guia = [0, 180, 270].map(function(d){ var rad = (d - 90)*Math.PI/180;
    return '<path d="M'+(cx + 47*Math.cos(rad)).toFixed(1)+' '+(cy + 47*Math.sin(rad)).toFixed(1)+'L'+(cx + 55*Math.cos(rad)).toFixed(1)+' '+(cy + 55*Math.sin(rad)).toFixed(1)+'"/>'; }).join('');
  return '<svg class="plato" viewBox="0 0 120 120" width="'+tam+'" height="'+tam+'" aria-hidden="true">'+
    '<circle cx="60" cy="60" r="56" class="borde"/><circle cx="60" cy="60" r="46" class="fondo"/>'+g+'<g class="guia">'+guia+'</g></svg>';
}
var PLATO_IDEAL = {verdura:0.5, proteina:0.25, carbo:0.25};
function consejoPlato(pt){
  if (!pt) return '';
  if (pt.verdura < 0.3) return 'Le faltan verduras: busca que ocupen la mitad del plato.';
  if (pt.proteina < 0.15) return 'Le falta proteína: agrega huevo, pollo, carne, pescado, queso o fríjol.';
  if (pt.carbo > 0.45) return 'Mucho arroz, papa, arepa o plátano para un solo plato.';
  return 'Plato bien balanceado.';
}
function leyendaPlato(){
  return '<ul class="leyenda-plato"><li><i style="background:var(--c-verdura)"></i>Verduras, la mitad</li><li><i style="background:var(--c-proteina)"></i>Proteína, un cuarto</li><li><i style="background:var(--c-carbo)"></i>Carbohidratos, un cuarto</li></ul>';
}

/* ---------- Animaciones de progreso ----------
   Cada barra o arco recuerda su último valor y crece desde ahí. */
var Anim = {
  prev: {},
  reducido: function(){ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); },
  ancho: function(clave, pct){
    pct = Math.max(0, Math.min(100, pct));
    var p = this.prev[clave]; this.prev[clave] = pct;
    var desde = (p === undefined || this.reducido()) ? pct : p;
    return 'style="width:'+desde.toFixed(1)+'%"'+(desde !== pct ? ' data-anim-ancho="'+pct.toFixed(1)+'"' : '');
  },
  trazo: function(clave, pct, desdeCero){
    pct = Math.max(0, Math.min(100, pct));
    var p = this.prev[clave]; this.prev[clave] = pct;
    var desde = p === undefined ? (desdeCero ? 0 : pct) : p;
    if (this.reducido()) desde = pct;
    return 'style="stroke-dasharray:'+desde.toFixed(2)+' 100"'+(desde !== pct ? ' data-anim-trazo="'+pct.toFixed(2)+'"' : '');
  },
  aplicar: function(){
    var hay = document.querySelector('[data-anim-ancho],[data-anim-trazo]'); if (!hay) return;
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      document.querySelectorAll('[data-anim-ancho]').forEach(function(el){ el.style.width = el.getAttribute('data-anim-ancho')+'%'; el.removeAttribute('data-anim-ancho'); });
      document.querySelectorAll('[data-anim-trazo]').forEach(function(el){ el.style.strokeDasharray = el.getAttribute('data-anim-trazo')+' 100'; el.removeAttribute('data-anim-trazo'); });
    }); });
  }
};

/* ---------- Celebraciones y vibración ---------- */
function vibrar(patron){ try { if (navigator.vibrate) navigator.vibrate(patron); } catch (e) {} }
function celebrar(){
  vibrar([14, 50, 14]);
  if (Anim.reducido()) return;
  var cont = document.createElement('div'); cont.className = 'confeti'; cont.setAttribute('aria-hidden', 'true');
  var colores = ['var(--accent)', 'var(--c-carbo)', 'var(--c-agua)', 'var(--c-proteina)', 'var(--c-verdura)'];
  for (var k = 0; k < 26; k++) {
    var s = document.createElement('i');
    s.style.left = (8 + Math.random()*84)+'%';
    s.style.background = colores[k % colores.length];
    s.style.animationDelay = (Math.random()*0.25).toFixed(2)+'s';
    s.style.setProperty('--x', ((Math.random() - 0.5)*120).toFixed(0)+'px');
    s.style.setProperty('--r', (Math.random()*540 - 270).toFixed(0)+'deg');
    if (k % 3 === 0) s.className = 'hoja';
    cont.appendChild(s);
  }
  document.body.appendChild(cont);
  setTimeout(function(){ cont.remove(); }, 1700);
}
