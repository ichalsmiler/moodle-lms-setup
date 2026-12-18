// Contoh proyek. Koordinat dalam satuan kanvas; Uno selalu di (0,0).
const uno = { id: 'uno1', type: 'uno', x: 0, y: 0, rot: 0, props: {} };
const W = (id, a, b, pts, color) => ({ id, a: { part: a[0], pin: a[1] }, b: { part: b[0], pin: b[1] }, pts, color });

export const EXAMPLES = [
  {
    id: 'blink',
    nama: 'Blink: LED berkedip',
    parts: [uno,
      { id: 'led1', type: 'led', x: 150, y: -110, rot: 0, props: { warna: 'merah' } },
      { id: 'r1', type: 'resistor', x: 180, y: -68, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['uno1', 'D13'], ['led1', 'A'], [[116, -30], [157, -30]], '#1d9b4c'),
      W('w2', ['led1', 'K'], ['r1', '1'], [], '#2a6fdb'),
      W('w3', ['r1', '2'], ['uno1', 'GND.2'], [[300, -60], [300, 235], [144, 235]], '#222222')],
    code: `// LED di pin 13 menyala 1 detik, mati 1 detik.
// LED "L" di papan juga ikut berkedip karena terhubung ke pin 13.

void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`,
  },
  {
    id: 'tombol-led',
    nama: 'Tombol menyalakan LED',
    parts: [uno,
      { id: 'btn1', type: 'button', x: 250, y: -100, rot: 0, props: { warna: '#2a6fdb' } },
      { id: 'led1', type: 'led', x: 150, y: -110, rot: 0, props: { warna: 'hijau' } },
      { id: 'r1', type: 'resistor', x: 30, y: -150, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['uno1', 'D2'], ['btn1', '1'], [], '#e67700'),
      W('w2', ['btn1', '2'], ['uno1', 'GND.3'], [[320, -80], [320, 240], [154, 240]], '#222222'),
      W('w3', ['uno1', 'D13'], ['led1', 'A'], [[116, -30], [157, -30]], '#1d9b4c'),
      W('w4', ['led1', 'K'], ['r1', '2'], [[167, -142]], '#2a6fdb'),
      W('w5', ['r1', '1'], ['uno1', 'GND.1'], [[10, -142], [10, -20], [106, -20]], '#222222')],
    code: `// Tekan tombol (klik dan tahan) saat simulasi berjalan.
// Pin 2 memakai INPUT_PULLUP: dibaca HIGH saat dilepas, LOW saat ditekan.

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(13, HIGH);
    Serial.println("Tombol ditekan");
  } else {
    digitalWrite(13, LOW);
  }
  delay(100);
}
`,
  },
  {
    id: 'potensio-pwm',
    nama: 'Potensiometer + kecerahan LED (PWM)',
    parts: [uno,
      { id: 'pot1', type: 'pot', x: 170, y: 250, rot: 180, props: { nilai: 30 } },
      { id: 'led1', type: 'led', x: 170, y: -110, rot: 0, props: { warna: 'kuning' } },
      { id: 'r1', type: 'resistor', x: 200, y: -68, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['pot1', '2'], ['uno1', '5V'], [[175, 230], [134, 230]], '#d62828'),
      W('w2', ['pot1', 'W'], ['uno1', 'A0'], [[195, 240], [184, 240]], '#1d9b4c'),
      W('w3', ['pot1', '1'], ['uno1', 'GND.3'], [[215, 222], [154, 222]], '#222222'),
      W('w4', ['uno1', 'D9'], ['led1', 'A'], [[156, -30], [177, -30]], '#e67700'),
      W('w5', ['led1', 'K'], ['r1', '1'], [], '#2a6fdb'),
      W('w6', ['r1', '2'], ['uno1', 'GND.1'], [[275, -60], [275, -15], [106, -15]], '#222222')],
    code: `// Putar potensiometer: pilih komponennya lalu geser nilai di panel,
// atau arahkan mouse ke potensiometer dan putar roda mouse.

void setup() {
  Serial.begin(9600);
  pinMode(9, OUTPUT);
}

void loop() {
  int nilai = analogRead(A0);          // 0 - 1023
  int terang = map(nilai, 0, 1023, 0, 255);
  analogWrite(9, terang);              // PWM: 0 - 255
  Serial.print("A0 = ");
  Serial.print(nilai);
  Serial.print("  PWM = ");
  Serial.println(terang);
  delay(200);
}
`,
  },
  {
    id: 'servo',
    nama: 'Servo bergerak bolak-balik',
    parts: [uno, { id: 'servo1', type: 'servo', x: 330, y: 60, rot: 0, props: {} }],
    wires: [
      W('w1', ['servo1', 'SIG'], ['uno1', 'D9'], [[310, 92], [310, -20], [156, -20]], '#e67700'),
      W('w2', ['servo1', 'V+'], ['uno1', '5V'], [[300, 82], [300, 240], [134, 240]], '#d62828'),
      W('w3', ['servo1', 'GND'], ['uno1', 'GND.3'], [[290, 72], [290, 225], [154, 225]], '#222222')],
    code: `#include <Servo.h>

Servo motor;

void setup() {
  motor.attach(9);
}

void loop() {
  for (int sudut = 0; sudut <= 180; sudut += 5) {
    motor.write(sudut);
    delay(30);
  }
  for (int sudut = 180; sudut >= 0; sudut -= 5) {
    motor.write(sudut);
    delay(30);
  }
}
`,
  },
  {
    id: 'ultrasonik',
    nama: 'Sensor jarak ultrasonik',
    parts: [uno, { id: 'us1', type: 'ultrasonic', x: 100, y: -160, rot: 0, props: { jarak: 50 } }],
    wires: [
      W('w1', ['us1', 'TRIG'], ['uno1', 'D10'], [], '#e67700'),
      W('w2', ['us1', 'ECHO'], ['uno1', 'D9'], [], '#1d9b4c'),
      W('w3', ['us1', 'VCC'], ['uno1', '5V'], [[135, -90], [-40, -90], [-40, 240], [134, 240]], '#d62828'),
      W('w4', ['us1', 'GND'], ['uno1', 'GND.1'], [[165, -80], [106, -80]], '#222222')],
    code: `// Ubah jarak benda: pilih sensor lalu geser "Jarak benda" di panel.

const int TRIG = 10;
const int ECHO = 9;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);

  long waktu = pulseIn(ECHO, HIGH);   // mikrodetik
  float jarak = waktu * 0.0343 / 2;   // cm
  Serial.print("Jarak: ");
  Serial.print(jarak);
  Serial.println(" cm");
  delay(300);
}
`,
  },
  {
    id: 'buzzer',
    nama: 'Buzzer memainkan nada',
    parts: [uno, { id: 'bz1', type: 'buzzer', x: 230, y: -110, rot: 0, props: {} }],
    wires: [
      W('w1', ['bz1', '+'], ['uno1', 'D8'], [[243, -30], [166, -30]], '#e67700'),
      W('w2', ['bz1', '-'], ['uno1', 'GND.1'], [[257, -45], [106, -45]], '#222222')],
    code: `// Nada do-re-mi-fa-sol-la-si-do. Klik "Jalankan" agar browser boleh membunyikan suara.

int nada[] = {262, 294, 330, 349, 392, 440, 494, 523};

void setup() {
}

void loop() {
  for (int i = 0; i < 8; i++) {
    tone(8, nada[i], 250);
    delay(300);
  }
  delay(1000);
}
`,
  },
  {
    id: 'ldr',
    nama: 'Sensor cahaya (LDR) ke Serial',
    parts: [uno, { id: 'ldr1', type: 'ldr', x: 180, y: 250, rot: 180, props: { cahaya: 60 } }],
    wires: [
      W('w1', ['ldr1', 'VCC'], ['uno1', '5V'], [[225, 230], [134, 230]], '#d62828'),
      W('w2', ['ldr1', 'GND'], ['uno1', 'GND.3'], [[210, 220], [154, 220]], '#222222'),
      W('w3', ['ldr1', 'AO'], ['uno1', 'A1'], [[195, 240], [194, 240]], '#1d9b4c')],
    code: `// Modul LDR: makin terang, nilai analog makin kecil.

void setup() {
  Serial.begin(9600);
}

void loop() {
  int cahaya = analogRead(A1);
  Serial.print("Nilai LDR: ");
  Serial.println(cahaya);
  if (cahaya < 300) Serial.println("  -> terang");
  else if (cahaya > 700) Serial.println("  -> gelap");
  delay(500);
}
`,
  },
  {
    id: 'breadboard-led',
    nama: 'Breadboard: LED dan resistor',
    parts: [uno,
      { id: 'bb1', type: 'breadboard', x: 330, y: 10, rot: 0, props: {} },
      { id: 'led1', type: 'led', x: 383, y: 40, rot: 0, props: { warna: 'merah' } },
      { id: 'r1', type: 'resistor', x: 400, y: 62, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['uno1', 'D13'], ['bb1', 'a5'], [[116, -20], [390, -20]], '#1d9b4c'),
      W('w2', ['bb1', 'a12'], ['bb1', 'tn11'], [], '#222222'),
      W('w3', ['uno1', 'GND.1'], ['bb1', 'tn1'], [[106, -35], [340, -35], [340, 20]], '#222222')],
    code: `// Di breadboard, lubang a-e pada kolom yang sama saling terhubung.
// Kabel hijau: pin 13 -> kolom 5 -> kaki + LED (anoda).
// Kaki - LED di kolom 6 -> resistor 220 ohm -> kolom 12 -> rel - (GND).
// Geser komponen di atas lubang: kakinya otomatis tertancap.

void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(500);
  digitalWrite(13, LOW);
  delay(500);
}
`,
  },
  {
    id: 'led-rgb',
    nama: 'LED RGB berganti warna',
    parts: [uno,
      { id: 'rgb1', type: 'rgb', x: 300, y: -200, rot: 0, props: { jenis: 'katoda' } },
      { id: 'r1', type: 'resistor', x: 200, y: -140, rot: 0, props: { ohm: 220 } },
      { id: 'r2', type: 'resistor', x: 200, y: -110, rot: 0, props: { ohm: 220 } },
      { id: 'r3', type: 'resistor', x: 200, y: -80, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['uno1', 'D11'], ['r1', '1'], [[136, -132]], '#d62828'),
      W('w2', ['uno1', 'D10'], ['r2', '1'], [[146, -102]], '#1d9b4c'),
      W('w3', ['uno1', 'D9'], ['r3', '1'], [[156, -72]], '#2a6fdb'),
      W('w4', ['r1', '2'], ['rgb1', 'R'], [[305, -132]], '#d62828'),
      W('w5', ['r2', '2'], ['rgb1', 'G'], [[325, -102]], '#1d9b4c'),
      W('w6', ['r3', '2'], ['rgb1', 'B'], [[335, -72]], '#2a6fdb'),
      W('w7', ['rgb1', 'COM'], ['uno1', 'GND.1'], [[315, -215], [90, -215], [90, -20], [106, -20]], '#222222')],
    code: `// LED RGB katoda bersama: kaki COM ke GND, R/G/B lewat resistor ke pin PWM.
// analogWrite 0-255 mengatur terang tiap warna; campurannya menghasilkan warna lain.

const int PIN_R = 11;
const int PIN_G = 10;
const int PIN_B = 9;

void warna(int r, int g, int b) {
  analogWrite(PIN_R, r);
  analogWrite(PIN_G, g);
  analogWrite(PIN_B, b);
}

void setup() {
  pinMode(PIN_R, OUTPUT);
  pinMode(PIN_G, OUTPUT);
  pinMode(PIN_B, OUTPUT);
}

void loop() {
  warna(255, 0, 0);   delay(800);  // merah
  warna(0, 255, 0);   delay(800);  // hijau
  warna(0, 0, 255);   delay(800);  // biru
  warna(255, 200, 0); delay(800);  // kuning
  warna(160, 0, 255); delay(800);  // ungu
  warna(255, 255, 255); delay(800); // putih
}
`,
  },
  {
    id: 'seven-segment',
    nama: 'Seven segment: hitung 0-9',
    parts: [uno,
      { id: 'sg1', type: 'seg7', x: 330, y: -120, rot: 0, props: { jenis: 'katoda', warna: 'merah' } },
      { id: 'r1', type: 'resistor', x: 400, y: -100, rot: 0, props: { ohm: 220 } }],
    wires: [
      W('w1', ['uno1', 'D2'], ['sg1', 'A'], [[234, -140], [370, -140]], '#e67700'),
      W('w2', ['uno1', 'D3'], ['sg1', 'B'], [[224, -150], [380, -150]], '#e6b800'),
      W('w3', ['uno1', 'D4'], ['sg1', 'C'], [[214, -10], [370, -10]], '#1d9b4c'),
      W('w4', ['uno1', 'D5'], ['sg1', 'D'], [[204, -20], [350, -20]], '#2a6fdb'),
      W('w5', ['uno1', 'D6'], ['sg1', 'E'], [[194, -30], [340, -30]], '#7048e8'),
      W('w6', ['uno1', 'D7'], ['sg1', 'F'], [[184, -160], [350, -160]], '#0c8599'),
      W('w7', ['uno1', 'D8'], ['sg1', 'G'], [[166, -170], [340, -170]], '#c2255c'),
      W('w8', ['sg1', 'COM.1'], ['r1', '1'], [[360, -180], [395, -180], [395, -92]], '#222222'),
      W('w9', ['r1', '2'], ['uno1', 'GND.2'], [[480, -92], [480, 240], [144, 240]], '#222222')],
    code: `// Seven segment katoda bersama: segmen A-G di pin 2-8, COM lewat resistor ke GND.
// Setiap angka = daftar segmen yang menyala (1) atau mati (0).

const int PIN_SEG[7] = {2, 3, 4, 5, 6, 7, 8};  // A B C D E F G

const byte ANGKA[10][7] = {
  {1,1,1,1,1,1,0},  // 0
  {0,1,1,0,0,0,0},  // 1
  {1,1,0,1,1,0,1},  // 2
  {1,1,1,1,0,0,1},  // 3
  {0,1,1,0,0,1,1},  // 4
  {1,0,1,1,0,1,1},  // 5
  {1,0,1,1,1,1,1},  // 6
  {1,1,1,0,0,0,0},  // 7
  {1,1,1,1,1,1,1},  // 8
  {1,1,1,1,0,1,1},  // 9
};

void tampilkan(int n) {
  for (int i = 0; i < 7; i++) digitalWrite(PIN_SEG[i], ANGKA[n][i]);
}

void setup() {
  for (int i = 0; i < 7; i++) pinMode(PIN_SEG[i], OUTPUT);
}

void loop() {
  for (int n = 0; n <= 9; n++) {
    tampilkan(n);
    delay(700);
  }
}
`,
  },
  {
    id: 'lcd-i2c',
    nama: 'LCD 16x2 I2C: tulisan dan hitungan',
    parts: [uno, { id: 'lcd1', type: 'lcd', x: 340, y: 60, rot: 0, props: { alamat: '0x27' } }],
    wires: [
      W('w1', ['lcd1', 'GND'], ['uno1', 'GND.1'], [[320, 85], [320, -20], [106, -20]], '#222222'),
      W('w2', ['lcd1', 'VCC'], ['uno1', '5V'], [[310, 95], [310, 250], [134, 250]], '#d62828'),
      W('w3', ['lcd1', 'SDA'], ['uno1', 'A4'], [[300, 105], [300, 235], [224, 235]], '#2a6fdb'),
      W('w4', ['lcd1', 'SCL'], ['uno1', 'A5'], [[290, 115], [290, 225], [234, 225]], '#e6b800')],
    code: `// LCD 16x2 dengan modul I2C: hanya 4 kabel (GND, VCC, SDA ke A4, SCL ke A5).
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);  // alamat 0x27, 16 kolom, 2 baris

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);   // kolom 0, baris 0
  lcd.print("Halo, SMADA!");
}

void loop() {
  lcd.setCursor(0, 1);   // kolom 0, baris 1
  lcd.print("Detik: ");
  lcd.print(millis() / 1000);
  delay(250);
}
`,
  },
  {
    id: 'dht',
    nama: 'Sensor suhu DHT11 ke Serial',
    parts: [uno, { id: 'dht1', type: 'dht', x: 330, y: -20, rot: 0, props: { tipe: 'DHT11', suhu: 28, lembap: 65 } }],
    wires: [
      W('w1', ['dht1', 'DATA'], ['uno1', 'D2'], [[350, 70], [380, 70], [380, -30], [234, -30]], '#1d9b4c'),
      W('w2', ['dht1', 'VCC'], ['uno1', '5V'], [[340, 235], [134, 235]], '#d62828'),
      W('w3', ['dht1', 'GND'], ['uno1', 'GND.1'], [[360, 60], [390, 60], [390, -45], [106, -45]], '#222222')],
    code: `// Ubah suhu dan kelembapan: pilih sensor lalu geser nilainya di panel.
// Butuh library "DHT sensor library" (sudah terpasang di Lab Arduino).
#include <DHT.h>

DHT dht(2, DHT11);   // pin data 2, tipe DHT11 (atau DHT22)

void setup() {
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  delay(2000);   // DHT11 hanya boleh dibaca tiap 1-2 detik
  float lembap = dht.readHumidity();
  float suhu = dht.readTemperature();
  if (isnan(lembap) || isnan(suhu)) {
    Serial.println("Gagal membaca sensor. Cek kabelnya.");
    return;
  }
  Serial.print("Suhu: ");
  Serial.print(suhu);
  Serial.print(" C   Kelembapan: ");
  Serial.print(lembap);
  Serial.println(" %");
}
`,
  },
];

export function cloneExample(i) {
  const e = EXAMPLES[i];
  return { nama: e.nama, code: e.code, circuit: JSON.parse(JSON.stringify({ parts: e.parts, wires: e.wires })) };
}
