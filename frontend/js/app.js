'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => document.querySelectorAll(selector);
  const rupiah = new Intl.NumberFormat('id-ID');
  const money = value => 'Rp ' + rupiah.format(value);
  const safe = value => String(value).replace(/[&<>"']/g, char =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));

  const products = MENU.filter(product => product.available !== false);
  const find = id => products.find(product => product.id === id);
  const storageKey = 'kedai-rasa:menu:1';
  const maxQuantity = 99;
  const phone = WHATSAPP_KEDAI.trim().replace(/[ ()-]/g, '').replace(/^\+/, '').replace(/^0/, '62');
  const hasPhone = /^62[1-9]\d{7,12}$/.test(phone);
  const draft = {name: '', type: 'Makan di Tempat', note: ''};
  const dialog = $('#modal');
  const sheet = $('#sheet');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let category = 'Semua';
  let cart = readCart();

  function readCart() {
    // Pertahankan keranjang versi sebelumnya dan ambil harga dari katalog saat ini.
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved)) {
        return saved.filter(line => {
          const product = find(line?.id);
          return product && Number.isInteger(line.qty) && line.qty > 0 && line.qty <= maxQuantity &&
            (product.flavors ? product.flavors.includes(line.flavor) : line.flavor === '');
        });
      }
    } catch { /* Keranjang tetap dapat digunakan jika penyimpanan diblokir. */ }
    return [];
  }

  const subtotal = () => cart.reduce((sum, line) => sum + find(line.id).price * line.qty, 0);
  const photo = product => `<img class="product-photo" src="${safe(product.image)}" alt="" loading="lazy">`;

  function updateSummary() {
    const quantity = cart.reduce((sum, line) => sum + line.qty, 0);
    $('#dock').hidden = !quantity;
    $('#summary-empty').hidden = Boolean(quantity);
    $('#review').disabled = !quantity;
    $('#count').textContent = quantity + ' item';
    $$('[data-count]').forEach(badge => { badge.textContent = quantity; });
    $$('[data-total]').forEach(total => { total.textContent = money(subtotal()); });
    $('#summary-lines').innerHTML = cart.map(({id, flavor, qty}) => {
      const product = find(id);
      return `<li><span>${qty} × ${safe(product.name)}${flavor ? ' · ' + safe(flavor) : ''}</span>
        <strong>${money(product.price * qty)}</strong></li>`;
    }).join('');
  }

  function saveCart() {
    try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* Gunakan keranjang di memori. */ }
    updateSummary();
  }

  function addProduct(product, flavor = '', qty = 1) {
    const line = cart.find(item => item.id === product.id && item.flavor === flavor);
    if ((line?.qty || 0) + qty > maxQuantity) return false;
    if (line) line.qty += qty;
    else cart.push({id: product.id, flavor, qty});
    saveCart();
    $('#notice').textContent = `${product.name}${flavor ? ' ' + flavor : ''} · ${line ? line.qty : qty} item di keranjang.`;
    return true;
  }

  function renderMenu(animate = false) {
    const term = $('#query').value.trim().toLocaleLowerCase('id');
    const filtered = products.filter(product => (category === 'Semua' || product.category === category) &&
      [product.name, ...(product.flavors || [])].some(text => text.toLocaleLowerCase('id').includes(term)));
    $('#results').textContent = filtered.length + ' menu ditampilkan.';
    $('#empty').hidden = Boolean(filtered.length);
    $('#list').classList.toggle('is-entering', animate);
    $('#list').innerHTML = filtered.map(product => `
      <article class="product-card">
        ${photo(product)}
        <h3>${safe(product.name)}</h3>
        <p>${safe(product.description)}</p>
        <div class="product-meta">${money(product.price)}</div>
        <button type="button" class="primary wide" data-add="${safe(product.id)}"
          aria-label="${product.flavors ? 'Pilih rasa' : 'Tambah'} ${safe(product.name)}"
          ${product.flavors ? 'aria-haspopup="dialog"' : ''}>${product.flavors ? 'Pilih rasa' : 'Tambah'}</button>
      </article>`).join('');
  }

  function selectCategory(selected) {
    category = selected;
    $$('[data-cat]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.cat === selected));
    });
    renderMenu(true);
  }

  function openSheet(title, content) {
    $('#title').textContent = title;
    sheet.innerHTML = content;
    if (!dialog.open) dialog.showModal();
  }

  function closeSheet() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    dialog.classList.add('is-closing');
    dialog.querySelector('.modal-frame').inert = true;
    const closing = dialog.getAnimations?.().find(animation => animation.animationName === 'sheet-out');
    const finish = () => {
      dialog.close();
      dialog.classList.remove('is-closing');
      dialog.querySelector('.modal-frame').inert = false;
    };
    if (closing) closing.finished.then(finish, finish);
    else finish();
  }

  function removeCartRow(row) {
    row.inert = true;
    row.removeAttribute('data-line');
    if (reducedMotion.matches || !row.animate) {
      row.remove();
      return;
    }

    const easing = getComputedStyle(row).getPropertyValue('--ease-out').trim();
    const animation = row.animate([
      {height: row.offsetHeight + 'px', opacity: 1, transform: 'none'},
      {height: 0, paddingBlock: 0, borderBottomWidth: 0, opacity: 0, transform: 'scale(.98)'}
    ], {duration: 190, easing, fill: 'forwards'});
    const remove = () => row.remove();
    animation.finished.then(remove, remove);
  }

  function stepper(qty, label, removable = false) {
    return `<div class="stepper">
      <button type="button" data-step="-1" aria-label="Kurangi ${safe(label)}" ${qty === 1 ? 'disabled' : ''}>−</button>
      <output aria-label="Jumlah ${safe(label)}">${qty}</output>
      <button type="button" data-step="1" aria-label="Tambah ${safe(label)}" ${qty === maxQuantity ? 'disabled' : ''}>+</button>
      ${removable ? `<button class="remove" type="button" data-remove aria-label="Hapus ${safe(label)}">Hapus</button>` : ''}
    </div>`;
  }

  function updateStepper(container, qty, active) {
    container.querySelector('output').value = qty;
    container.querySelector('[data-step="-1"]').disabled = qty === 1;
    container.querySelector('[data-step="1"]').disabled = qty === maxQuantity;
    if (active.disabled && document.activeElement !== active) {
      container.querySelector('[data-step]:not(:disabled)').focus({preventScroll: true});
    }
  }

  function openProduct(product) {
    let qty = 1;
    openSheet(product.name, `<form id="variant-form" class="sheet-form">
      <div class="sheet-body">
        ${photo(product)}
        <p>${safe(product.description)} <strong>· ${money(product.price)}</strong></p>
        <label class="field">Rasa
          <select id="flavor" required>
            <option value="">Pilih rasa</option>
            ${product.flavors.map(flavor => `<option>${safe(flavor)}</option>`).join('')}
          </select>
        </label>
        <div class="field" id="quantity">Jumlah ${stepper(qty, product.name)}</div>
        <div class="error" id="variant-error" role="alert"></div>
      </div>
      <div class="sheet-actions">
        <button type="submit" class="primary wide" id="put">Tambah · ${money(product.price)}</button>
      </div>
    </form>`);
    $('#quantity').onclick = event => {
      const button = event.target.closest('[data-step]');
      if (!button) return;
      qty += Number(button.dataset.step);
      updateStepper($('#quantity'), qty, button);
      $('#put').textContent = 'Tambah · ' + money(product.price * qty);
      $('#variant-error').textContent = '';
    };
    $('#flavor').onchange = () => { $('#variant-error').textContent = ''; };
    $('#variant-form').onsubmit = event => {
      event.preventDefault();
      if (addProduct(product, $('#flavor').value, qty)) {
        closeSheet();
      } else {
        $('#variant-error').textContent = 'Maksimal 99 item per rasa. Sesuaikan jumlah di keranjang.';
      }
    };
  }

  function message() {
    const details = cart.map(({id, qty, flavor}, index) => {
      const product = find(id);
      const name = product.name + (flavor ? ' - ' + flavor : '');
      return `${index + 1}. ${name}\n   ${qty} x ${money(product.price)} = ${money(product.price * qty)}`;
    });
    return [
      'Halo Kedai Mama Zifasya, saya ingin memesan.',
      '',
      'Nama: ' + draft.name.trim(),
      'Jenis pesanan: ' + draft.type,
      '',
      'Detail Pesanan:',
      ...details,
      '',
      'Total sementara: ' + money(subtotal()),
      'Catatan: ' + (draft.note.trim() || '-'),
      '',
      'Mohon konfirmasi ketersediaan menu dan total pembayaran.',
      'Terima kasih.'
    ].join('\n');
  }

  function openCart() {
    if (!cart.length) {
      openSheet('Keranjang', `<div class="empty-state dialog-empty">
        <p>Keranjang masih kosong.</p><button type="button" class="secondary" id="continue">Pilih menu</button>
      </div>`);
      $('#continue').onclick = closeSheet;
      return;
    }

    openSheet('Keranjang', `<form id="order-form" class="sheet-form">
      <div class="sheet-body">
        <div class="order-types" role="group" aria-label="Jenis pesanan">
          ${['Makan di Tempat', 'Bungkus'].map(type =>
            `<button type="button" data-type="${type}" aria-pressed="${draft.type === type}">${type}</button>`).join('')}
        </div>
        <div id="items"></div>
        <label class="field">Nama pelanggan
          <input id="name" required maxlength="50" autocomplete="name" placeholder="Nama kamu">
        </label>
        <label class="field">Catatan (opsional)
          <textarea id="note" rows="2" maxlength="300" placeholder="Contoh, saus dipisah"></textarea>
        </label>
        <button type="button" id="clear" class="text-button">Kosongkan keranjang</button>
      </div>
      <div class="sheet-actions">
        <div class="total-line"><span>Subtotal</span><strong id="subtotal">${money(subtotal())}</strong></div>
        <p class="order-help" id="order-help">Stok dan total akhir dikonfirmasi lewat WhatsApp. Ketuk Kirim di chat.</p>
        <button type="submit" id="send" class="success wide" aria-describedby="order-help" ${hasPhone ? '' : 'disabled'}>Pesan lewat WhatsApp ↗</button>
        ${hasPhone ? '' : '<p class="error">Nomor WhatsApp kedai belum tersedia.</p>'}
      </div>
    </form>`);

    const items = $('#items');
    items.innerHTML = cart.map(({id, flavor, qty}, index) => {
      const product = find(id);
      return `<div class="cart-row" data-line="${index}">
        <strong>${safe(product.name)}</strong><strong data-line-total>${money(product.price * qty)}</strong>
        <small>${flavor ? safe(flavor) + ' · ' : ''}${money(product.price)} / item</small>
        ${stepper(qty, product.name + (flavor ? ' ' + flavor : ''), true)}
      </div>`;
    }).join('');

    items.onclick = event => {
      const button = event.target.closest('[data-step], [data-remove]');
      if (!button) return;
      const row = button.closest('[data-line]');
      const index = Number(row.dataset.line);
      const line = cart[index];
      if (button.hasAttribute('data-remove')) {
        cart.splice(index, 1);
        saveCart();
        if (!cart.length) {
          openCart();
          $('#continue').focus();
          return;
        }
        const moveFocus = row.contains(document.activeElement);
        removeCartRow(row);
        const remaining = items.querySelectorAll('[data-line]');
        remaining.forEach((item, position) => { item.dataset.line = position; });
        if (moveFocus) {
          remaining[Math.min(index, remaining.length - 1)].querySelector('[data-remove]').focus({preventScroll: true});
        }
      } else {
        line.qty += Number(button.dataset.step);
        saveCart();
        row.querySelector('[data-line-total]').textContent = money(find(line.id).price * line.qty);
        updateStepper(row, line.qty, button);
      }
      $('#subtotal').textContent = money(subtotal());
    };

    $$('[data-type]').forEach(button => {
      button.onclick = () => {
        draft.type = button.dataset.type;
        $$('[data-type]').forEach(option => option.setAttribute('aria-pressed', String(option === button)));
      };
    });
    for (const field of ['name', 'note']) {
      const input = $('#' + field);
      input.value = draft[field];
      input.oninput = () => {
        draft[field] = input.value;
        input.setCustomValidity('');
      };
    }

    $('#order-form').onsubmit = event => {
      event.preventDefault();
      if (!hasPhone) return;
      const name = $('#name');
      name.setCustomValidity(draft.name.trim() ? '' : 'Isi nama pelanggan terlebih dahulu.');
      if (!name.reportValidity()) return;
      const url = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message());
      window.open(url, '_blank', 'noopener,noreferrer');
    };

    $('#clear').onclick = () => {
      if (!window.confirm('Kosongkan keranjang?')) return;
      cart = [];
      Object.assign(draft, {name: '', type: 'Makan di Tempat', note: ''});
      saveCart();
      openCart();
      $('#continue').focus();
    };
  }

  $$('[data-cat]').forEach(button => { button.onclick = () => selectCategory(button.dataset.cat); });
  $('#query').oninput = () => renderMenu();
  $('#reset').onclick = () => {
    $('#query').value = '';
    selectCategory('Semua');
    $('#query').focus();
  };
  $('#list').onclick = event => {
    const image = event.target.closest('.product-photo');
    if (image && !reducedMotion.matches) image.classList.add('is-pressed');
    const button = event.target.closest('[data-add]');
    if (!button) return;
    const product = find(button.dataset.add);
    if (product.flavors) openProduct(product);
    else if (!addProduct(product)) openCart();
  };
  $('#list').addEventListener('animationend', event => {
    if (event.animationName === 'menu-in') $('#list').classList.remove('is-entering');
    if (event.animationName === 'photo-press') event.target.classList.remove('is-pressed');
  });
  $$('[data-open-cart]').forEach(button => { button.onclick = openCart; });
  $('#close').onclick = closeSheet;
  dialog.onclick = event => {
    if (event.target === dialog) closeSheet();
  };
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeSheet();
  });
  dialog.addEventListener('close', () => {
    if (document.activeElement === document.body) {
      const control = [...$$('[data-open-cart]')].find(button => button.offsetWidth && !button.disabled);
      control?.focus();
    }
  });

  renderMenu(true);
  updateSummary();
})();
