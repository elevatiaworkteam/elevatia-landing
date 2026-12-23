/* Motor común de los demos. Cada página define window.DEMO antes de cargar este archivo.
   El cerebro de cada bot vive en n8n: flujo «Demo Ventas», nodo «Preparar». */
(() => {
  const API = 'https://n8n.elevatia.do/webhook/demo-ventas';
  const LIMITE = 60; // mensajes por visitante y día
  const D = window.DEMO;
  const $ = s => document.querySelector(s);
  const nodo = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ETAPAS = ['nuevo', 'calificando', 'listo', 'cerrado'];
  let S;

  const hora = () => new Date().toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' });
  const bajar = () => { const m = $('#msgs'); m.scrollTop = m.scrollHeight; };
  const nuevoCodigo = () => D.prefijo + '-' + (1000 + Math.floor(Math.random() * 9000));

  function cuenta(suma) {
    try {
      const k = 'demo_ventas_' + new Date().toISOString().slice(0, 10);
      const n = +(localStorage.getItem(k) || 0) + (suma ? 1 : 0);
      if (suma) localStorage.setItem(k, n);
      return n;
    } catch (e) { return 0; }
  }
  function burbuja(texto, quien, foto, boton) {
    const b = nodo('div', 'm ' + quien);
    if (foto) { const i = nodo('img'); i.src = foto; i.alt = 'Imagen enviada por el asistente'; i.onload = bajar; i.onerror = () => i.remove(); b.append(i); }
    b.append(texto, nodo('i', '', hora()));
    if (boton) { const a = nodo('a', 'ir', boton[0]); a.href = boton[1]; a.target = '_blank'; a.rel = 'noopener'; b.append(a); }
    $('#msgs').append(b); bajar();
  }
  function pintarFicha(nueva) {
    const dl = $('#ficha'); dl.textContent = '';
    for (const [k, rotulo] of D.campos) {
      const v = (nueva[k] || '').trim(), antes = (S.ficha[k] || '').trim();
      const fila = nodo('div'); const dd = nodo('dd', v ? (v !== antes ? 'n' : '') : 'v', v || 'Pendiente');
      fila.append(nodo('dt', '', rotulo), dd); dl.append(fila);
    }
    S.ficha = nueva;
  }
  function pintarEtapa(e) {
    S.etapa = e;
    const n = ETAPAS.indexOf(e);
    document.querySelectorAll('#etapas li').forEach((li, i) => li.classList.toggle('si', i <= n && S.hist.length > 0));
  }
  function ocupado(si) {
    S.ocupado = si;
    $('#enviar').disabled = si;
    $('#estado').textContent = si ? 'escribiendo…' : 'en línea';
    document.querySelectorAll('#seg button').forEach(b => b.disabled = si || !S.hist.length || S.etapa === 'cerrado');
  }
  async function pedir(extra) {
    const turno = S;
    const esc = nodo('div', 'esc'); esc.append(nodo('u'), nodo('u'), nodo('u'));
    $('#msgs').append(esc); bajar();
    ocupado(true);
    let r = null, motivo = '';
    if (cuenta() >= LIMITE) motivo = 'Llegó al límite de mensajes de hoy en este demo.';
    else {
      const ctl = new AbortController(); const reloj = setTimeout(() => ctl.abort(), 45000);
      try {
        const x = await fetch(API, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cliente: D.id, codigo: turno.codigo, historial: turno.hist, ficha: turno.ficha, etapa: turno.etapa, carrito: turno.carrito, ...extra }) });
        r = await x.json(); cuenta(true);
      } catch (e) { r = null; }
      clearTimeout(reloj);
      if (!r || !r.ok) { r = null; motivo = 'No se pudo conectar con el asistente. Envíe el mensaje otra vez.'; }
    }
    if (turno !== S) return false; // reiniciaron mientras respondía
    esc.remove();
    if (!r) { $('#msgs').append(nodo('div', 'sep', motivo)); bajar(); ocupado(false); return false; }
    burbuja(r.respuesta, 'bot', r.foto && D.fotos ? D.fotos[r.foto] : '', r.boton && D.botones ? D.botones[r.boton] : null);
    if (extra.mensaje) S.hist.push({ rol: 'cliente', texto: extra.mensaje });
    S.hist.push({ rol: 'bot', texto: r.respuesta + (r.foto ? ' [foto enviada: ' + r.foto + ']' : '') + (r.boton ? ' [botón enviado: ' + r.boton + ']' : '') });
    S.carrito = r.carrito || [];
    const yaCerrado = S.etapa === 'cerrado' && !D.sigueAbierto; // sigueAbierto: la conversación puede cambiar después del cierre
    pintarFicha({ ...S.ficha, ...r.ficha });
    pintarEtapa(yaCerrado ? 'cerrado' : r.etapa);
    if (r.resumen && !yaCerrado) {
      $('#avisoT').textContent = D.tituloAviso ? D.tituloAviso(r) : r.etapa === 'cerrado' ? D.avisoCierre + ' · ' + S.codigo : 'Pasa a una persona del equipo';
      $('#avisoX').textContent = r.resumen; $('#aviso').hidden = false;
    }
    ocupado(false);
    return true;
  }
  async function enviar(texto) {
    texto = texto.trim();
    if (!texto || S.ocupado) return;
    $('#chips').hidden = true; $('#campo').value = '';
    burbuja(texto, 'yo');
    if (!await pedir({ mensaje: texto }) && !$('#campo').value) $('#campo').value = texto;
  }
  async function seguimiento(h) {
    if (S.ocupado || !S.hist.length) return;
    $('#msgs').append(nodo('div', 'sep', 'El cliente no respondió. Pasaron ' + h + ' horas.'));
    await pedir({ seguimiento: h });
  }
  function reiniciar() {
    S = { hist: [], ficha: {}, carrito: [], codigo: nuevoCodigo(), ocupado: false, etapa: 'nuevo' };
    $('#msgs').textContent = ''; $('#aviso').hidden = true; $('#chips').hidden = false; $('#campo').value = '';
    $('#msgs').append(nodo('div', 'sep', D.instruccion || 'Escriba como si fuera un cliente. Es un demo: use datos de ejemplo.'));
    burbuja(D.saludo, 'bot');
    pintarFicha({}); pintarEtapa('nuevo'); ocupado(false);
  }

  $('#avatar').textContent = D.iniciales;
  $('#nombre').textContent = D.nombre;
  D.etapas.forEach(t => $('#etapas').append(nodo('li', '', t)));
  D.chips.forEach(t => { const b = nodo('button', '', t); b.type = 'button'; b.onclick = () => enviar(t); $('#chips').append(b); });
  D.catalogo.forEach(([t, det, precio, msg]) => {
    const li = nodo('li'), b = nodo('button'), s = nodo('span', '', t); b.type = 'button';
    if (det) s.append(nodo('small', '', det));
    b.append(s); if (precio) b.append(nodo('b', '', precio));
    b.onclick = () => { enviar(msg); if (innerWidth < 1080) $('.chat').scrollIntoView({ block: 'start' }); };
    li.append(b); $('#cat').append(li);
  });
  $('#forma').onsubmit = e => { e.preventDefault(); enviar($('#campo').value); };
  $('#reiniciar').onclick = reiniciar;
  document.querySelectorAll('#seg button').forEach(b => b.onclick = () => seguimiento(b.dataset.h));
  reiniciar();
})();
