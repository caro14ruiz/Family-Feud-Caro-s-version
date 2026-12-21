// Duelo Familiar: servidor local. No necesita "npm install", solo Node 18 o más nuevo.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const crypto = require('crypto'), { spawn } = require('child_process');

const DIR = __dirname, WEB = path.join(DIR, 'web');
const F_PREG = path.join(DIR, 'preguntas.json'), F_EST = path.join(DIR, 'partida.json');
const NO_ABRIR = process.argv.includes('--no-abrir') || !!(process.env.RENDER || process.env.EN_LINEA);
let puerto = Number(process.env.PORT) || 4321;
// Modo web: se activa solo en Render, o con EN_LINEA=1. Ahí todo pide la clave (variable CLAVE).
const EN_LINEA = !!(process.env.RENDER || process.env.EN_LINEA);
const ARRANQUE = crypto.randomUUID();

/* ---------- Datos ---------- */
const leer = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) {
  if (e.code !== 'ENOENT') console.error(`No pude leer ${path.basename(f)}: ${e.message}`); return d; } };
const guardar = (f, v) => { try { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 1)); fs.renameSync(f + '.tmp', f); }
  catch (e) { console.error(`No pude guardar ${path.basename(f)}: ${e.message}`); } };

const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v, a, b) => Math.min(b, Math.max(a, Math.round(Number(v) || 0)));
const limpiaPregunta = p => ({
  id: txt(p?.id, 40) || crypto.randomUUID(), q: txt(p?.q, 160),
  r: (Array.isArray(p?.r) ? p.r : []).map(x => ({ t: txt(x?.t, 60), p: num(x?.p, 0, 999) })).filter(x => x.t).slice(0, 8)
});
let banco = leer(F_PREG, []);
banco = (Array.isArray(banco) ? banco : []).map(limpiaPregunta).filter(p => p.q && p.r.length);
let bancoV = 1;

const nueva = () => ({
  pantalla: 'lobby', equipos: [{ n: 'Equipo A', s: 0 }, { n: 'Equipo B', s: 0 }], usadas: [],
  q: null, visible: false, rev: [], cuenta: [], x: 0, turno: null, mult: 1, armado: false, primero: null, dado: null
});
const guardada = leer(F_EST, {});
const CLAVE_ENV = (process.env.CLAVE || '').trim();
if (EN_LINEA && CLAVE_ENV.length < 6) { console.error('Falta la variable CLAVE, de al menos 6 caracteres. Agrégala en Environment y vuelve a desplegar.'); process.exit(1); }
const clave = CLAVE_ENV || guardada.clave || crypto.randomBytes(4).toString('hex');
// Código aparte para los botones: con él no se puede controlar el juego.
const codBoton = crypto.createHash('sha256').update('boton:' + clave).digest('hex').slice(0, 8);
let E = { ...nueva(), ...(guardada.E || {}), armado: false };
let historia = [];
let audio = null; // ¿el tablero ya puede sonar? null = no se sabe
let tGuardar;
const persistir = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => guardar(F_EST, { clave, E }), 200); };

const bote = () => E.dado !== null || !E.q ? 0 : E.q.r.reduce((s, r, i) => s + (E.cuenta[i] ? r.p : 0), 0) * E.mult;

