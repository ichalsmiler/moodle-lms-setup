// Menjelaskan pesan error Python dalam bahasa Indonesia, dan menandai baris yang salah di editor.
// Dipakai halaman Kerjakan dan Coba Python.
(function () {
  'use strict';

  const NAMA_JENIS = {
    SyntaxError: 'Salah penulisan', IndentationError: 'Salah indentasi (spasi di awal baris)',
    TabError: 'Campuran tab dan spasi', NameError: 'Nama tidak dikenal', TypeError: 'Jenis data tidak cocok',
    ValueError: 'Nilai tidak sesuai', ZeroDivisionError: 'Pembagian dengan nol', IndexError: 'Urutan di luar batas',
    KeyError: 'Kunci tidak ada', AttributeError: 'Fungsi/atribut tidak ada', EOFError: 'Masukan habis',
    ModuleNotFoundError: 'Modul tidak tersedia', ImportError: 'Modul tidak tersedia', RecursionError: 'Rekursi terlalu dalam',
    UnboundLocalError: 'Variabel dipakai sebelum diisi', OverflowError: 'Angka terlalu besar',
  };

  // [pola, penjelasan(match)] dicek berurutan, yang pertama cocok dipakai.
  const ATURAN = [
    [/^NameError: name '(.+)' is not defined/, (m) => `Python tidak mengenal nama "${m[1]}". Mungkin salah ketik (huruf besar/kecil berpengaruh), lupa tanda kutip kalau maksudnya teks, atau variabelnya baru diberi nilai di baris setelahnya.`],
    [/^UnboundLocalError: .*'(.+)'/, (m) => `Variabel "${m[1]}" dipakai di dalam fungsi sebelum diberi nilai.`],
    [/^IndentationError: expected an indented block/, () => 'Baris setelah tanda titik dua (:) harus menjorok ke dalam. Tambahkan 4 spasi di awal baris ini.'],
    [/^IndentationError: unexpected indent/, () => 'Baris ini menjorok ke dalam padahal tidak perlu. Hapus spasi di awal baris supaya sejajar dengan baris sebelumnya.'],
    [/^IndentationError: unindent does not match/, () => 'Jumlah spasi di awal baris ini tidak sama dengan baris-baris di atasnya. Samakan indentasinya (kelipatan 4 spasi).'],
    [/^TabError/, () => 'Indentasi mencampur tombol Tab dan spasi. Pakai spasi saja (editor ini otomatis memakai 4 spasi untuk Tab).'],
    [/^SyntaxError: expected ':'/, () => 'Kurang tanda titik dua (:) di akhir baris ini. Baris if, elif, else, for, while, dan def harus diakhiri titik dua.'],
    [/^SyntaxError: unterminated string literal/, () => 'Tanda kutip pembuka teks tidak ditutup. Pastikan teks diapit tanda kutip yang sama di awal dan akhir, misalnya "Halo".'],
    [/^SyntaxError: unterminated triple-quoted string/, () => 'Teks dengan tiga tanda kutip (""") belum ditutup.'],
    [/^SyntaxError: '(.)' was never closed/, (m) => `Tanda "${m[1]}" dibuka tapi tidak pernah ditutup. Tambahkan penutupnya.`],
    [/^SyntaxError: unmatched '(.)'/, (m) => `Ada tanda penutup "${m[1]}" yang tidak punya pasangan pembuka.`],
    [/^SyntaxError: closing parenthesis '(.)' does not match opening parenthesis '(.)'/, (m) => `Kurung penutup "${m[1]}" tidak cocok dengan kurung pembuka "${m[2]}".`],
    [/^SyntaxError: invalid character '(.)'/, (m) => `Ada karakter "${m[1]}" yang tidak boleh dipakai di kode. Biasanya tanda kutip miring dari Word/WhatsApp; ketik ulang tanda kutipnya.`],
    [/^SyntaxError: invalid decimal literal/, () => 'Nama variabel tidak boleh diawali angka, dan angka desimal memakai titik (3.5), bukan koma.'],
    [/^SyntaxError: cannot assign to/, () => 'Sisi kiri tanda = harus nama variabel. Untuk membandingkan, pakai == (dua tanda sama dengan).'],
    [/^SyntaxError: invalid syntax\. Maybe you meant '==' or ':='/, () => 'Untuk membandingkan dua nilai pakai == (dua tanda sama dengan), bukan =.'],
    [/^SyntaxError: Missing parentheses in call to 'print'/, () => 'print harus memakai tanda kurung, misalnya print("Halo").'],
    [/^SyntaxError: expected 'else' after 'if' expression/, () => 'Penulisan if satu baris tidak lengkap. Pisahkan if ke baris sendiri dan akhiri dengan titik dua.'],
    [/^SyntaxError: invalid syntax/, () => 'Penulisan di baris ini tidak sesuai aturan Python. Periksa tanda kutip, kurung, titik dua, dan tanda koma. Kadang kesalahannya ada di baris tepat sebelumnya.'],
    [/^SyntaxError: (.+)/, () => 'Penulisan kode tidak sesuai aturan Python. Periksa tanda kutip, kurung, dan titik dua di baris ini.'],
    [/^TypeError: can only concatenate str \(not "(.+)"\) to str/, (m) => `Teks tidak bisa digabung dengan ${m[1] === 'int' || m[1] === 'float' ? 'angka' : m[1]} memakai +. Ubah jadi teks dengan str(...), atau pakai koma di print(), atau f-string: f"Umur: {umur}".`],
    [/^TypeError: unsupported operand type\(s\) for (.+): '(.+)' and '(.+)'/, (m) => `Operasi ${m[1]} tidak bisa untuk ${jenis(m[2])} dan ${jenis(m[3])}. Hasil input() selalu teks: ubah dulu jadi angka dengan int(...) atau float(...).`],
    [/^TypeError: '(.+)' not supported between instances of '(.+)' and '(.+)'/, (m) => `Tidak bisa membandingkan (${m[1]}) ${jenis(m[2])} dengan ${jenis(m[3])}. Hasil input() itu teks, ubah dulu dengan int(...).`],
    [/^TypeError: (.+)\(\) takes (\d+) positional arguments? but (\d+) (?:was|were) given/, (m) => `Fungsi ${m[1]}() butuh ${m[2]} nilai, tapi diberi ${m[3]}.`],
    [/^TypeError: (.+)\(\) missing (\d+) required positional arguments?/, (m) => `Fungsi ${m[1]}() kurang ${m[2]} nilai saat dipanggil.`],
    [/^TypeError: '(.+)' object is not callable/, (m) => `${jenis(m[1])} tidak bisa dipanggil seperti fungsi. Mungkin nama fungsi tertimpa variabel, atau ada tanda kurung yang tidak perlu.`],
    [/^TypeError: '(.+)' object is not subscriptable/, (m) => `${jenis(m[1])} tidak bisa diambil isinya dengan [ ].`],
    [/^TypeError: (.+)/, () => 'Jenis data yang dipakai tidak cocok untuk perintah ini (misalnya teks dan angka tercampur).'],
    [/^ValueError: invalid literal for int\(\) with base 10: (.+)/, (m) => `int() hanya bisa mengubah teks berisi bilangan bulat, sedangkan nilainya ${m[1]}. Periksa masukan yang diketik, atau pakai float() untuk angka desimal.`],
    [/^ValueError: could not convert string to float: (.+)/, (m) => `float() tidak bisa mengubah ${m[1]} menjadi angka. Angka desimal memakai titik, misalnya 3.5.`],
    [/^ValueError: (.+)/, () => 'Nilai yang diberikan tidak sesuai dengan yang diharapkan perintah ini.'],
    [/^ZeroDivisionError/, () => 'Ada pembagian dengan nol. Periksa nilai pembaginya sebelum membagi.'],
    [/^IndexError: list index out of range/, () => 'Nomor urutan list terlalu besar (atau list kosong). Ingat, urutan dimulai dari 0, jadi list berisi 3 nilai hanya punya urutan 0, 1, 2.'],
    [/^IndexError: string index out of range/, () => 'Nomor urutan huruf terlalu besar. Urutan huruf dimulai dari 0.'],
    [/^KeyError: (.+)/, (m) => `Kunci ${m[1]} tidak ada di dictionary.`],
    [/^AttributeError: '(.+)' object has no attribute '(.+)'/, (m) => `${jenis(m[1])} tidak punya "${m[2]}". Mungkin salah ketik nama fungsinya.`],
    [/^EOFError/, () => 'Program meminta input() lebih banyak dari baris yang ada di kotak "Masukan program". Tambahkan baris masukan.'],
    [/^(ModuleNotFoundError|ImportError): No module named '(.+)'/, (m) => `Modul "${m[2]}" tidak tersedia di web ini.`],
    [/^RecursionError/, () => 'Fungsi memanggil dirinya sendiri terus-menerus tanpa berhenti.'],
  ];

  function jenis(t) {
    return { str: 'teks', int: 'bilangan bulat', float: 'bilangan desimal', list: 'list', NoneType: 'None (kosong)',
      dict: 'dictionary', bool: 'True/False', tuple: 'tuple', function: 'fungsi', builtin_function_or_method: 'fungsi' }[t] || t;
  }

  // Ambil baris, kolom (kalau ada tanda ^), jenis error, dan penjelasan dari teks traceback.
  function jelaskan(teks) {
    const baris = teks.split('\n');
    let noBaris = null, idxFile = -1;
    baris.forEach((b, i) => {
      const m = b.match(/File "main\.py", line (\d+)/);
      if (m) { noBaris = parseInt(m[1], 10); idxFile = i; }
    });
    const akhir = [...baris].reverse().find((b) => /^[A-Za-z]+(Error|Exception|Interrupt)\b|^[A-Za-z]+Error:/.test(b.trim())) || baris.filter((b) => b.trim()).slice(-1)[0] || '';
    const pesanAsli = akhir.trim();
    const namaJenis = (pesanAsli.match(/^([A-Za-z]+)/) || [])[1] || '';
    let penjelasan = '';
    for (const [pola, fn] of ATURAN) {
      const m = pesanAsli.match(pola);
      if (m) { penjelasan = fn(m); break; }
    }
    let kode = '', kolom = null;
    if (idxFile >= 0 && baris[idxFile + 1] && !/^\s*File /.test(baris[idxFile + 1]) && !/Error/.test(baris[idxFile + 1])) {
      kode = baris[idxFile + 1].trim();
      const caret = baris.slice(idxFile + 2, idxFile + 4).find((b) => /^\s*[\^~]+\s*$/.test(b));
      if (caret) {
        const awal = baris[idxFile + 1].search(/\S/);
        kolom = caret.search(/[\^~]/) - awal;
      }
    }
    return { baris: noBaris, kolom, kode, jenis: namaJenis, namaJenis: NAMA_JENIS[namaJenis] || namaJenis, pesanAsli, penjelasan, teks };
  }

  // Tampilkan kotak error di elemen `wadah`, tandai baris di CodeMirror `editor`.
  let tandaAktif = [];
  function hapusTanda(editor) {
    tandaAktif.forEach((t) => {
      if (t.jenis === 'baris') editor.removeLineClass(t.h, 'background', 'baris-galat');
      else if (t.jenis === 'gutter') editor.setGutterMarker(t.h, 'gutter-galat', null);
      else t.h.clear();
    });
    tandaAktif = [];
  }
  function tandai(editor, info) {
    hapusTanda(editor);
    if (!info.baris || info.baris > editor.lineCount()) return;
    const n = info.baris - 1;
    const h = editor.addLineClass(n, 'background', 'baris-galat');
    tandaAktif.push({ jenis: 'baris', h });
    const ikon = document.createElement('span');
    ikon.className = 'ikon-galat'; ikon.textContent = '!'; ikon.title = 'Error di baris ' + info.baris;
    editor.setGutterMarker(n, 'gutter-galat', ikon);
    tandaAktif.push({ jenis: 'gutter', h: n });
    if (info.kolom !== null && info.kolom >= 0) {
      const teksBaris = editor.getLine(n);
      const awal = teksBaris.search(/\S/);
      const ch = Math.min(teksBaris.length, Math.max(0, awal + info.kolom));
      if (ch < teksBaris.length) {
        tandaAktif.push({ jenis: 'mark', h: editor.markText({ line: n, ch }, { line: n, ch: ch + 1 }, { className: 'kolom-galat' }) });
      }
    }
    editor.scrollIntoView({ line: n, ch: 0 }, 80);
  }

  function tampilkan(wadah, editor, teks) {
    const info = jelaskan(teks);
    wadah.textContent = '';
    wadah.hidden = false;
    const judul = document.createElement('div');
    judul.className = 'galat-judul';
    const kiri = document.createElement('strong');
    kiri.textContent = info.baris ? `Error di baris ${info.baris}` : 'Program error';
    const label = document.createElement('span');
    label.className = 'label bahaya';
    label.textContent = info.namaJenis || 'Error';
    judul.append(kiri, label);
    wadah.appendChild(judul);
    if (info.kode) {
      const k = document.createElement('pre');
      k.className = 'galat-kode';
      k.textContent = (info.baris ? info.baris + ' | ' : '') + info.kode;
      wadah.appendChild(k);
    }
    const p = document.createElement('p');
    p.className = 'galat-penjelasan';
    p.textContent = info.penjelasan || 'Baca pesan asli Python di bawah untuk mengetahui penyebabnya.';
    wadah.appendChild(p);
    const aksi = document.createElement('div');
    aksi.className = 'galat-aksi';
    if (info.baris && editor) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tombol biasa kecil';
      b.textContent = 'Tunjukkan baris ' + info.baris;
      b.addEventListener('click', () => { editor.focus(); editor.setCursor({ line: info.baris - 1, ch: editor.getLine(info.baris - 1).length }); tandai(editor, info); });
      aksi.appendChild(b);
    }
    const d = document.createElement('details');
    const s = document.createElement('summary'); s.textContent = 'Pesan asli Python';
    const pre = document.createElement('pre'); pre.textContent = teks;
    d.append(s, pre);
    aksi.appendChild(d);
    wadah.appendChild(aksi);
    if (editor) tandai(editor, info);
    return info;
  }

  function sembunyikan(wadah, editor) {
    wadah.hidden = true;
    wadah.textContent = '';
    if (editor) hapusTanda(editor);
  }

  // Ringkasan satu baris, untuk daftar hasil tes.
  function ringkas(teks) {
    const i = jelaskan(teks);
    return (i.baris ? `Error di baris ${i.baris}: ` : '') + (i.penjelasan || i.pesanAsli);
  }

  window.KKAGalat = { jelaskan, tampilkan, sembunyikan, ringkas, hapusTanda };
})();
