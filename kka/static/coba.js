// Halaman Coba Python: pilih contoh, jalankan di browser (Pyodide), simpan perubahan di localStorage.
// input() interaktif: program berhenti di input(), siswa mengetik jawaban di bawah Keluaran, lalu program
// dijalankan ulang dari awal dengan semua jawaban sejauh ini (tidak butuh SharedArrayBuffer/header khusus).
(function () {
  'use strict';
  const C = window.KKA_COBA;
  const $ = (id) => document.getElementById(id);
  const BATAS_DETIK = 5;
  const kunci = (id) => 'kka-coba-' + id;
  const KUNCI_JALAN = 'kka-coba-sudah-jalan';
  const PESAN_AWAL = 'Tekan Jalankan untuk melihat hasil programnya di sini.';
  const layarKecil = () => window.matchMedia('(max-width: 860px)').matches;
  const geserHalus = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

  const editor = CodeMirror.fromTextArea($('kode'), {
    mode: 'python', theme: 'kka', lineNumbers: true, gutters: ['CodeMirror-linenumbers', 'gutter-galat'], indentUnit: 4, tabSize: 4, matchBrackets: true,
    // Di HP: jangan ganti huruf besar/koreksi otomatis ("Print" atau kata yang dikoreksi membuat kode error).
    inputStyle: 'contenteditable', spellcheck: false, autocorrect: false, autocapitalize: false,
    extraKeys: {
      Tab: (cm) => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end'),
      'Shift-Tab': (cm) => cm.indentSelection('subtract'),
      'Ctrl-Enter': () => jalankan(), 'Cmd-Enter': () => jalankan(),
    },
  });
  KKATombolKode.pasang($('tombol-kode'), editor);
  // Di HP baris panjang dilipat supaya tidak perlu geser ke samping.
  const aturLipat = () => editor.setOption('lineWrapping', layarKecil());
  aturLipat();
  window.matchMedia('(max-width: 860px)').addEventListener('change', aturLipat);

  // ---------- Kemajuan: contoh yang sudah pernah berhasil dijalankan ----------
  let sudahJalan = [];
  try { sudahJalan = JSON.parse(localStorage.getItem(KUNCI_JALAN) || '[]'); } catch (e) { sudahJalan = []; }
  function tampilkanKemajuan() {
    const ada = C.contoh.filter((c) => sudahJalan.includes(c.id)).length;
    $('kemajuan').textContent = ada ? `${ada} dari ${C.contoh.length} contoh sudah kamu jalankan.` : 'Mulai dari contoh pertama.';
    document.querySelectorAll('.jalur li').forEach((li) => {
      const sudah = sudahJalan.includes(li.dataset.id);
      li.classList.toggle('sudah', sudah);
      li.querySelector('.jalur-tanda').hidden = !sudah;
    });
  }
  function tandaiJalan(id) {
    if (sudahJalan.includes(id)) return;
    sudahJalan.push(id);
    localStorage.setItem(KUNCI_JALAN, JSON.stringify(sudahJalan));
    tampilkanKemajuan();
  }
  tampilkanKemajuan();

  // ---------- Daftar contoh (di HP dilipat) ----------
  function bukaDaftar(buka) {
    document.querySelector('.jalur-sisi').classList.toggle('buka', buka);
    $('tombol-daftar').setAttribute('aria-expanded', buka);
    $('tombol-daftar').textContent = buka ? 'Tutup daftar contoh' : 'Lihat semua contoh';
  }
  $('tombol-daftar').addEventListener('click', () => bukaDaftar(!document.querySelector('.jalur-sisi').classList.contains('buka')));

  // ---------- Contoh ----------
  let aktif = null, memuat = false;
  const indeks = () => C.contoh.indexOf(aktif);
  const berikutnya = () => C.contoh[indeks() + 1] || null;
  const sebelumnya = () => (indeks() > 0 ? C.contoh[indeks() - 1] : null);

  function kosongkanKeluaran() {
    const k = $('keluaran');
    k.textContent = '';
    redup(k, PESAN_AWAL);
    $('lanjut').hidden = true;
    sembunyikanJawab();
    KKAGalat.sembunyikan($('galat'), editor);
  }
  function pilih(id, opsi) {
    opsi = opsi || {};
    const c = C.contoh.find((x) => x.id === id) || C.contoh[0];
    aktif = c;
    document.querySelectorAll('.jalur li').forEach((li) => {
      const ini = li.dataset.id === c.id;
      li.classList.toggle('aktif', ini);
      const b = li.querySelector('.jalur-tombol');
      b.setAttribute('aria-current', ini ? 'step' : 'false');
      b.setAttribute('aria-expanded', ini);
      li.querySelector('.jalur-isi').hidden = !ini;
    });
    $('judul-contoh-ini').textContent = `${c.judul}`;
    $('penjelasan-ini').textContent = c.penjelasan;
    $('sebelumnya').disabled = !sebelumnya();
    $('berikutnya').disabled = !berikutnya();
    let simpanan = null;
    try { simpanan = JSON.parse(localStorage.getItem(kunci(c.id)) || 'null'); } catch (e) { /* abaikan */ }
    memuat = true;
    editor.setValue(simpanan ? simpanan.kode : c.kode);
    memuat = false;
    $('nama-file').textContent = c.id + '.py';
    $('status-simpan').textContent = simpanan ? 'Versi ubahanmu' : 'Contoh asli';
    $('kembalikan').hidden = !simpanan;
    kosongkanKeluaran();
    if (location.hash !== '#' + c.id) history.replaceState(null, '', '#' + c.id);
    if (layarKecil() && opsi.dariDaftar) {
      bukaDaftar(false);
      document.querySelector('.coba-kerja').scrollIntoView({ behavior: geserHalus(), block: 'start' });
    }
    if (opsi.fokus) editor.focus();
  }
  function simpan() {
    if (memuat || !aktif) return;
    const kode = editor.getValue();
    if (kode === aktif.kode) {
      localStorage.removeItem(kunci(aktif.id));
      $('status-simpan').textContent = 'Contoh asli';
      $('kembalikan').hidden = true;
      return;
    }
    localStorage.setItem(kunci(aktif.id), JSON.stringify({ kode, masukan: '' }));
    $('status-simpan').textContent = 'Tersimpan di browser ini';
    $('kembalikan').hidden = false;
  }
  editor.on('change', simpan);
  editor.on('change', () => {
    KKAGalat.hapusTanda(editor);
    if (!memuat && !$('jawab').hidden) {
      // Kode berubah saat program menunggu jawaban: program lama tidak berlaku lagi.
      sembunyikanJawab();
      const k = $('keluaran'); k.textContent = ''; redup(k, 'Kode berubah. Tekan Jalankan untuk mulai lagi.');
    }
  });
  document.querySelectorAll('.jalur-tombol').forEach((b) => b.addEventListener('click', () => pilih(b.dataset.id, { dariDaftar: true })));
  $('sebelumnya').addEventListener('click', () => { const s = sebelumnya(); if (s) pilih(s.id); });
  $('berikutnya').addEventListener('click', () => { const n = berikutnya(); if (n) pilih(n.id); });
  $('kembalikan').addEventListener('click', () => {
    if (!aktif) return;
    localStorage.removeItem(kunci(aktif.id));
    pilih(aktif.id, { fokus: true });
  });
  $('kosongkan').addEventListener('click', () => { editor.setValue(''); simpan(); editor.focus(); });
  $('tombol-lanjut').addEventListener('click', () => {
    const n = berikutnya();
    if (!n) return;
    pilih(n.id);
    if (layarKecil()) document.querySelector('.contoh-ini').scrollIntoView({ behavior: geserHalus(), block: 'start' });
    else document.querySelector(`.jalur-tombol[data-id="${n.id}"]`).focus();
  });
  pilih(location.hash.slice(1));

  // ---------- Python (Pyodide) ----------
  let worker = null, siap = false, antre = null, idJalan = 0;
  function siapkanWorker() {
    siap = false;
    $('status-python').textContent = 'Menyiapkan Python…';
    $('label-jalankan').textContent = 'Menyiapkan…';
    $('jalankan').disabled = true;
    worker = new Worker(C.workerUrl, { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') { siap = true; $('status-python').textContent = 'Python siap'; $('label-jalankan').textContent = 'Jalankan'; $('jalankan').disabled = false; }
      else if (m.type === 'fail') { $('status-python').textContent = 'Python gagal dimuat'; tulis('', 'Python gagal dimuat di browser ini. Muat ulang halaman.\n' + m.error); }
      else if (m.type === 'done' && antre && antre.id === m.id) { clearTimeout(antre.timer); const a = antre; antre = null; a.resolve(m); }
    };
    worker.postMessage({ type: 'init', base: new URL(C.pyodideUrl, location.href).href });
  }
  siapkanWorker();

  function jalankanKode(kode, lines) {
    return new Promise((resolve) => {
      const id = ++idJalan;
      const timer = setTimeout(() => {
        worker.terminate(); antre = null;
        resolve({ out: '', error: 'Program berjalan lebih dari ' + BATAS_DETIK + ' detik dan dihentikan. Mungkin ada perulangan yang tidak pernah berhenti.', timeout: true });
        siapkanWorker();
      }, BATAS_DETIK * 1000);
      antre = { id, resolve, timer };
      worker.postMessage({ type: 'run', id, code: kode, lines, interaktif: true });
    });
  }
  function redup(k, teks) { const s = document.createElement('span'); s.className = 'redup'; s.textContent = teks; k.appendChild(s); }
  function tulis(out, err, timeout) {
    const k = $('keluaran');
    k.textContent = '';
    $('lanjut').hidden = true;
    if (err && !timeout) {
      if (out) k.appendChild(document.createTextNode(out));
      else redup(k, '(tidak ada keluaran sebelum error)');
      KKAGalat.tampilkan($('galat'), editor, err);
      return false;
    }
    KKAGalat.sembunyikan($('galat'), editor);
    if (out) k.appendChild(document.createTextNode(out));
    if (err) { const s = document.createElement('span'); s.className = 'err'; s.textContent = (out ? '\n' : '') + err; k.appendChild(s); }
    if (!out && !err) redup(k, '(program selesai tanpa keluaran)');
    return !err;
  }

  // ---------- input() interaktif ----------
  let jawaban = [];
  function sembunyikanJawab() { $('jawab').hidden = true; $('jawaban').value = ''; }
  function tampilkanJawab() {
    $('jawab').hidden = false;
    $('jawaban').value = '';
    $('jawaban').focus({ preventScroll: true });
    $('jawab').scrollIntoView({ behavior: geserHalus(), block: 'nearest' });
  }
  $('jawab').addEventListener('submit', (e) => {
    e.preventDefault();
    if (antre) return;
    jawaban.push($('jawaban').value);
    proses();
  });

  async function proses() {
    if (!siap || antre) return;
    $('jalankan').disabled = true;
    $('jawab').hidden = true;
    if (!jawaban.length) { const k = $('keluaran'); k.textContent = ''; redup(k, 'Menjalankan…'); }
    const r = await jalankanKode(editor.getValue(), jawaban.slice());
    if (r.perluInput) {
      KKAGalat.sembunyikan($('galat'), editor);
      $('lanjut').hidden = true;
      const k = $('keluaran'); k.textContent = r.out;
      tampilkanJawab();
    } else {
      const berhasil = tulis(r.out, r.error, r.timeout);
      if (berhasil && aktif) {
        tandaiJalan(aktif.id);
        const n = berikutnya();
        if (n) { $('tombol-lanjut').textContent = 'Lanjut: ' + n.judul; $('lanjut').hidden = false; }
      }
      if (layarKecil()) $('panel-keluaran').scrollIntoView({ behavior: geserHalus(), block: 'nearest' });
    }
    $('jalankan').disabled = !siap;
  }
  function jalankan() {
    if (!siap || antre) return;
    jawaban = [];
    proses();
  }
  $('jalankan').addEventListener('click', jalankan);
})();
