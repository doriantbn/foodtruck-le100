/* ============================================================
   FOOD TRUCKS — serveur de démo (carte de découverte + menu
   food truck "Le 100" + écran food truck). Node pur + qrcode
   (+ cloudflared pour le lien public). Commandes en mémoire.

     node server.js            → LOCAL (même Wi-Fi)
     PUBLIC=1 node server.js   → lien public (tunnel Cloudflare)
     (RENDER_EXTERNAL_URL)     → hébergement cloud
   ============================================================ */
const http = require('http');
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const QR   = require('qrcode');

const PORT   = process.env.PORT || 8090;
const PUBLIC = process.env.PUBLIC === '1' || process.argv.includes('--public');
const PUB    = path.join(__dirname, 'public');

/* ---------- commandes (mémoire) ---------- */
let SEQ = 30;
const orders = [];
const STATUSES = ['nouveau', 'prepa', 'pret', 'retire'];

function etaMin() {
  const q = orders.filter(o => o.status === 'nouveau' || o.status === 'prepa').length;
  return Math.min(35, 10 + q * 3);
}
function newOrder(body) {
  SEQ += 1;
  const o = {
    id: SEQ, number: '#' + SEQ, truck: String(body.truck || 'le100').slice(0, 20),
    name: String(body.name || 'Client').slice(0, 24),
    items: Array.isArray(body.items) ? body.items.map(it => ({
      name: String(it.name || '').slice(0, 80),
      qty: Math.max(1, parseInt(it.qty) || 1),
      opts: Array.isArray(it.opts) ? it.opts.map(x => String(x).slice(0, 60)) : [],
      price: Number(it.price) || 0,
    })) : [],
    total: Number(body.total) || 0, note: String(body.note || '').slice(0, 240),
    paid: !!body.paid, eta: etaMin(),
    status: 'nouveau', createdAt: Date.now(), updatedAt: Date.now(),
  };
  orders.push(o);
  return o;
}
(function seed() {
  const o = newOrder({ truck: 'le100', name: 'Lucas', paid: true, total: 22.80,
    items: [
      { name: 'Le Californien', qty: 1, opts: ['+ Frites maison', 'Sauce algérienne'], price: 10.90 },
      { name: 'Tacos 2 viandes', qty: 1, opts: ['Cordon bleu + Tenders', 'Gratiné cheddar'], price: 12.00 },
    ], note: 'Sans oignon sur le Californien.' });
  o.createdAt = Date.now() - 5 * 60000; o.status = 'prepa';
})();

/* ---------- HTTP helpers ---------- */
const TYPES = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp' };
function sendJSON(res, code, obj){ res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(obj)); }
function readBody(req){ return new Promise(r=>{ let d=''; req.on('data',c=>{d+=c; if(d.length>1e6) req.destroy();}); req.on('end',()=>{ try{r(JSON.parse(d||'{}'));}catch{r({});} }); }); }
function safeStatic(res, urlPath){
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  if (rel === '/cuisine') rel = '/cuisine.html';
  if (rel === '/le100' || rel === '/le100/') rel = '/truck.html';
  const full = path.normalize(path.join(PUB, rel));
  if (!full.startsWith(PUB)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'}); return res.end('404 — ' + rel); }
    const type = TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream';
    const cache = /\.(jpg|jpeg|png|webp|svg)$/i.test(full) ? 'public, max-age=300' : 'no-store';
    res.writeHead(200, {'Content-Type':type,'Cache-Control':cache}); res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const { method, url } = req;
  if (url.startsWith('/api/')) {
    if (url === '/api/orders' && method === 'GET') return sendJSON(res, 200, { now: Date.now(), eta: etaMin(), orders });
    if (url === '/api/orders' && method === 'POST') {
      const body = await readBody(req);
      if (!body.items || !body.items.length) return sendJSON(res, 400, { error: 'commande vide' });
      const o = newOrder(body);
      return sendJSON(res, 201, { ok: true, number: o.number, id: o.id, eta: o.eta });
    }
    const m = url.match(/^\/api\/orders\/(\d+)\/status$/);
    if (m && method === 'POST') {
      const body = await readBody(req);
      const o = orders.find(x => x.id === +m[1]);
      if (!o) return sendJSON(res, 404, { error: 'introuvable' });
      if (!STATUSES.includes(body.status)) return sendJSON(res, 400, { error: 'statut invalide' });
      o.status = body.status; o.updatedAt = Date.now();
      return sendJSON(res, 200, { ok: true });
    }
    if (url === '/api/health') return sendJSON(res, 200, { ok: true, orders: orders.length });
    return sendJSON(res, 404, { error: 'route inconnue' });
  }
  return safeStatic(res, url);
});

