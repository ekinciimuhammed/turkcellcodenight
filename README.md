# Turkcell Risk Dashboard

Bu proje, CSV dosyalarından veri okuyarak PostgreSQL veritabanına kaydeder ve React ile görselleştirir.

## Kurulum

### 1. Veritabanı Ayarları
Bu proje PostgreSQL veritabanı gerektirir.
`backend/.env` dosyasını açın ve kendi veritabanı bilgilerinizi girin:

```env
DB_USER=postgres
DB_PASSWORD=YOUR_PASSWORD_HERE
DB_HOST=localhost
DB_NAME=turkcell_case3_db
DB_PORT=5432
```

Eğer veritabanınız henüz oluşmadıysa, PostgreSQL komut satırından oluşturun:
```bash
createdb turkcell_case3_db
```

### 2. Verileri İçe Aktarma
Veritabanı ayarlarını yaptıktan sonra, CSV verilerini veritabanına yüklemek için şu komutu çalıştırın:

```bash
cd backend
npm install
node scripts/importData.js
```

### 3. Backend Sunucusunu Başlatma
```bash
cd backend
node index.js
```
Sunucu `http://localhost:3000` adresinde çalışacaktır.

### 4. Frontend Uygulamasını Başlatma
Yeni bir terminal açın:
```bash
cd frontend
npm install
npm run dev
```
Uygulama `http://localhost:3000` (veya Vite'ın verdiği port) adresinde açılacaktır.

## Proje Yapısı

- `backend/`: Node.js + Express API
- `frontend/`: React + Vite
- `data/`: Kaynak CSV dosyaları (`users.csv`, `events.csv`, `risk_rules.csv`)
# geleceg-yazanlar
