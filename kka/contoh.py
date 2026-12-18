"""Contoh kode untuk halaman Coba Python (pengenalan). Urut dari yang paling dasar."""

CONTOH = [
    {
        "id": "halo",
        "judul": "1. Halo, dunia",
        "topik": "print",
        "penjelasan": "print() menampilkan tulisan ke layar. Teks ditulis di antara tanda kutip.",
        "kode": 'print("Halo, dunia!")\nprint("Saya belajar Python di SMAN 2 Makassar")\n',
        "masukan": "",
    },
    {
        "id": "variabel",
        "judul": "2. Variabel",
        "topik": "menyimpan data",
        "penjelasan": "Variabel adalah nama untuk menyimpan nilai. Ada teks (str), bilangan bulat (int), "
                      "dan bilangan desimal (float). type() menunjukkan jenisnya.",
        "kode": 'nama = "Andi"\numur = 16\ntinggi = 165.5\n\nprint(nama, "berumur", umur, "tahun")\n'
                'print("Tinggi:", tinggi, "cm")\nprint(type(nama), type(umur), type(tinggi))\n',
        "masukan": "",
    },
    {
        "id": "input",
        "judul": "3. Input dari pengguna",
        "topik": "input",
        "penjelasan": "input() menghentikan program dan menunggu kamu mengetik jawaban di bawah Keluaran. Hasilnya selalu teks, jadi pakai int() "
                      "kalau ingin angka.",
        "kode": 'nama = input("Siapa namamu? ")\numur = int(input("Berapa umurmu? "))\n\n'
                'print("Halo,", nama)\nprint("Tahun depan kamu berumur", umur + 1)\n',
        "masukan": "Budi\n16",
    },
    {
        "id": "hitung",
        "judul": "4. Operasi hitung",
        "topik": "+  -  *  /  //  %  **",
        "penjelasan": "Python bisa jadi kalkulator. // membagi lalu membulatkan ke bawah, % sisa bagi, ** pangkat. "
                      "f-string (f\"...\") memasukkan nilai ke dalam teks.",
        "kode": 'a = 17\nb = 5\n\nprint(f"{a} + {b} = {a + b}")\nprint(f"{a} - {b} = {a - b}")\n'
                'print(f"{a} x {b} = {a * b}")\nprint(f"{a} / {b} = {a / b}")\n'
                'print(f"{a} // {b} = {a // b}")\nprint(f"{a} % {b} = {a % b}")\nprint(f"{a} ** 2 = {a ** 2}")\n',
        "masukan": "",
    },
    {
        "id": "if",
        "judul": "5. Percabangan",
        "topik": "if, elif, else",
        "penjelasan": "if menjalankan perintah hanya kalau syaratnya benar. Perhatikan titik dua (:) dan "
                      "spasi di awal baris (indentasi). Jalankan beberapa kali dengan nilai berbeda dan lihat predikatnya.",
        "kode": 'nilai = int(input("Masukkan nilai: "))\n\nif nilai >= 90:\n    print("Predikat A")\nelif nilai >= 75:\n'
                '    print("Predikat B, lulus")\nelse:\n    print("Remedial")\n',
        "masukan": "82",
    },
    {
        "id": "for",
        "judul": "6. Perulangan for",
        "topik": "for, range",
        "penjelasan": "for mengulang perintah sebanyak yang ditentukan. range(1, 6) menghasilkan 1 sampai 5 "
                      "(angka terakhir tidak ikut).",
        "kode": 'for i in range(1, 6):\n    print("Perulangan ke-", i)\n\n'
                'print()\nfor i in range(1, 11):\n    print(f"7 x {i} = {7 * i}")\n',
        "masukan": "",
    },
    {
        "id": "while",
        "judul": "7. Perulangan while",
        "topik": "while",
        "penjelasan": "while mengulang selama syaratnya benar. Pastikan nilainya berubah, kalau tidak "
                      "perulangan tidak pernah berhenti (web ini menghentikannya setelah 5 detik).",
        "kode": 'tabungan = 0\nminggu = 0\n\nwhile tabungan < 100000:\n    tabungan += 15000\n    minggu += 1\n\n'
                'print(f"Setelah {minggu} minggu, tabungan Rp{tabungan}")\n',
        "masukan": "",
    },
    {
        "id": "list",
        "judul": "8. List",
        "topik": "kumpulan data",
        "penjelasan": "List menyimpan banyak nilai sekaligus. Urutan dimulai dari 0. len() menghitung isi, "
                      "sum() menjumlahkan, append() menambah.",
        "kode": 'nilai = [80, 75, 92, 68]\nnilai.append(88)\n\nprint("Semua nilai:", nilai)\n'
                'print("Nilai pertama:", nilai[0])\nprint("Jumlah siswa:", len(nilai))\n'
                'print("Rata-rata:", sum(nilai) / len(nilai))\nprint("Tertinggi:", max(nilai))\n\n'
                'for n in nilai:\n    if n < 75:\n        print(n, "perlu remedial")\n',
        "masukan": "",
    },
    {
        "id": "fungsi",
        "judul": "9. Fungsi",
        "topik": "def, return",
        "penjelasan": "Fungsi adalah kumpulan perintah yang diberi nama supaya bisa dipakai berulang. "
                      "return mengirim hasilnya kembali.",
        "kode": 'def luas_persegi_panjang(panjang, lebar):\n    return panjang * lebar\n\n'
                'def sapa(nama):\n    print(f"Halo, {nama}! Selamat belajar.")\n\n'
                'sapa("Citra")\nprint("Luas:", luas_persegi_panjang(8, 5))\nprint("Luas:", luas_persegi_panjang(12, 3))\n',
        "masukan": "",
    },
    {
        "id": "galat",
        "judul": "10. Membaca pesan error",
        "topik": "debugging",
        "penjelasan": "Kode ini sengaja salah. Jalankan, lalu baca pesan error: baris ke berapa dan apa "
                      "masalahnya. Perbaiki sampai berjalan.",
        "kode": 'nama = "Dewi"\numur = 17\n\nprint("Nama: " + nama)\nprint("Umur: " + umur)\n',
        "masukan": "",
    },
]
