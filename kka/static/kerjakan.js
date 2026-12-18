// Halaman mengerjakan: editor, menjalankan kode (Pyodide di Web Worker), tes, simpan draf, kumpulkan.
(function () {
  'use strict';
  const K = window.KKA;
  const $ = (id) => document.getElementById(id);
  const BATAS_DETIK = 5;
  const kunciLokal = 'kka-draf-' + K.cmid;

  // ---------- Editor ----------
  const ta = $('kode');
  let editor = null;
  if (window.CodeMirror) {
    editor = CodeMirror.fromTextArea(ta, {
      mode: 'python', theme: 'kka', lineNumbers: true, gutters: ['CodeMirror-linenumbers', 'gutter-galat'], indentUnit: 4, tabSize: 4,
      matchBrackets: true, lineWrapping: false, readOnly: false,
      inputStyle: 'contenteditable', spellcheck: false, autocorrect: false, autocapitalize: false,
      extraKeys: {
        Tab: (cm) => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end'),
        'Shift-Tab': (cm) => cm.indentSelection('subtract'),
        'Ctrl-Enter': () => jalankan(), 'Cmd-Enter': () => jalankan(),
        'Ctrl-S': () => simpan(false), 'Cmd-S': () => simpan(false),
      },
    });
  }
  if (editor && window.KKATombolKode) KKATombolKode.pasang($('tombol-kode'), editor);
  const ambilKode = () => (editor ? editor.getValue() : ta.value);
  const setKode = (s) => (editor ? editor.setValue(s) : (ta.value = s));

  // Draf lokal lebih baru dari server (misalnya internet putus): tawarkan.
  try {
    const lokal = JSON.parse(localStorage.getItem(kunciLokal) || 'null');
    if (lokal && lokal.kode !== ambilKode() && K.canedit) {
      if (confirm('Ada kode yang belum tersimpan ke LMS dari ' + new Date(lokal.waktu).toLocaleString('id-ID') + '. Pakai kode itu?')) {
        setKode(lokal.kode);
      } else {
        localStorage.removeItem(kunciLokal);
      }
    }
  } catch (e) { /* abaikan */ }

  let kodeTersimpan = ambilKode();
  let hasilTesTerakhir = null; // {lulus, total, kode}
  const ubah = () => {
    if (!K.canedit) return;
    const kode = ambilKode();
    if (kode !== kodeTersimpan) {
      localStorage.setItem(kunciLokal, JSON.stringify({ kode, waktu: Date.now() }));
      $('status-simpan').textContent = 'Ada perubahan belum tersimpan';
    }
  };
  if (editor) editor.on('change', () => window.KKAGalat && KKAGalat.hapusTanda(editor));
  if (editor) editor.on('change', ubah); else ta.addEventListener('input', ubah);

  // ---------- Python (Pyodide) ----------
  let worker = null, siap = false, antre = null, idJalan = 0;
  const statusPy = $('status-python');
  const tombolJalan = $('jalankan'), tombolCek = $('cek');

  function siapkanWorker() {
    siap = false;
    statusPy.textContent = 'Menyiapkan Python…';
    [tombolJalan, tombolCek].forEach((b) => b && (b.disabled = true));
    worker = new Worker(K.workerUrl, { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') {
        siap = true;
        statusPy.textContent = 'Python 3 · berjalan di browser';
        [tombolJalan, tombolCek].forEach((b) => b && (b.disabled = false));
      } else if (m.type === 'fail') {
        statusPy.textContent = 'Python gagal dimuat';
        tulisKeluaran('', 'Python gagal dimuat di browser ini. Muat ulang halaman.\n' + m.error);
      } else if (m.type === 'done' && antre && antre.id === m.id) {
        clearTimeout(antre.timer);
        const a = antre; antre = null;
        a.resolve(m);
      }
    };
    worker.postMessage({ type: 'init', base: new URL(K.pyodideUrl, location.href).href });
  }
  siapkanWorker();

  function jalankanKode(kode, stdin) {
    return new Promise((resolve) => {
      const id = ++idJalan;
      const timer = setTimeout(() => {
        // Perulangan tanpa henti: hentikan worker, siapkan ulang.
        worker.terminate();
        antre = null;
        resolve({ out: '', error: 'Program berjalan lebih dari ' + BATAS_DETIK + ' detik dan dihentikan. Mungkin ada perulangan yang tidak pernah berhenti, atau input() yang kurang.', timeout: true });
        siapkanWorker();
      }, BATAS_DETIK * 1000);
      antre = { id, resolve, timer };
      worker.postMessage({ type: 'run', id, code: kode, stdin });
    });
  }

  const keluaran = $('keluaran');
  function tulisKeluaran(out, err, timeout) {
    const kotak = $('galat');
    keluaran.textContent = '';
    if (err && !timeout && window.KKAGalat && kotak) {
      // Error Python: keluaran sebelum error tetap tampil, penjelasan error di kotak terpisah + baris ditandai.
      if (out) keluaran.appendChild(document.createTextNode(out));
      else keluaran.innerHTML = '<span class="redup">(tidak ada keluaran sebelum error)</span>';
      KKAGalat.tampilkan(kotak, editor, err);
      kotak.dataset.ada = '1';
      return;
    }
    if (kotak && window.KKAGalat) { KKAGalat.sembunyikan(kotak, editor); delete kotak.dataset.ada; }
    if (out) keluaran.appendChild(document.createTextNode(out));
    if (err) {
      const s = document.createElement('span');
      s.className = 'err';
      s.textContent = (out ? '\n' : '') + err;
      keluaran.appendChild(s);
    }
    if (!out && !err) {
      const s = document.createElement('span');
      s.className = 'redup';
      s.textContent = '(program selesai tanpa keluaran)';
      keluaran.appendChild(s);
    }
  }

  function pilihTab(nama) {
    const tes = $('hasil-tes');
    $('tab-keluaran').setAttribute('aria-selected', nama === 'keluaran');
    keluaran.hidden = nama !== 'keluaran';
    const kotak = $('galat');
    if (kotak && kotak.dataset.ada) kotak.hidden = nama !== 'keluaran';
    if (tes) { $('tab-tes').setAttribute('aria-selected', nama === 'tes'); tes.hidden = nama !== 'tes'; }
  }
  $('tab-keluaran').addEventListener('click', () => pilihTab('keluaran'));
  if ($('tab-tes')) $('tab-tes').addEventListener('click', () => pilihTab('tes'));

  async function jalankan() {
    if (!siap || antre) return;
    pilihTab('keluaran');
    tombolJalan.disabled = true;
    keluaran.textContent = 'Menjalankan…';
    const r = await jalankanKode(ambilKode(), $('stdin').value);
    tulisKeluaran(r.out, r.error, r.timeout);
    tombolJalan.disabled = !siap;
  }
  tombolJalan.addEventListener('click', jalankan);

  const rapikan = (s) => s.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

  async function cekTes() {
    if (!K.tests.length) return null;
    while (!siap) { await new Promise((r) => setTimeout(r, 200)); }
    const kode = ambilKode();
    const daftar = $('hasil-tes');
    pilihTab('tes');
    daftar.innerHTML = '<li style="color:var(--muted)">Menjalankan tes…</li>';
    if (tombolCek) tombolCek.disabled = true;
    const hasil = [];
    for (let i = 0; i < K.tests.length; i++) {
      const t = K.tests[i];
      const r = await jalankanKode(kode, t.input);
      const lulus = !r.error && rapikan(r.out) === rapikan(t.output);
      hasil.push({ t, r, lulus });
    }
    const jumlah = hasil.filter((h) => h.lulus).length;
    $('tab-tes').textContent = 'Hasil tes · ' + jumlah + ' dari ' + hasil.length + ' lulus';
    daftar.textContent = '';
    hasil.forEach((h, i) => {
      const li = document.createElement('li');
      li.className = h.lulus ? 'lulus' : 'gagal';
      const masuk = h.t.input ? h.t.input.replace(/\n/g, ' ⏎ ') : '(tanpa masukan)';
      li.innerHTML = '<span class="hasil"></span><span></span>';
      li.children[0].textContent = h.lulus ? 'Lulus' : 'Gagal';
      li.children[1].textContent = 'Tes ' + (i + 1) + ' · masukan ' + masuk;
      if (!h.lulus) {
        const d = document.createElement('div');
        d.className = 'rinci';
        d.textContent = 'Diharapkan:\n' + h.t.output + '\nKeluaranmu:\n' + (rapikan(h.r.out) || '(kosong)') + (h.r.error ? '\n' + (h.r.timeout || !window.KKAGalat ? h.r.error : KKAGalat.ringkas(h.r.error)) : '');
        li.appendChild(d);
      }
      daftar.appendChild(li);
    });
    if (tombolCek) tombolCek.disabled = false;
    hasilTesTerakhir = { lulus: jumlah, total: hasil.length, kode };
    return hasilTesTerakhir;
  }
  if (tombolCek) tombolCek.addEventListener('click', cekTes);

  // ---------- Simpan / kumpulkan ----------
  const ringkasTes = () => (hasilTesTerakhir && hasilTesTerakhir.kode === ambilKode()
    ? hasilTesTerakhir.lulus + ' dari ' + hasilTesTerakhir.total + ' tes lulus' : '');

  async function kirim(submit, acceptstatement) {
    const res = await fetch(K.simpanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF': K.csrf },
      body: JSON.stringify({ code: ambilKode(), testsummary: ringkasTes(), submit, acceptstatement }),
    });
    let data;
    try { data = await res.json(); } catch (e) { data = { ok: false, message: 'Server KKA tidak menjawab.' }; }
    if (data.relogin) { location.href = '/'; }
    return data;
  }

  let menyimpan = false;
  async function simpan(otomatis) {
    if (!K.canedit || menyimpan) return;
    const kode = ambilKode();
    if (kode === kodeTersimpan || !kode.trim()) {
      if (!otomatis) $('status-simpan').textContent = kode.trim() ? 'Draf sudah tersimpan' : 'Kode masih kosong';
      return;
    }
    menyimpan = true;
    $('status-simpan').textContent = 'Menyimpan…';
    try {
      const r = await kirim(false, false);
      if (r.ok) {
        kodeTersimpan = kode;
        localStorage.removeItem(kunciLokal);
        $('status-simpan').textContent = 'Draf tersimpan di LMS · ' + r.waktu;
      } else {
        $('status-simpan').textContent = 'Gagal menyimpan: ' + r.message;
      }
    } catch (e) {
      $('status-simpan').textContent = 'Gagal menyimpan (cek internet). Kode aman di browser ini.';
    }
    menyimpan = false;
  }
  if ($('simpan')) $('simpan').addEventListener('click', () => simpan(false));
  if (K.canedit) setInterval(() => simpan(true), 60000);
  window.addEventListener('beforeunload', (e) => {
    if (K.canedit && ambilKode() !== kodeTersimpan) { e.preventDefault(); e.returnValue = ''; }
  });

  const dialog = $('dialog-kumpul');
  if ($('kumpulkan')) {
    $('kumpulkan').addEventListener('click', async () => {
      if (!ambilKode().trim()) { alert('Kode masih kosong.'); return; }
      $('dk-galat').hidden = true;
      $('dk-kirim').disabled = false;
      dialog.showModal();
      const kotak = $('dk-tes');
      if (!K.tests.length) {
        kotak.className = 'ringkas-tes netral';
        kotak.textContent = 'Latihan ini tidak punya tes otomatis.';
        return;
      }
      kotak.className = 'ringkas-tes netral';
      kotak.textContent = 'Menjalankan tes…';
      const h = ringkasTes() ? hasilTesTerakhir : await cekTes();
      kotak.className = 'ringkas-tes ' + (h.lulus === h.total ? 'ok' : 'kurang');
      kotak.textContent = 'Hasil tes terakhir: ' + h.lulus + ' dari ' + h.total + ' lulus' +
        (h.lulus === h.total ? '' : '. Kamu tetap boleh mengumpulkan.');
    });
    $('dk-batal').addEventListener('click', () => dialog.close());
    $('dk-kirim').addEventListener('click', async () => {
      const setuju = K.needStatement ? $('dk-pernyataan').checked : false;
      if (K.needStatement && !setuju) {
        $('dk-galat').textContent = 'Centang pernyataan dulu.';
        $('dk-galat').hidden = false;
        return;
      }
      $('dk-kirim').disabled = true;
      $('dk-kirim').textContent = 'Mengirim…';
      try {
        const r = await kirim(true, setuju);
        if (r.ok && r.status === 'submitted') {
          kodeTersimpan = ambilKode();
          localStorage.removeItem(kunciLokal);
          $('dk-isi').hidden = true;
          $('dk-berhasil').hidden = false;
          $('dk-waktu').textContent = 'Latihan masuk ke tugas Moodle pada ' + r.waktu + '. Guru akan menilai di LMS.';
          return;
        }
        $('dk-galat').textContent = r.ok ? 'Kode tersimpan sebagai draf, tapi belum terkumpul. Coba lagi atau kumpulkan lewat LMS.' : r.message;
      } catch (e) {
        $('dk-galat').textContent = 'LMS tidak bisa dihubungi. Kode kamu aman sebagai draf di browser ini, coba kumpulkan lagi.';
      }
      $('dk-galat').hidden = false;
      $('dk-kirim').disabled = false;
      $('dk-kirim').textContent = 'Kumpulkan ke LMS';
    });
  }
})();
