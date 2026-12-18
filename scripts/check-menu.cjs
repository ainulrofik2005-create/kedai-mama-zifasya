const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.resolve(__dirname,'../frontend');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const menu = vm.runInNewContext(read('js/menu.js') + '\nMENU');
const phone = vm.runInNewContext(read('js/config.js') + '\nWHATSAPP_KEDAI');
const number = phone.trim().replace(/[ ()-]/g,'').replace(/^\+/,'').replace(/^0/,'62');
assert(!phone.trim() || /^62[1-9]\d{7,12}$/.test(number), 'Periksa nomor kedai di frontend/js/config.js');
assert(menu.length && menu.some(p=>p.available!==false),'Menu kosong');
const ids = new Set();
for(const p of menu) {
  assert(/^[a-z0-9-]+$/.test(p.id) && !ids.has(p.id), 'ID menu tidak valid atau ganda: '+p.id);
  ids.add(p.id);
  assert(p.name.trim() && typeof p.description==='string');
  assert(['Makanan','Jajan','Minum'].includes(p.category));
  assert(Number.isSafeInteger(p.price) && p.price>0);
  assert(/^assets\/menu\/[\w-]+\.webp$/.test(p.image) && readSize(p.image)>0,p.image);
  if(p.flavors)assert(p.flavors.length && p.flavors.every(f=>f.trim()));
}
function readSize(name) {return fs.statSync(path.join(root,name)).size}
const html = read('index.html');
for (const [,url] of html.matchAll(/(?:src|href)="([^"#]+)"/g))assert(readSize(url)>0,url);
const previewImage = 'assets/wa-preview-menu.jpg';
const previewSize = readSize(previewImage);
assert(previewSize > 0 && previewSize < 600_000, 'Gambar pratinjau WhatsApp harus di bawah 600 KB.');
for(const file of fs.readdirSync(root,{recursive:true})) {
  const name = file.split(path.sep).join('/');
  if(fs.statSync(path.join(root,name)).isDirectory()) continue;
  assert(name === previewImage || /^(index\.html|_headers|js\/(config|app|menu)\.js|css\/app\.css|assets\/(logo\.svg|fonts\/[\w.-]+\.(woff2|txt)|menu\/[\w-]+\.webp))$/.test(name),'File di luar menu publik: '+name);
  if(/\.(js|html)$/.test(name)){
    assert(!/pos_token|APP_CONFIG|API_BASE_URL|auth\/login|initialAccounts|admin1234|cordova\.js|password-form|stock-form/.test(read(name)), 'Kode kasir ditemukan di '+name);
  }
}
new vm.Script(read('js/app.js'));
console.log('Menu publik siap. '+menu.length+' produk. WhatsApp '+(number?'langsung ke kedai.':'belum aktif.'));
