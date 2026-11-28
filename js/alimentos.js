/* VITALIA · Base de alimentos colombianos
   Valores aproximados por porción casera (kcal, proteína, carbohidratos y grasa en gramos),
   preparados de forma típica. Referencia: Tabla de Composición de Alimentos Colombianos (ICBF)
   y tablas internacionales. PENDIENTE: verificar cada valor con la edición vigente de la tabla
   del ICBF antes de usar la app con otras personas.

   Campos: n nombre · g grupo · u/up unidad singular/plural · de «de + nombre» al mostrar
           por medida de referencia · k kcal · p proteína · c carbohidratos · gr grasa
           t etiquetas para preferencias (carne, cerdo, pescado, lacteo, huevo) · v manos de verdura */
'use strict';
var ALIMENTOS = {
  // Cereales, tubérculos y plátanos
  arroz:            {n:'arroz blanco', g:'cereal', u:'pocillo', up:'pocillos', de:true, por:'150 g cocido', k:195, p:4, c:42, gr:0.5},
  arepa:            {n:'arepa de maíz', g:'cereal', u:'arepa mediana', up:'arepas medianas', de:false, por:'80 g', k:150, p:3.5, c:30, gr:1.5},
  arepa_queso:      {n:'arepa de queso', g:'cereal', u:'arepa de queso', up:'arepas de queso', de:false, por:'100 g', k:270, p:9, c:32, gr:12, t:['lacteo']},
  pan:              {n:'pan blanco', g:'cereal', u:'pan', up:'panes', de:false, por:'40 g', k:110, p:3.5, c:20, gr:1.5},
  pan_integral:     {n:'pan integral', g:'cereal', u:'tajada', up:'tajadas', de:true, por:'30 g', k:75, p:3.5, c:13, gr:1},
  papa:             {n:'papa cocida', g:'cereal', u:'papa mediana', up:'papas medianas', de:false, por:'150 g', k:115, p:3, c:26, gr:0.2},
  papa_criolla: {n:'papa criolla', g:'cereal', u:'papa criolla', up:'papas criollas', de:false, por:'20 g', k:20, p:0.4, c:4.4, gr:0},
  yuca:             {n:'yuca cocida', g:'cereal', u:'trozo mediano', up:'trozos medianos', de:true, por:'100 g', k:160, p:1.4, c:38, gr:0.3},
  maduro_cocido: {n:'plátano maduro cocido o asado', g:'cereal', u:'plátano maduro cocido', up:'plátanos maduros cocidos', de:false, por:'200 g', k:240, p:2, c:62, gr:0.4},
  maduro_frito: {n:'maduro frito', g:'cereal', u:'tajada de maduro frito', up:'tajadas de maduro frito', de:false, por:'20 g', k:52, p:0.25, c:9, gr:2},
  patacon:          {n:'patacón', g:'cereal', u:'patacón', up:'patacones', de:false, por:'35 g', k:100, p:0.5, c:15, gr:4.5},
  pasta:            {n:'pasta cocida', g:'cereal', u:'pocillo', up:'pocillos', de:true, por:'140 g', k:220, p:8, c:43, gr:1.3},
  avena: {n:'avena en hojuelas', g:'cereal', u:'cucharada', up:'cucharadas', de:true, por:'10 g', k:38, p:1.3, c:6.7, gr:0.7},
  mazorca:          {n:'mazorca cocida', g:'cereal', u:'mazorca', up:'mazorcas', de:false, por:'1 mediana', k:130, p:4.5, c:27, gr:1.5},
  galletas: {n:'galletas de soda', g:'cereal', u:'galleta de soda', up:'galletas de soda', de:false, por:'6 g', k:27, p:0.6, c:4.5, gr:0.75},
  calentado:        {n:'calentado (arroz con fríjol)', g:'cereal', u:'porción', up:'porciones', de:true, por:'250 g', k:400, p:13, c:60, gr:11},
  arroz_con_pollo:  {n:'arroz con pollo', g:'preparacion', u:'plato', up:'platos', de:true, por:'300 g', k:450, p:25, c:55, gr:13, t:['carne']},
  // Panadería y fritos
  pandebono:        {n:'pandebono', g:'cereal', u:'pandebono', up:'pandebonos', de:false, por:'50 g', k:170, p:5, c:20, gr:8, t:['lacteo']},
  almojabana:       {n:'almojábana', g:'cereal', u:'almojábana', up:'almojábanas', de:false, por:'60 g', k:190, p:7, c:22, gr:8, t:['lacteo']},
  bunuelo:          {n:'buñuelo', g:'cereal', u:'buñuelo', up:'buñuelos', de:false, por:'50 g', k:190, p:5, c:18, gr:11, t:['lacteo']},
  empanada:         {n:'empanada frita', g:'cereal', u:'empanada', up:'empanadas', de:false, por:'80 g', k:230, p:6, c:22, gr:13, t:['carne']},
  tamal: {n:'tamal tolimense', g:'preparacion', u:'tamal tolimense', up:'tamales tolimenses', de:false, por:'350 g', k:550, p:25, c:45, gr:30, t:['carne','cerdo']},
  // Leguminosas
  frijol:           {n:'fríjol guisado', g:'leguminosa', u:'pocillo', up:'pocillos', de:true, por:'180 g', k:250, p:14, c:40, gr:4},
  lenteja:          {n:'lenteja guisada', g:'leguminosa', u:'pocillo', up:'pocillos', de:true, por:'180 g', k:230, p:16, c:36, gr:3},
  garbanzo:         {n:'garbanzo guisado', g:'leguminosa', u:'pocillo', up:'pocillos', de:true, por:'160 g', k:260, p:14, c:43, gr:4},
  arveja: {n:'arveja verde', g:'leguminosa', u:'pocillo', up:'pocillos', de:true, por:'160 g', k:130, p:9, c:22, gr:0.6},
  // Proteínas
  huevo:            {n:'huevo cocido o tibio', g:'proteina', u:'huevo', up:'huevos', de:false, por:'50 g', k:72, p:6.3, c:0.4, gr:5, t:['huevo']},
  huevo_frito:      {n:'huevo frito', g:'proteina', u:'huevo frito', up:'huevos fritos', de:false, por:'50 g', k:95, p:6.3, c:0.4, gr:7.5, t:['huevo']},
  pechuga: {n:'pechuga a la plancha', g:'proteina', u:'palma', up:'palmas', de:true, por:'120 g', k:200, p:37, c:0, gr:4.5, t:['carne']},
  pollo_guisado:    {n:'pollo guisado', g:'proteina', u:'presa', up:'presas', de:true, por:'120 g sin hueso', k:230, p:28, c:2, gr:12, t:['carne']},
  carne_asada: {n:'carne de res asada', g:'proteina', u:'palma', up:'palmas', de:true, por:'120 g', k:250, p:33, c:0, gr:13, t:['carne']},
  carne_molida: {n:'carne molida guisada', g:'proteina', u:'pocillo', up:'pocillos', de:true, por:'200 g', k:440, p:44, c:4, gr:28, t:['carne']},
  higado:           {n:'hígado de res', g:'proteina', u:'porción', up:'porciones', de:true, por:'100 g', k:175, p:27, c:5, gr:5, t:['carne']},
  cerdo: {n:'lomo de cerdo', g:'proteina', u:'palma', up:'palmas', de:true, por:'120 g', k:230, p:32, c:0, gr:11, t:['carne','cerdo']},
  chicharron:       {n:'chicharrón', g:'proteina', u:'porción', up:'porciones', de:true, por:'50 g', k:270, p:15, c:0, gr:23, t:['carne','cerdo']},
  chorizo:          {n:'chorizo', g:'proteina', u:'chorizo', up:'chorizos', de:false, por:'60 g', k:230, p:11, c:2, gr:20, t:['carne','cerdo']},
  salchicha:        {n:'salchicha', g:'proteina', u:'salchicha', up:'salchichas', de:false, por:'40 g', k:120, p:5, c:2, gr:10, t:['carne','cerdo']},
  tilapia:          {n:'tilapia a la plancha', g:'proteina', u:'filete', up:'filetes', de:true, por:'150 g', k:190, p:39, c:0, gr:4, t:['pescado']},
  mojarra:          {n:'mojarra frita', g:'proteina', u:'mojarra mediana', up:'mojarras medianas', de:false, por:'200 g comestible', k:450, p:40, c:6, gr:29, t:['pescado']},
  atun:             {n:'atún en agua', g:'proteina', u:'lata', up:'latas', de:true, por:'120 g escurrido', k:130, p:29, c:0, gr:1, t:['pescado']},
  sardinas: {n:'sardinas en tomate', g:'proteina', u:'lata', up:'latas', de:true, por:'200 g', k:360, p:36, c:4, gr:22, t:['pescado']},
  // Lácteos
  queso_campesino:  {n:'queso campesino', g:'lacteo', u:'tajada', up:'tajadas', de:true, por:'40 g', k:100, p:7, c:1, gr:7.5, t:['lacteo']},
  cuajada:          {n:'cuajada', g:'lacteo', u:'porción', up:'porciones', de:true, por:'50 g', k:90, p:7, c:2, gr:6, t:['lacteo']},
  leche:            {n:'leche entera', g:'lacteo', u:'vaso', up:'vasos', de:true, por:'200 ml', k:125, p:6.4, c:9.6, gr:6.6, t:['lacteo']},
  leche_descremada: {n:'leche descremada', g:'lacteo', u:'vaso', up:'vasos', de:true, por:'200 ml', k:70, p:7, c:10, gr:0.4, t:['lacteo']},
  kumis:            {n:'kumis', g:'lacteo', u:'vaso', up:'vasos', de:true, por:'200 ml', k:140, p:6, c:20, gr:4, t:['lacteo']},
  yogur:            {n:'yogur natural sin azúcar', g:'lacteo', u:'vaso', up:'vasos', de:true, por:'200 g', k:120, p:7, c:9, gr:6, t:['lacteo']},
  yogur_griego:     {n:'yogur griego natural', g:'lacteo', u:'pote', up:'potes', de:true, por:'150 g', k:130, p:13, c:6, gr:6, t:['lacteo']},
  // Verduras (v = manos de verdura por porción)
  ensalada:         {n:'ensalada de lechuga, tomate y cebolla', g:'verdura', u:'plato pequeño', up:'platos pequeños', de:true, por:'100 g, sin aderezo', k:20, p:1, c:4, gr:0.2, v:1},
  ensalada_repollo: {n:'ensalada de repollo y zanahoria', g:'verdura', u:'porción', up:'porciones', de:true, por:'100 g, sin aderezo', k:30, p:1, c:6, gr:0.2, v:1},
  verduras:         {n:'verduras salteadas (habichuela, zanahoria)', g:'verdura', u:'pocillo', up:'pocillos', de:true, por:'120 g', k:60, p:2, c:9, gr:2.5, v:1},
  brocoli:          {n:'brócoli cocido', g:'verdura', u:'pocillo', up:'pocillos', de:true, por:'90 g', k:30, p:2.5, c:6, gr:0.3, v:1},
  ahuyama:          {n:'ahuyama cocida', g:'verdura', u:'pocillo', up:'pocillos', de:true, por:'150 g', k:45, p:1.5, c:11, gr:0.2, v:1},
  tomate:           {n:'tomate', g:'verdura', u:'tomate mediano', up:'tomates medianos', de:false, por:'120 g', k:22, p:1, c:5, gr:0.2, v:0.5},
  hogao:            {n:'hogao', g:'verdura', u:'cucharada', up:'cucharadas', de:true, por:'20 g', k:25, p:0.3, c:2, gr:2, v:0.2},
  sopa_verduras:    {n:'sopa de verduras', g:'verdura', u:'plato', up:'platos', de:true, por:'300 ml', k:90, p:3, c:14, gr:2.5, v:1},
  // Frutas
  banano:           {n:'banano', g:'fruta', u:'banano mediano', up:'bananos medianos', de:false, por:'120 g', k:105, p:1.3, c:27, gr:0.4},
  manzana:          {n:'manzana', g:'fruta', u:'manzana mediana', up:'manzanas medianas', de:false, por:'150 g', k:80, p:0.4, c:21, gr:0.3},
  naranja:          {n:'naranja', g:'fruta', u:'naranja mediana', up:'naranjas medianas', de:false, por:'150 g', k:70, p:1.4, c:17, gr:0.2},
  mandarina:        {n:'mandarina', g:'fruta', u:'mandarina', up:'mandarinas', de:false, por:'90 g', k:45, p:0.7, c:12, gr:0.3},
  papaya:           {n:'papaya', g:'fruta', u:'pocillo', up:'pocillos', de:true, por:'150 g', k:65, p:0.7, c:16, gr:0.4},
  mango: {n:'mango', g:'fruta', u:'mango', up:'mangos', de:false, por:'240 g', k:150, p:2, c:36, gr:0.8},
  pina:             {n:'piña', g:'fruta', u:'tajada', up:'tajadas', de:true, por:'120 g', k:60, p:0.6, c:16, gr:0.1},
  guayaba: {n:'guayaba', g:'fruta', u:'guayaba', up:'guayabas', de:false, por:'55 g', k:37, p:1.4, c:8, gr:0.5},
  fresas:           {n:'fresas', g:'fruta', u:'pocillo', up:'pocillos', de:true, por:'150 g', k:50, p:1, c:12, gr:0.5},
  uchuvas:          {n:'uchuvas', g:'fruta', u:'pocillo', up:'pocillos', de:true, por:'140 g', k:75, p:2.5, c:16, gr:1},
  // Bebidas
  tinto:            {n:'tinto sin azúcar', g:'bebida', u:'pocillo', up:'pocillos', de:true, por:'100 ml', k:2, p:0.1, c:0, gr:0},
  cafe_leche:       {n:'café con leche sin azúcar', g:'bebida', u:'pocillo', up:'pocillos', de:true, por:'200 ml', k:65, p:3.5, c:5, gr:3.5, t:['lacteo']},
  chocolate:        {n:'chocolate en leche', g:'bebida', u:'pocillo', up:'pocillos', de:true, por:'200 ml', k:190, p:7, c:22, gr:8, t:['lacteo']},
  aguapanela:       {n:'aguapanela', g:'bebida', u:'vaso', up:'vasos', de:true, por:'250 ml', k:95, p:0, c:24, gr:0},
  jugo_azucar:      {n:'jugo natural en agua con azúcar', g:'bebida', u:'vaso', up:'vasos', de:true, por:'250 ml', k:120, p:0.5, c:30, gr:0},
  jugo_sin_azucar:  {n:'jugo natural en agua sin azúcar', g:'bebida', u:'vaso', up:'vasos', de:true, por:'250 ml', k:50, p:0.5, c:12, gr:0},
  gaseosa:          {n:'gaseosa', g:'bebida', u:'vaso', up:'vasos', de:true, por:'250 ml', k:105, p:0, c:26, gr:0},
  cerveza:          {n:'cerveza', g:'bebida', u:'lata', up:'latas', de:true, por:'330 ml', k:140, p:1.5, c:11, gr:0},
  azucar:           {n:'azúcar o panela', g:'dulce', u:'cucharadita', up:'cucharaditas', de:true, por:'5 g', k:20, p:0, c:5, gr:0},
  // Grasas, dulces y paquetes
  aguacate: {n:'aguacate', g:'grasa', u:'aguacate mediano', up:'aguacates medianos', de:false, por:'200 g', k:320, p:4, c:17, gr:30},
  aceite:           {n:'aceite', g:'grasa', u:'cucharadita', up:'cucharaditas', de:true, por:'5 ml', k:45, p:0, c:0, gr:5},
  mantequilla:      {n:'mantequilla', g:'grasa', u:'cucharadita', up:'cucharaditas', de:true, por:'5 g', k:36, p:0, c:0, gr:4, t:['lacteo']},
  mani:             {n:'maní', g:'grasa', u:'puñado', up:'puñados', de:true, por:'30 g', k:170, p:7, c:5, gr:14},
  almendras:        {n:'almendras', g:'grasa', u:'puñado', up:'puñados', de:true, por:'25 g', k:145, p:5, c:5, gr:12},
  mayonesa:         {n:'mayonesa', g:'grasa', u:'cucharada', up:'cucharadas', de:true, por:'15 g', k:100, p:0.2, c:0.5, gr:11, t:['huevo']},
  arequipe:         {n:'arequipe', g:'dulce', u:'cucharada', up:'cucharadas', de:true, por:'20 g', k:65, p:1.5, c:11, gr:2, t:['lacteo']},
  bocadillo:        {n:'bocadillo', g:'dulce', u:'bocadillo', up:'bocadillos', de:false, por:'30 g', k:90, p:0.2, c:22, gr:0},
  paquete_papas: {n:'papas fritas', g:'dulce', u:'paquete pequeño', up:'paquetes pequeños', de:true, por:'30 g', k:160, p:2, c:15, gr:10},
  // Sopas y preparaciones
  ajiaco:           {n:'ajiaco con pollo', g:'preparacion', u:'plato', up:'platos', de:true, por:'400 ml, sin crema', k:380, p:25, c:45, gr:9, t:['carne'], v:0.5},
  sancocho:         {n:'sancocho de gallina', g:'preparacion', u:'plato', up:'platos', de:true, por:'450 ml', k:420, p:28, c:50, gr:11, t:['carne'], v:0.5},
  caldo_costilla:   {n:'caldo de costilla', g:'preparacion', u:'plato', up:'platos', de:true, por:'400 ml', k:300, p:20, c:20, gr:15, t:['carne']},
  changua:          {n:'changua con huevo', g:'preparacion', u:'plato', up:'platos', de:true, por:'300 ml', k:220, p:13, c:10, gr:13, t:['lacteo','huevo']}
};

