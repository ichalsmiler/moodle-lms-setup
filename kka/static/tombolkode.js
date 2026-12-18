// Baris tombol simbol di atas editor untuk HP: Tab, kurung, kutip, titik dua, dll. susah diketik di keyboard HP.
// Dipakai halaman Coba dan Kerjakan: KKATombolKode.pasang(elemenWadah, editorCodeMirror).
(function () {
  'use strict';
  const TOMBOL = [
    ['Tab', '    ', 'Sisipkan 4 spasi (indentasi)'],
    ['( )', '()', 'Sisipkan kurung'], ['" "', '""', 'Sisipkan tanda kutip'], [':', ':'], ['=', '='],
    ['[ ]', '[]', 'Sisipkan kurung siku'], ['+', '+'], ['-', '-'], ['*', '*'], ['/', '/'],
    ['<', '<'], ['>', '>'], ['#', '#'], ['_', '_'], [',', ','],
  ];

  function pasang(wadah, editor) {
    if (!wadah || !editor) return;
    wadah.textContent = '';
    for (const [label, teks, nama] of TOMBOL) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', nama || 'Sisipkan ' + label);
      // pointerdown + preventDefault: editor tetap fokus, keyboard HP tidak tertutup.
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        const pasangan = teks.length === 2 && '()[]""'.includes(teks);
        editor.replaceSelection(teks, 'end');
        if (pasangan) {
          const c = editor.getCursor();
          editor.setCursor({ line: c.line, ch: c.ch - 1 });
        }
        editor.focus();
      });
      wadah.appendChild(b);
    }
  }

  window.KKATombolKode = { pasang };
})();
