/* Demo de llamada con voz real en el navegador. La página define window.LLAMADA antes de cargar este archivo.
   El cerebro vive en ElevenLabs (agente «Demo Reef & Golf - Llamadas de rescate»); voz-sdk.js es @elevenlabs/client 1.44.0. */
(() => {
  const L = window.LLAMADA;
  const LIMITE = 6; // llamadas por visitante y día
  const $ = s => document.querySelector(s);
  const nodo = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let S = { fase: 'lista', ficha: {}, intento: 0 };
  let conv = null, timbre = null, reloj = null, cuadro = 0;

  function cuenta(suma) {
    try {
      const k = 'demo_llamadas_' + new Date().toISOString().slice(0, 10);
      const n = +(localStorage.getItem(k) || 0) + (suma ? 1 : 0);
      if (suma) localStorage.setItem(k, n);
      return n;
    } catch (e) { return 0; }
  }
  // Próximos días hábiles para la reunión: sin domingos, 25 de diciembre ni 1 de enero
  function dias() {
    const TZ = 'America/Santo_Domingo', r = [];
    for (let i = 1; r.length < 4 && i < 12; i++) {
      const d = new Date(Date.now() + i * 864e5);
      const wd = d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long' });
      const md = d.toLocaleDateString('en-US', { timeZone: TZ, month: 'numeric', day: 'numeric' });
      if (wd !== 'Sunday' && !['12/25', '1/1'].includes(md)) r.push(d.toLocaleDateString('es-DO', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }));
    }
    return r.join('; ');
  }
  function sonar() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), g = ac.createGain();
      g.gain.value = 0; g.connect(ac.destination);
      [440, 480].forEach(f => { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(); });
      const tono = () => { const t = ac.currentTime; g.gain.setValueAtTime(.06, t); g.gain.setValueAtTime(0, t + 1.6); };
      tono(); const id = setInterval(tono, 3600);
      timbre = () => { clearInterval(id); ac.close().catch(() => {}); };
    } catch (e) { timbre = null; }
  }
  const callar = () => { if (timbre) timbre(); timbre = null; };
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const segundos = () => S.inicio ? (Date.now() - S.inicio) / 1000 : 0;

  function pintarFicha(nueva) {
    const dl = $('#ll-ficha'); dl.textContent = '';
    for (const [k, rotulo] of L.campos) {
      const v = nueva[k] || '', cambio = v && v !== S.ficha[k];
      const fila = nodo('div');
      fila.append(nodo('dt', '', rotulo), nodo('dd', v ? (cambio ? 'n' : '') : 'v', v || 'Pendiente'));
      dl.append(fila);
    }
    S.ficha = nueva;
    const r = nueva.resultado;
    const n = r === 'Reunión solicitada' ? 4 : nueva.interes ? 3 : S.inicio ? 2 : ['sonando', 'conectando'].includes(S.fase) ? 1 : 0;
    document.querySelectorAll('#ll-etapas li').forEach((li, i) => li.classList.toggle('si', i < n));
  }
  function registrar(p) {
    const limpio = {};
    for (const [k, v] of Object.entries(p || {})) { const t = String(v == null ? '' : v).trim(); if (t) limpio[k] = t[0].toUpperCase() + t.slice(1, 700); }
    const nueva = { ...S.ficha, ...limpio };
    pintarFicha(nueva);
    if (nueva.resumen) {
      S.cerrada = true;
      $('#ll-avisoT').textContent = L.avisos[nueva.resultado] || 'Resumen de la llamada';
      $('#ll-avisoX').textContent = nueva.resumen; $('#ll-aviso').hidden = false;
    }
    return 'ok';
  }
  // Mientras hablan, la ficha se llena con lo que dice la persona; al cierre manda lo que entrega la asistente
  const PISTAS = {
    interes: [[/\b(invertir|inversi[oó]n|invest\w*)\b/i, 'Invertir'], [/\b(vacacion\w*|vacations?|segunda casa|second home)\b/i, 'Vacacionar'], [/\b(vivir|mudar\w*|to live|living)\b/i, 'Vivir']],
    residencia: [[/\b(una|1|one)\s+(habitaci[oó]n|bedroom)/i, '1 habitación'], [/\b(dos|2|two)[\s-]+(habitaciones|bedrooms?)/i, '2 habitaciones'], [/\b(tres|3|three)[\s-]+(habitaciones|bedrooms?)/i, '3 habitaciones']]
  };
  function escuchar(texto) {
    const n = {};
    for (const k in PISTAS) for (const [re, v] of PISTAS[k]) if (re.test(texto)) n[k] = v;
    if (Object.keys(n).length && !S.ficha.resumen) pintarFicha({ ...S.ficha, ...n });
  }
  function linea(texto, quien) {
    const t = String(texto || '').replace(/\[[^\]]{1,24}\]\s*/g, '').trim();
    if (!t) return;
    const p = nodo('p', quien, t), c = $('#ll-texto');
    c.append(p); c.scrollTop = c.scrollHeight;
  }
  function fase(f, texto) {
    S.fase = f;
    $('#ll-tarjeta').dataset.fase = f;
    $('#ll-estado').textContent = texto;
    $('#ll-entrante').hidden = f !== 'sonando';
    $('#ll-curso').hidden = !['conectando', 'hablando'].includes(f);
    $('#ll-mudo').disabled = f !== 'hablando';
    $('#ll-nombre').disabled = $('#ll-llamar').disabled = !['lista', 'fin'].includes(f);
    $('#ll-llamar').textContent = f === 'fin' ? 'Recibir otra llamada' : 'Recibir la llamada';
  }
  function animar() {
    if (!conv || S.fase !== 'hablando') { $('#ll-pulso').style.transform = ''; return; }
    let v = 0; try { v = conv.getOutputVolume(); } catch (e) {}
    $('#ll-pulso').style.transform = 'scale(' + (1 + Math.min(v, 1) * .7).toFixed(3) + ')';
    cuadro = requestAnimationFrame(animar);
  }
  function terminar(resultado, estado) {
    callar(); clearInterval(reloj); clearTimeout(S.colgar); cancelAnimationFrame(cuadro);
    const c = conv; conv = null; S.intento++;
    if (c) c.endSession().catch(() => {});
    const f = { ...S.ficha };
    if (S.inicio) f.duracion = mmss(segundos());
    if (resultado && (!f.resultado || f.resultado === 'En conversación')) f.resultado = resultado;
    fase('fin', estado); pintarFicha(f); animar();
  }
  function llamar() {
    if (!['lista', 'fin'].includes(S.fase)) return;
    if (cuenta() >= LIMITE) { fase('fin', 'Llegó al límite de llamadas de hoy en este demo.'); return; }
    const nombre = $('#ll-nombre').value.replace(/[^\p{L}\p{M} .'-]/gu, '').trim().slice(0, 40) || 'Carlos';
    S = { fase: 'lista', ficha: {}, intento: S.intento + 1, nombre };
    $('#ll-texto').textContent = ''; $('#ll-aviso').hidden = true; $('#ll-mudo').setAttribute('aria-pressed', 'false'); $('#ll-mudo').textContent = 'Silenciar';
    fase('sonando', 'Llamada entrante'); pintarFicha({ nombre }); sonar();
    if ($('#ll-tarjeta').getBoundingClientRect().bottom > innerHeight) $('#ll-tarjeta').scrollIntoView({ block: 'start' });
    $('#ll-contestar').focus({ preventScroll: true });
  }
  async function contestar() {
    if (S.fase !== 'sonando') return;
    callar();
    const turno = S.intento, vigente = () => S.intento === turno;
    fase('conectando', 'Conectando…');
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getTracks().forEach(t => t.stop());
    } catch (e) {
      if (vigente()) terminar('No contestó', 'El navegador no dio permiso para usar el micrófono. Actívelo y pruebe otra vez.');
      return;
    }
    if (!vigente()) return;
    try {
      const { Conversation } = await import('./voz-sdk.js');
      const c = await Conversation.startSession({
        agentId: L.agente, connectionType: L.conexion || 'webrtc',
        dynamicVariables: { nombre: S.nombre, dias: dias() },
        clientTools: { registrar_llamada: p => vigente() ? registrar(p) : 'ok' },
        onMessage: m => {
          if (!vigente()) return;
          const yo = (m.role || m.source) === 'user';
          linea(m.message, yo ? 'yo' : 'ia'); if (yo) escuchar(String(m.message || ''));
        },
        // Si la asistente ya cerró y nadie habla, la página cuelga
        onModeChange: m => {
          clearTimeout(S.colgar);
          if (vigente() && S.cerrada && m.mode === 'listening') S.colgar = setTimeout(() => { if (vigente()) terminar('', 'Llamada terminada'); }, 5000);
        },
        onAgentResponseCorrection: m => {
          const u = [...document.querySelectorAll('#ll-texto .ia')].pop();
          if (vigente() && u && m.corrected_agent_response) u.textContent = m.corrected_agent_response.replace(/\[[^\]]{1,24}\]\s*/g, '') + '…';
        },
        onDisconnect: d => {
          if (!vigente()) return;
          if (d && d.reason === 'error') terminar('Se cortó la llamada', 'Se cortó la conexión. Pruebe otra vez.');
          else terminar('Terminó sin acuerdo', 'Llamada terminada');
        }
      });
      if (!vigente()) { c.endSession().catch(() => {}); return; }
      conv = c; cuenta(true); S.inicio = Date.now();
      fase('hablando', 'En llamada'); pintarFicha({ ...S.ficha, resultado: S.ficha.resultado || 'En conversación' });
      reloj = setInterval(() => { $('#ll-estado').textContent = 'En llamada · ' + mmss(segundos()); }, 500);
      animar();
    } catch (e) {
      console.error('Llamada:', e);
      if (vigente()) terminar('', 'No se pudo conectar la llamada. Pruebe otra vez en un momento.');
    }
  }
  function silenciar() {
    if (!conv) return;
    const si = $('#ll-mudo').getAttribute('aria-pressed') !== 'true';
    conv.setMicMuted(si);
    $('#ll-mudo').setAttribute('aria-pressed', si); $('#ll-mudo').textContent = si ? 'Activar micrófono' : 'Silenciar';
  }
  function pestana(v, mover) {
    const voz = v === 'llamadas';
    if (!voz && ['sonando', 'conectando', 'hablando'].includes(S.fase)) terminar(S.inicio ? 'Terminó sin acuerdo' : 'No contestó', 'Llamada terminada');
    $('#panel-whatsapp').hidden = voz; $('#panel-llamadas').hidden = !voz;
    document.querySelectorAll('.pestanas a').forEach(a => { const si = a.hash === '#' + (voz ? 'llamadas' : 'whatsapp'); a.classList.toggle('si', si); if (si) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const t = L.titulos[voz ? 'llamadas' : 'whatsapp'];
    $('.intro h1').textContent = t[0]; $('.intro p').textContent = t[1];
    if (mover) scrollTo(0, 0);
  }

  L.etapas.forEach(t => $('#ll-etapas').append(nodo('li', '', t)));
  L.ideas.forEach(([t, d]) => { const li = nodo('li'); li.append(nodo('b', '', t), nodo('span', '', d)); $('#ll-ideas').append(li); });
  $('#ll-forma').onsubmit = e => { e.preventDefault(); llamar(); };
  $('#ll-contestar').onclick = contestar;
  $('#ll-rechazar').onclick = () => terminar('No contestó', 'Llamada rechazada');
  $('#ll-colgar').onclick = () => terminar(S.inicio ? 'Terminó sin acuerdo' : 'No contestó', 'Llamada terminada');
  $('#ll-mudo').onclick = silenciar;
  addEventListener('hashchange', () => pestana(location.hash.slice(1), true));
  addEventListener('pagehide', () => { if (conv) conv.endSession().catch(() => {}); });
  fase('lista', 'Lista para llamar'); pintarFicha({});
  pestana(location.hash.slice(1));
})();
