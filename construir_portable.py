"""Genera vitalia-portable.html: un solo archivo con todo incluido,
para abrir con doble clic sin servidor (sin modo offline ni instalación)."""
import re, base64, pathlib
raiz = pathlib.Path(__file__).parent
html = (raiz/'index.html').read_text(encoding='utf-8')
css = (raiz/'css/estilos.css').read_text(encoding='utf-8')
nucleo = (raiz/'js/alimentos.js').read_text(encoding='utf-8') + '\n' + (raiz/'js/nucleo.js').read_text(encoding='utf-8')
app = (raiz/'js/visual.js').read_text(encoding='utf-8') + '\n' + (raiz/'js/app.js').read_text(encoding='utf-8').replace('icon:\'iconos/icono-192.png\'', 'icon:ICONO')
ico = 'data:image/png;base64,' + base64.b64encode((raiz/'iconos/icono-192.png').read_bytes()).decode()
html = html.replace('<link rel="stylesheet" href="css/estilos.css">', '<style>\n'+css+'</style>')
html = re.sub(r'<link rel="manifest"[^>]*>\n', '', html)
html = re.sub(r'<link rel="(icon|apple-touch-icon)"[^>]*>', '<link rel="icon" href="'+ico+'">', html, count=1)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n', '', html)
html = html.replace('<script src="js/alimentos.js"></script>\n<script src="js/nucleo.js"></script>\n<script src="js/visual.js"></script>\n<script src="js/app.js"></script>',
  '<script>window.VITALIA_PORTABLE = true; var ICONO = "'+ico+'";</script>\n<script>\n'+nucleo+'</script>\n<script>\n'+app+'</script>')
(raiz/'vitalia-portable.html').write_text(html, encoding='utf-8')
print('vitalia-portable.html', len(html)//1024, 'KB')