/* Platos típicos para registrar en dos toques. La persona puede ajustar cada componente. */
var PLATOS = [
  {id:'corrientazo',      n:'Corrientazo',                          m:['almuerzo','cena'],    comp:[['sopa_verduras',1],['arroz',1],['frijol',0.5],['carne_asada',1],['ensalada',1],['maduro_frito',2],['jugo_azucar',1]]},
  {id:'pericos',          n:'Huevos pericos con arepa',             m:['desayuno','cena'],    comp:[['huevo',2],['hogao',1],['aceite',1],['arepa',1],['cafe_leche',1]]},
  {id:'arepa_queso_cafe', n:'Arepa con queso y café con leche',     m:['desayuno','merienda'],comp:[['arepa',1],['queso_campesino',1],['mantequilla',1],['cafe_leche',1]]},
  {id:'calentado',        n:'Calentado con huevo',                  m:['desayuno'],           comp:[['calentado',1],['huevo_frito',1],['arepa',1],['chocolate',1]]},
  {id:'changua',          n:'Changua con almojábana',               m:['desayuno'],           comp:[['changua',1],['almojabana',1]]},
  {id:'tamal',            n:'Tamal con chocolate',                  m:['desayuno','cena'],    comp:[['tamal',1],['chocolate',1],['pan',1]]},
  {id:'avena_banano',     n:'Avena con leche y banano',             m:['desayuno','merienda'],comp:[['avena',3],['leche',1],['banano',1]]},
  {id:'bandeja',          n:'Bandeja paisa',                        m:['almuerzo'],           comp:[['arroz',1],['frijol',1],['carne_molida',0.5],['chicharron',1],['chorizo',1],['huevo_frito',1],['arepa',1],['maduro_frito',4],['aguacate',0.25]]},
  {id:'ajiaco',           n:'Ajiaco',                               m:['almuerzo','cena'],    comp:[['ajiaco',1],['arroz',0.5],['aguacate',0.25]]},
  {id:'sancocho',         n:'Sancocho',                             m:['almuerzo'],           comp:[['sancocho',1],['arroz',0.5],['aguacate',0.25]]},
  {id:'caldo',            n:'Caldo de costilla con arepa',          m:['desayuno'],           comp:[['caldo_costilla',1],['arepa',1],['cafe_leche',1]]},
  {id:'arroz_pollo',      n:'Arroz con pollo',                      m:['almuerzo','cena'],    comp:[['arroz_con_pollo',1],['ensalada',1],['gaseosa',1]]},
  {id:'pescado',          n:'Pescado frito con patacón',            m:['almuerzo'],           comp:[['mojarra',1],['patacon',2],['arroz',1],['ensalada',1],['jugo_azucar',1]]},
  {id:'empanadas',        n:'Empanadas',                            m:['merienda','cena'],    comp:[['empanada',2]]},
  {id:'pan_queso',        n:'Pan con queso y café con leche',       m:['desayuno','merienda'],comp:[['pan',1],['queso_campesino',1],['cafe_leche',1]]},
  {id:'fruta',            n:'Fruta',                                m:['merienda','desayuno'],comp:[['banano',1]]},
  {id:'kumis',            n:'Kumis',                                m:['merienda'],           comp:[['kumis',1]]},
  {id:'pandebono_tinto',  n:'Pandebono con tinto',                  m:['merienda','desayuno'],comp:[['pandebono',1],['tinto',1]]}
];