/* ---------- IP + QR (3 codes) ---------- */
function lanIP(){ const ifs=os.networkInterfaces(); const p=[]; for(const n of Object.keys(ifs)) for(const a of ifs[n]) if(a.family==='IPv4'&&!a.internal) p.push({ip:a.address,score:/(Wi-?Fi|Wireless|WLAN|Ethernet)/i.test(n)?0:1}); p.sort((a,b)=>a.score-b.score); return p.length?p[0].ip:'127.0.0.1'; }
async function makeQR(base, isPublic){
  const dir = path.join(PUB, 'qr'); fs.mkdirSync(dir, { recursive: true });
  const targets = [
    ['qr-carte.png',   `${base}/`],
    ['qr-le100.png',   `${base}/le100`],
    ['qr-cuisine.png', `${base}/cuisine`],
  ];
  for (const [file, data] of targets)
    await QR.toFile(path.join(dir, file), data, { width: 900, margin: 2, color: { dark:'#3a1d6e', light:'#ffffff' }, errorCorrectionLevel: 'M' });
  fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify({ base, public: !!isPublic,
    carte:`${base}/`, le100:`${base}/le100`, cuisine:`${base}/cuisine` }));
}

/* ---------- tunnel public ---------- */
let TUNNEL = null;
function startTunnel(){
  const { spawn } = require('child_process');
  const { bin } = require('cloudflared');
  return new Promise((resolve, reject) => {
    const cp = spawn(bin, ['tunnel','--url',`http://localhost:${PORT}`], { windowsHide: true });
    TUNNEL = cp; let done = false;
    const finish=(fn,a)=>{ if(!done){done=true;clearTimeout(to);fn(a);} };
    const to = setTimeout(()=>finish(reject,new Error('timeout 45s')),45000);
    const scan=d=>{ const m=d.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i); if(m) finish(resolve,m[0]); };
    cp.stdout.on('data',scan); cp.stderr.on('data',scan);
    cp.on('error',e=>finish(reject,e));
    cp.on('exit',code=>{ if(!done) finish(reject,new Error('cloudflared exit '+code)); });
  });
}
process.on('SIGINT',()=>{ try{TUNNEL&&TUNNEL.kill();}catch(e){} process.exit(0); });

const bar='─'.repeat(60);
function openPoster(){ if(process.platform!=='win32')return; try{ require('child_process').exec(`start "" "http://localhost:${PORT}/qr.html"`);}catch(e){} }
let posterOpened=false; function poster1(){ if(!posterOpened){posterOpened=true;openPoster();} }
async function tunnelLoop(){
  try{
    const url=await startTunnel(); await makeQR(url,true);
    console.log('  🌍 LIEN PUBLIC ACTIF (à scanner de partout, même 4G) :');
    console.log('       '+url+'/           → Carte des food trucks');
    console.log('       '+url+'/le100      → Menu Le 100 (comme un QR de camion)');
    console.log('       '+url+'/cuisine    → Écran food truck');
    console.log('       '+url+'/qr.html    → les 3 QR codes');
    console.log('  💡 Laissez la fenêtre ouverte et le PC allumé pendant la démo.\n');
    poster1();
    TUNNEL.on('exit',()=>{ console.log('  ⚠️  Lien public interrompu — reconnexion dans 3s…'); setTimeout(tunnelLoop,3000); });
  }catch(e){ console.log('  ⚠️  Lien public indisponible ('+e.message+') — réessai dans 5s…'); setTimeout(tunnelLoop,5000); }
}

server.listen(PORT, '0.0.0.0', async () => {
  const CLOUD = process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL;
  if (CLOUD) {
    try { await makeQR(CLOUD, true); } catch(e){ console.log('QR:',e.message); }
    console.log('\n  🚚 Food Trucks en ligne (cloud) : '+CLOUD+'  (/ · /le100 · /cuisine · /qr.html)\n');
    return;
  }
  const ip = lanIP();
  try { await makeQR(`http://${ip}:${PORT}`, false); } catch(e){ console.log('QR:',e.message); }
  console.log('\n'+bar);
  console.log('  🚚  FOOD TRUCKS — serveur de démo'+(PUBLIC?'  ·  MODE PUBLIC 🌍':'  ·  mode local'));
  console.log(bar);
  console.log('  👉 La page des 3 QR codes va s\'ouvrir toute seule sur ce PC.');
  console.log('     (sinon : http://localhost:'+PORT+'/qr.html )');
  console.log('  Sur CE PC :  http://localhost:'+PORT+'/  (carte) · /le100 · /cuisine');
  if (!PUBLIC) console.log('  Même Wi-Fi :  http://'+ip+':'+PORT+'/');
  console.log(bar+'\n');
  if (PUBLIC) { console.log('  ⏳ Ouverture du lien public (Cloudflare)…\n'); tunnelLoop(); setTimeout(poster1,12000); }
  else openPoster();
});