/* ---------- Conexiones en vivo (Server-Sent Events) ---------- */
const clientes = new Set();
const cuantos = f => [...clientes].filter(f).length;
function vista(c) {
  const host = c.rol === 'host', { q, usadas, ...r } = E;
  return { ...r, bote: bote(), deshacer: historia.length, bancoV, arranque: ARRANQUE, audio: cuantos(c => c.rol === 'tablero') ? audio : null, enLinea: EN_LINEA, usadas: host ? usadas : undefined,
    // Solo el host recibe las respuestas que siguen tapadas.
    q: q && { id: q.id, q: host || E.visible ? q.q : null, r: q.r.map((a, i) => host || E.rev[i] ? a : null) },
    con: { host: cuantos(c => c.rol === 'host'), tablero: cuantos(c => c.rol === 'tablero'),
      botones: [0, 1].map(t => cuantos(c => c.rol === 'boton' && (c.eq === t || c.eq === 2))) } };
}
const enviar = (c, ev, d) => c.res.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`);
const difundir = () => { for (const c of clientes) enviar(c, 'estado', vista(c)); };
const fx = (t, d = {}) => { for (const c of clientes) enviar(c, 'fx', { t, ...d }); };
setInterval(() => { for (const c of clientes) c.res.write(': vivo\n\n'); }, 15000).unref();

/* ---------- Reglas del juego ---------- */
const eq = v => v === 0 || v === 1;
function cargar(p) {
  Object.assign(E, { pantalla: 'juego', q: structuredClone(p), visible: false, rev: p.r.map(() => false),
    cuenta: p.r.map(() => false), x: 0, turno: null, armado: false, primero: null, dado: null });
  if (!E.usadas.includes(p.id)) E.usadas.push(p.id);
}
const SONIDOS = ['bien', 'mal', 'timbre', 'redoble', 'aplausos', 'fanfarria', 'tema', 'triste', 'risas'];
// Cada acción devuelve false si no hizo nada. Las de SIN_HISTORIA no se pueden deshacer.
const SIN_HISTORIA = new Set(['sonido', 'confeti', 'reloj', 'armar', 'callar', 'pantalla', 'audio']);
const ACC = {
  cargar: d => { const p = banco.find(p => p.id === d.id); if (!p) return false; cargar(p); fx('cambio'); },
  siguiente: () => { const p = banco.find(p => !E.usadas.includes(p.id)); if (!p) return false; cargar(p); fx('cambio'); },
  visible: d => { if (!E.q) return false; E.visible = !!d.v; if (E.visible) fx('pregunta'); },
  revelar: d => {
    if (!E.q?.r[d.i] || E.rev[d.i] === !!d.v) return false;
    E.rev[d.i] = !!d.v; E.cuenta[d.i] = !!d.v && E.dado === null;
    if (d.v) fx('bien', { i: d.i });
  },
  x: d => {
    if (d.suelta) { fx('x', { n: 1 }); return; }
    if (!E.q) return false;
    E.x = Math.min(3, E.x + 1); fx('x', { n: E.x });
  },
  quitarX: () => { if (!E.x) return false; E.x--; },
  turno: d => { E.turno = eq(d.e) ? d.e : null; },
  mult: d => { E.mult = num(d.v, 1, 3); },
  armar: d => { E.armado = !!d.v; if (d.v) { E.primero = null; fx('armado'); } },
  dar: d => {
    const p = bote(); if (!eq(d.e) || !p) return false;
    E.equipos[d.e].s += p; E.dado = d.e; fx('puntos', { e: d.e, p });
  },
  nombre: d => { const n = txt(d.n, 18); if (!eq(d.e) || !n) return false; E.equipos[d.e].n = n; },
  puntos: d => { if (!eq(d.e)) return false; E.equipos[d.e].s = num(d.s, 0, 99999); },
  ganador: () => { E.pantalla = 'ganador'; fx('ganador'); },
  pantalla: d => { if (!['lobby', 'juego'].includes(d.p)) return false; E.pantalla = d.p; },
  reloj: d => { fx('reloj', { s: num(d.s, 0, 120) }); },
  sonido: d => { if (!SONIDOS.includes(d.s)) return false; fx('sonido', { s: d.s }); },
  audio: d => { if (audio === !!d.v) return false; audio = !!d.v; },
  callar: () => { fx('callar'); }, confeti: () => { fx('confeti'); },
  // Si el servidor web se reinició a media fiesta, el celular del host le devuelve la partida.
  restaurar: d => {
    const g = d.g; if (E.q || E.equipos.some(e => e.s) || !g || !Array.isArray(g.equipos)) return false;
    E = nueva(); [0, 1].forEach(i => { E.equipos[i] = { n: txt(g.equipos[i]?.n, 18) || E.equipos[i].n, s: num(g.equipos[i]?.s, 0, 99999) }; });
    E.usadas = (Array.isArray(g.usadas) ? g.usadas : []).map(x => txt(x, 40)).slice(0, 2000);
    const q = g.q && limpiaPregunta(g.q);
    if (q?.q && q.r.length) { const b = l => q.r.map((_, i) => !!l?.[i]);
      Object.assign(E, { q, visible: !!g.visible, rev: b(g.rev), cuenta: b(g.cuenta), x: num(g.x, 0, 3), turno: eq(g.turno) ? g.turno : null, dado: eq(g.dado) ? g.dado : null }); }
    E.mult = num(g.mult, 1, 3); E.pantalla = ['lobby', 'juego', 'ganador'].includes(g.pantalla) ? g.pantalla : 'lobby';
  },
  reiniciar: () => { const n = E.equipos.map(e => ({ n: e.n, s: 0 })); E = { ...nueva(), equipos: n }; },
};
function actuar(d) {
  if (d.a === 'deshacer') { const h = historia.pop(); if (!h) return false; E = JSON.parse(h); E.armado = false; }
  else {
    if (!Object.hasOwn(ACC, d.a)) return false;
    const antes = JSON.stringify(E);
    if (ACC[d.a](d) === false) return false;
    if (!SIN_HISTORIA.has(d.a) && JSON.stringify(E) !== antes) { historia.push(antes); if (historia.length > 60) historia.shift(); }
  }
  persistir(); difundir(); return true;
}

/* ---------- Red ---------- */
function direcciones() {
  const l = [];
  for (const [n, as] of Object.entries(os.networkInterfaces())) for (const a of as || []) {
    if (a.internal || !(a.family === 'IPv4' || a.family === 4) || a.address.startsWith('169.254')) continue;
    let p = a.address.startsWith('192.168.') ? 3 : a.address.startsWith('10.') ? 2 : 1;
    if (/virtual|vethernet|vmware|vbox|docker|wsl|hyper|tailscale|zerotier|vpn|tun|tap|br-|bridge/i.test(n)) p -= 5;
    if (/wi-?fi|wlan|wlp|^en0$/i.test(n)) p += 2;
    l.push({ ip: a.address, n, p });
  }
  return l.sort((a, b) => b.p - a.p).map(({ ip, n }) => ({ ip, n }));
}
const esLocal = r => !EN_LINEA && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(r.socket.remoteAddress);
const ARCH = {
  '/': 'tablero.html', '/host': 'host.html', '/boton': 'boton.html', '/comun.css': 'comun.css', '/qr.js': 'qr.js',
  '/sonidos.js': 'sonidos.js', '/titulo.woff2': 'titulo.woff2', '/texto.woff2': 'texto.woff2'
};
const TIPO = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
const json = (res, c, d) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(d)); };
const cuerpo = req => new Promise((ok, mal) => { let s = '';
  req.setEncoding('utf8').on('data', c => { s += c; if (s.length > 2e5) { mal(new Error('muy grande')); req.destroy(); } })
    .on('end', () => { try { const d = JSON.parse(s || '{}'); ok(d && typeof d === 'object' ? d : {}); } catch (e) { mal(e); } }).on('error', mal); });

const cab = r => { try { return decodeURIComponent(r.headers['x-clave'] || ''); } catch { return ''; } };
const espera = ms => new Promise(r => setTimeout(r, ms));
const srv = http.createServer(async (req, res) => {
  try {
    res.setHeader('x-robots-tag', 'noindex, nofollow'); res.setHeader('referrer-policy', 'no-referrer');
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    if (req.method === 'GET' && ARCH[p]) {
      const f = path.join(WEB, ARCH[p]);
      res.writeHead(200, { 'content-type': TIPO[path.extname(f)], 'cache-control': 'no-cache' });
      return fs.createReadStream(f).pipe(res);
    }
    if (p === '/vivo') {
      const rol = u.searchParams.get('rol');
      if (!['host', 'tablero', 'boton'].includes(rol)) return json(res, 400, {});
      const k = u.searchParams.get('k');
      if (rol === 'boton' ? EN_LINEA && k !== codBoton : (rol === 'host' || EN_LINEA) && k !== clave) { await espera(600); return json(res, 403, {}); }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      res.write('retry: 1000\n\n'); req.socket.setNoDelay(true);
      const c = { res, rol, eq: num(u.searchParams.get('e'), 0, 2) };
      clientes.add(c); req.on('close', () => { clientes.delete(c); difundir(); });
      return difundir();
    }
    // La clave del host solo se entrega a la computadora donde corre el juego.
    if (p === '/api/info') {
      const k = cab(req), ok = esLocal(req) || k === clave;
      if (!ok && k) await espera(600); // frena a quien intente adivinar la clave
      return json(res, 200, { enLinea: EN_LINEA, ips: EN_LINEA ? [] : direcciones(), puerto, clave: ok ? clave : null, boton: ok || !EN_LINEA ? codBoton : null });
    }
    if (p === '/api/boton' && req.method === 'POST') {
      const d = await cuerpo(req);
      if (EN_LINEA && d.k !== codBoton) { await espera(600); return json(res, 403, {}); }
      const gana = eq(d.e) && E.armado && E.primero === null;
      if (gana) { E.primero = d.e; E.turno = d.e; E.armado = false; fx('timbre', { e: d.e }); persistir(); difundir(); }
      return json(res, 200, { gana });
    }
    if (p.startsWith('/api/')) {
      if (cab(req) !== clave) { await espera(600); return json(res, 403, { error: 'clave' }); }
      if (p === '/api/preguntas' && req.method === 'GET') return json(res, 200, banco);
      if (req.method !== 'POST') return json(res, 405, {});
      const d = await cuerpo(req);
      if (p === '/api/accion') return json(res, 200, { ok: actuar(d) });
      if (p === '/api/preguntas') {
        if (Array.isArray(d.todas)) { const l = d.todas.slice(0, 500).map(limpiaPregunta).filter(p => p.q && p.r.length); if (!l.length) return json(res, 400, {}); banco = l; }
        else if (d.borrar) banco = banco.filter(q => q.id !== d.borrar);
        else {
          const q = limpiaPregunta(d); if (!q.q || !q.r.length) return json(res, 400, { error: 'incompleta' });
          const i = banco.findIndex(x => x.id === q.id); if (i < 0) banco.unshift(q); else banco[i] = q;
        }
        bancoV++; guardar(F_PREG, banco); difundir(); return json(res, 200, { ok: true });
      }
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('No encontrado');
  } catch (e) { if (!res.headersSent) json(res, 400, { error: 'solicitud inválida' }); else res.end(); }
});
srv.keepAliveTimeout = 120000; srv.headersTimeout = 125000;

const inicio = puerto;
srv.on('error', e => {
  if (!EN_LINEA && e.code === 'EADDRINUSE' && puerto < inicio + 20) { puerto++; srv.listen(puerto); }
  else { console.error('No pude iniciar el servidor:', e.message); process.exit(1); }
});
srv.on('listening', () => {
  if (EN_LINEA) return console.log(`Duelo Familiar en línea, ${banco.length} preguntas. Abre la dirección web y escribe tu CLAVE.`);
  const ip = direcciones()[0]?.ip, local = `http://localhost:${puerto}`;
  console.log(`\n  DUELO FAMILIAR está corriendo\n\n  Tablero (proyector):  ${local}`);
  if (ip) console.log(`  Control del host:     http://${ip}:${puerto}/host?k=${clave}\n  Botones:              http://${ip}:${puerto}/boton`);
  else console.log('  Aviso: esta computadora no está conectada a una red WiFi.');
  console.log(`\n  ${banco.length} preguntas cargadas. Deja esta ventana abierta mientras juegan (Ctrl+C para salir).\n`);
  if (NO_ABRIR) return;
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', local]] : process.platform === 'darwin' ? ['open', [local]] : ['xdg-open', [local]];
  spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
});
srv.listen(puerto);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { guardar(F_EST, { clave, E }); process.exit(0); });