/* Propuestas balanceadas para «¿Qué como ahora?». La tercera posición marca
   el componente cuya cantidad se ajusta a lo que te falta del día. */
var PROPUESTAS = [
  {id:'d_pericos',     n:'Huevos pericos con arepa y fruta',                 m:['desayuno'],          costo:'bajo',  comp:[['huevo',2],['hogao',1],['aceite',1],['arepa',1,true],['papaya',1]]},
  {id:'d_avena',       n:'Avena con leche descremada y banano',             m:['desayuno'],          costo:'bajo',  comp:[['avena',3,true],['leche_descremada',1],['banano',1]]},
  {id:'d_arepa_queso', n:'Arepa con queso campesino, huevo y café con leche',m:['desayuno'],         costo:'bajo',  comp:[['arepa',1,true],['queso_campesino',1],['huevo',1],['cafe_leche',1]]},
  {id:'d_griego',      n:'Yogur griego con fresas y maní',                  m:['desayuno','merienda'],costo:'medio',comp:[['yogur_griego',1],['fresas',1],['mani',0.5,true]]},
  {id:'d_calentado',   n:'Calentado pequeño con huevo y tinto',             m:['desayuno'],          costo:'bajo',  comp:[['calentado',0.5,true],['huevo',2],['tinto',1]]},
  {id:'a_pechuga',     n:'Pechuga a la plancha con arroz, ensalada y maduro',m:['almuerzo','cena'],  costo:'medio', comp:[['pechuga',1],['arroz',0.75,true],['maduro_cocido',0.25],['ensalada',1]]},
  {id:'a_lentejas',    n:'Lentejas con arroz, huevo y ensalada',            m:['almuerzo','cena'],   costo:'bajo',  comp:[['lenteja',1],['arroz',0.5,true],['huevo',1],['ensalada_repollo',1]]},
  {id:'a_tilapia',     n:'Tilapia a la plancha con papa y verduras',        m:['almuerzo','cena'],   costo:'medio', comp:[['tilapia',1],['papa',1,true],['verduras',1]]},
  {id:'a_carne',       n:'Carne asada con papa criolla y ensalada',         m:['almuerzo','cena'],   costo:'medio', comp:[['carne_asada',1],['papa_criolla',5,true],['ensalada',1]]},
  {id:'a_atun',        n:'Atún con arroz, tomate y aguacate',               m:['almuerzo','cena'],   costo:'bajo',  comp:[['atun',1],['arroz',0.75,true],['tomate',1],['aguacate',0.25]]},
  {id:'a_frijol',      n:'Fríjoles con arroz, huevo y ensalada',            m:['almuerzo'],          costo:'bajo',  comp:[['frijol',1],['arroz',0.5,true],['huevo',1],['ensalada',1]]},
  {id:'a_ajiaco',      n:'Ajiaco sin crema con aguacate',                   m:['almuerzo','cena'],   costo:'medio', comp:[['ajiaco',1],['aguacate',0.25],['arroz',0.25,true]]},
  {id:'a_pollo',       n:'Pollo guisado con yuca y brócoli',                m:['almuerzo','cena'],   costo:'bajo',  comp:[['pollo_guisado',1],['yuca',1,true],['brocoli',1]]},
  {id:'a_garbanzo',    n:'Garbanzos guisados con arroz y verduras',         m:['almuerzo','cena'],   costo:'bajo',  comp:[['garbanzo',1],['arroz',0.5,true],['verduras',1]]},
  {id:'c_sopa_huevo',  n:'Sopa de verduras con huevo y arepa',              m:['cena'],              costo:'bajo',  comp:[['sopa_verduras',1],['huevo',2],['arepa',1,true]]},
  {id:'m_kumis',       n:'Kumis',                                           m:['merienda'],          costo:'bajo',  comp:[['kumis',1,true]]},
  {id:'m_fruta_queso', n:'Fruta con queso campesino',                       m:['merienda'],          costo:'bajo',  comp:[['manzana',1],['queso_campesino',1,true]]},
  {id:'m_huevo_fruta', n:'Huevo cocido con mandarina',                      m:['merienda'],          costo:'bajo',  comp:[['huevo',1,true],['mandarina',1]]},
  {id:'m_mani',        n:'Un puñado de maní con una fruta',                 m:['merienda'],          costo:'bajo',  comp:[['mani',0.5,true],['guayaba',2]]},
  {id:'m_yogur',       n:'Yogur natural con papaya',                        m:['merienda'],          costo:'bajo',  comp:[['yogur',1,true],['papaya',1]]}
];
