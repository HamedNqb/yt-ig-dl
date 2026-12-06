# دانلودر شخصی یوتیوب / اینستاگرام (PWA)

راهنمای کامل ساخت یک اپ نصب شونده روی **iOS و اندروید** که لینک میگیرید و فایل رو ذخیره میکنید.
همه چیز متن باز و شخصی است؛ هیچ سرویس تجاری یا اپ استوری لازم نیست.

---

## ۰. یک نکته مهم قبل از شروع: چرا «PWA خالص» کار نمیکند؟

مرورگرها به دلایل امنیتی (CORS) اجازه نمیدهند صفحهای که روی دامنهٔ شماست، مستقیم از `youtube.com` یا `instagram.com` محتوا بگیرد.
پس حتماً به یک **بکاند (پروکسی)** نیاز داریم که لینک رو بگیرد، ویدیو رو استخراج کند و به اپ شما بدهد.

ما از **[Cobalt](https://github.com/imputnet/cobalt)** استفاده میکنیم:

- متن باز (AGPL-3.0)، بدون تبلیغات و بدون ذخیرهٔ محتوا — فقط مثل یک پروکسی هوشمند عمل میکند.
- از صدها سرویس پشتیبانی میکند (یوتیوب، اینستاگرام، تیکتاک، توییتر و…).
- نصب آن با یک فایل `docker-compose.yml` است.

**معماری نهایی:**

```
گوشی (PWA روی HTTPS)
   │  POST {url, quality, ...}
   ▼
Caddy (HTTPS + مسیر /api)  ──►  Cobalt (localhost:9000)  ──►  YouTube / Instagram
   │  tunnel URL
   ▼
گوشی → ذخیره فایل
```

> نکته: `api.cobalt.tools` دارای محافظت ربات است و طبق مستنداتش «برای استفاده در پروژههای دیگر نباید بدون اجازه استفاده شود». پس حتماً **نمونهٔ خودتان** بالا بیاورید.

---

## ۱. آنچه لازم دارید

| مورد | اجباری؟ | توضیح |
|---|---|---|
| سرور کوچک (VPS) | بله | حتی 1GB RAM / 1 vCPU کافی است (یک VPS ارزان هم کافی است) |
| دامنه (مثلاً `dl.example.com`) | بله | Caddy به صورت خودکار گواهی HTTPS رایگان میدهد |
| Docker + Docker Compose | بله | روی همان سرور |
| VPN | بله (فقط برای گرفتن لینک و در شرایط خاص) | جزئیات در فصل ۶ |
| کوکی اینستاگرام | گاهی | برای پستهای خصوصی/محدودیت سنی |
| کوکی یوتیوب | گاهی | برای ویدیوهای محدودیت سنی / نیاز به ورود |

---

## ۲. نصب بکاند (مسیر پیشنهادی: VPS + دامنه)

### ۲.۱ نصب Docker روی سرور (اوبونتو)

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

### ۲.۲ تنظیم Cobalt

روی سرور یک پوشه بسازید و فایل `docker-compose.yml`ای که در همین پروژه است را کپی کنید:

```bash
mkdir -p ~/cobalt && cd ~/cobalt
nano docker-compose.yml
```

حتماً `API_URL` را به آدرس عمومی خودتان تغییر دهید (با `/` انتها):

```yaml
API_URL: "https://dl.example.com/api/"
```

> بسیار مهم: `API_URL` همان آدرسی است که مرورگر میبیند، نه `localhost`. اگر این را اشتباه بگذارید، لینک دانلود (tunnel) خراب میشود.

سپس اجرا کنید:

```bash
docker compose up -d
docker compose logs -f cobalt
```

پیشنهاد میکنم دسترسی عمومی به پورت 9000 ندهید (در فایل ما فقط `127.0.0.1:9000` باز است) و همه چیز از پشت Caddy عبور کند.

### ۲.۳ تست سریع بکاند

از روی سرور:

```bash
curl http://127.0.0.1:9000/
```

باید JSONای شامل `cobalt.version` و لیست `services` برگردد.

---

## ۳. Caddy: HTTPS + یک دامنه هم برای اپ هم för API

Caddy به طور خودکار گواهی Let's Encrypt صادر و تمدید میکند. کافی است دامنهٔ شما به IP سرور اشاره کند.

نصب:

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

فایل `/etc/caddy/Caddyfile`:

```caddyfile
dl.example.com {
    encode gzip

    # API -> Cobalt
    handle /api/* {
        uri strip_prefix /api
        reverse_proxy 127.0.0.1:9000
    }

    # PWA -> فایلهای استاتیک
    handle {
        root * /var/www/downloader
        file_server
    }
}
```

```bash
sudo systemctl reload caddy
```

چرا یک دامنه؟ چون:
- مشکل **CORS** حل میشود (همه چیز `dl.example.com` است).
- مشکل **mixed content** حل میشود (HTTPS نباید http صدا بزند).
- نصب PWA روی iOS فقط روی **HTTPS** کار میکند.

---

## ۴. آپلود PWA

پوشهٔ `yt-ig-pwa` را به `/var/www/downloader` کپی کنید:

```bash
sudo mkdir -p /var/www/downloader
sudo cp -r yt-ig-pwa/* /var/www/downloader/
sudo chown -R www-data:www-data /var/www/downloader
```

سپس:

1. اپ را باز کنید → تنظیمات پیشرفته.
2. در فیلد **آدرس سرور Cobalt** وارد کنید: `https://dl.example.com/api`
3. ذخیره کنید.

همان تنظیمات را میشود از طریق کنسول مرورگر هم تست کرد:

```js
fetch('https://dl.example.com/api/', {
  method:'POST',
  headers:{'Accept':'application/json','Content-Type':'application/json'},
  body: JSON.stringify({url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ', videoQuality:'720'})
}).then(r=>r.json()).then(console.log)
```

پاسخ باید `"status": "tunnel"` (یا `redirect` / `picker`) باشد.

### جایگزین بدون VPS

اگر سرور شخصی ندارید، میشود از **Cloudflare Tunnel** (`cloudflared tunnel`) استفاده کنید تا همان کامپیوتر خانگی بدون باز کردن پورت، دارای HTTPS شود. در این حالت حتماً فصل ۶ (VPN روی کامپیوتر) را بخوانید.

---

## ۵. کوکیها (برای اینستاگرام و یوتیوب)

برای محتوای عمومی معمولاً کوکی لازم نیست. ولی این موارد نیاز به کوکی دارند:

- پست/ریلز حساب خصوصی یا دارای محدودیت سنی → کوکی `instagram`
- ویدیو یوتیوب با محدودیت سنی / «ورود لازم است» → کوکی `youtube`

روی سرور، کنار `docker-compose.yml` فایل `cookies.json` بسازید:

```json
{
  "instagram": ["mid=...; ig_did=...; csrftoken=...; ds_user_id=...; sessionid=..."],
  "youtube": ["cookie=...; b=..."]
}
```

سپس در `docker-compose.yml` این دو خط را unwcomment کنید:

```yaml
      COOKIE_PATH: "/cookies.json"
    volumes:
      - ./cookies.json:/cookies.json:ro
```

```bash
docker compose up -d
```

**چگونه کوکی بگیریم؟** در مرورگر وارد سرویس شوید → F12 → تب Network → روی هر درخواست کلیک کنید → در Headers خط `Cookie` را کپی کنید.

> هشدار: کوکی یعنی دسترسی به حساب. از یک حساب فرعی/کم اهمیت استفاده کنید، فایل را هرگز در گیت یا جای عمومی نگذارید و هر ماه یکبار تمدیدش کنید (کوکیها منقضی میشوند).

---

## ۶. مهم: ایران و VPN

چند نکتهٔ دقیق که معمولاً اشتباه گرفته میشود:

1. **گوشی:** برای اینکه لینک ویدیو را از داخل اپ یوتیوب/اینستاگرام کپی کنید، طبیعتاً VPN روشن کنید.
2. **بکاند روی VPS خارج از ایران:** نیازی به VPN روی سرور نیست؛ سرور selbst به یوتیوب/اینستاگرام دسترسی دارد. بعد از اینکه Cobalt لینک مستقیم (tunnel) را روی دامنهٔ خودتان ساخت، حتی میشود VPN گوشی را خاموش کرد و فایل از دامنهٔ شماست.
3. **بکاند روی کامپیوتر خانگی داخل ایران:** حتماً **VPN را روی همان کامپیوتر** روشن کنید (یا مسیر خروجی docker را از VPN بگذرانید). وگرنه Cobalt نمیتواند به یوتیوب/اینستاگرام برسد و ارور `unreachable` میدهد.
4. **HTTPS الزامی است:** حتی با VPN، مرورگر اجازه نمیدهد صفحهٔ HTTPS از آدرس `http://...` بخواند. پس حتماً Caddy/Tunnel با گواهی معتبر.
5. اگر دامنهٔ خودتان فیلتر شد، از دامنهٔ دیگری یا Cloudflare (با نام دامنهٔ معمولی) استفاده کنید.

---

## ۷. نصب روی موبایل

### اندروید (Chrome)

1. آدرس `https://dl.example.com` را در Chrome باز کنید.
2. منو ⋮ → **Install app** / «نصب برنامه» (یا دکمهٔ ⬇ بالای اپ).
3. آیکون «دانلودر من» به صفحهٔ اصلی اضافه میشود и مثل اپ اجرا میشود.

قابلیت اضافه: وقتی لینکی در یوتیوب/اینستاگرام دارید، دکمهٔ **Share** → «دانلودر من» را انتخاب کنید؛ لینک خودکار وارد و دانلود شروع میشود (Share Target در مانیفست تنظیم شده).

### iOS (Safari)

1. آدرس را در **Safari** باز کنید (Chrome iOS هم از Safari استفاده میکند).
2. دکمهٔ **Share** (مربع با پیکان رو به بالا) → **Add to Home Screen**.
3. نام «دانلودر من» را تأیید کنید.

نکات iOS:

- نصب فقط از طریق Safari و با HTTPS معتبر کار میکند.
- فایل ذخیره شده معمولاً در **Files → Downloads** قرار میگیرد (یا بسته به تنظیمات Safari، مستقیم در «دانلودها»).
- اگر دکمهٔ «Add to Home Screen» دیده نشد، مطمئن شوید صفحه کاملاً لود شده و Service Worker ثبت شده است (چند ثانیه صبر کنید).

---

## ۸. استفاده

1. لینک رو کپی و در اپ بچسبونید. حتی اگر متن همراش باشد، اپ خودش URL را پیدا میکند.
2. کیفیت رو انتخاب کنید (مثلاً 720p یا «فقط صدا»).
3. **دریافت فایل** رو بزنید.
4. برای اسلایدهای اینستاگرام، لیستی از فایلها نشان داده میشود؛ هر کدام رو جدا دانلود کنید.

---

## ۹. عیب یابی

| نشانه | دلیل | راه حل |
|---|---|---|
| `Failed to fetch` / «سرور در دسترس نیست» | آدرس API اشتباه، VPN خاموش، یا Cobalt بالا نیامده | `curl http://127.0.0.1:9000/` بگیرید، logs چک کنید، آدرس در تنظیمات درست کنید |
| ارور CORS در کنسول | صفحه HTTP است یا API روی دامنهٔ دیگری است | حتماً از همان دامنهٔ HTTPS با مسیر `/api` استفاده کنید |
| `error.auth.missing` | سرور محافظت شده | Api-Key را در تنظیمات اپ وارد کنید |
| ویدیو یوتیوب «Age restricted» | کوکی لازم است | کوکی `youtube` اضافه کنید |
| اینستاگرام «private / notFound» | حساب خصوصی یا کوکی منقضی | کوکی `instagram` تمدید کنید |
| دانلود شروع میشود ولی تمام نمیشود | VPS/IP توسط یوتیوب مسدود یا کند است | از یک VPS با IP تمیز، یا سرور خانگی + VPN، یا کاهش کیفیت به 480 استفاده کنید |
| Installing روی iOS کار نمیکند | گواهی نامعتبر یا Service Worker ثبت نشده | Caddy لاگ چک کنید؛ صفحه را چند بار رفرش کنید و دوباره Share → Add to Home Screen |
| `local-processing` نشان داده میشود | سرور تکهها را جدا فرستاد | دکمهٔ دانلود هر قسمت رو بزنید (اپ لینکها را لیست میکند) |

---

## ۱۰. ایمنی و قانونی

- فقط محتوای **عمومی** و مربوط به خودتان را دانلود کنید؛ از این ابزار برای نقض کپی رایت یا توزیع مجدد استفاده نکنید.
- Cobalt هیچ محتوایی را ذخیره نمیکند (فقط پروکسی میکند)، ولی مسئولیت استفاده با شماست.
- سرور را عمومی باز نگذارید: از Api-Key / Turnstile یا حداقل محدود کردن IP استفاده کنید.
- کوکیها را محرمانه نگه دارید و در پوشههای عمومی وب سرور قرار ندهید.
- دکمهٔ «Always proxy» در اپ فعال است تا لینک دانلود از دامنهٔ خودتان باشد و مشکل CORS پیش نیاید.

---

## ۱۱. فایلهای این پروژه

```
yt-ig-pwa/
├── index.html              # رابط کاربری RTL
├── app.js                  # منطق API، دانلود با progress، picker
├── sw.js                   # Service Worker (نصب PWA + offline)
├── manifest.webmanifest    # نصب روی iOS/Android + Share Target
├── icons/                  # آیکونها + make_icons.py
├── docker-compose.yml      # نمونهٔ Cobalt (ویرایش API_URL!)
└── README.md               # همین راهنما
```

پشتیبانی: Cobalt docs → https://github.com/imputnet/cobalt/tree/main/docs
