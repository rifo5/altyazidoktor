# AltyazıDoktor

**Altyazı 2 saniye geç geliyor, `ş` yerine `þ` çıkıyor, satırlar üst üste biniyor.** Dosyayı buraya bırak: harfler ve satırlar açılır açılmaz düzelir, kaymayı da filmin üstünde görerek giderirsin.

Oynatıcıda altyazıyı kaydırmak o anı kurtarır, televizyona USB ile taktığında dosya yine bozuktur. AltyazıDoktor dosyanın kendisini düzeltir.

İnternet, üyelik ve kurulacak paket istemez. Asıl dosyana dokunmaz.

![Harfleri bozuk ve geç gelen altyazı, sarı şeridi sola çekince martıların konuşmasına oturuyor, altta eski ve yeni satırlar](docs/kullanim.gif)

Aynı satırlar, önce ve sonra:

| Önce | Sonra |
|---|---|
| `00:00:05,600` Þu çocuðun elindeki simidi gördün mü? | `00:00:03,200` Şu çocuğun elindeki simidi gördün mü? |
| `00:00:07,900` Gördüm. Iþýl ýþýl, bol susamlý. | `00:00:05,500` Gördüm. Işıl ışıl, bol susamlı. |
| `00:00:25,000` Çýðlýk atmadan önce aðzýndakini yutman gerektiðini kaç kere söyledim sana? | `00:00:22,600` Çığlık atmadan önce ağzındakini yutman<br>gerektiğini kaç kere söyledim sana? |

## Başlat

[Node.js](https://nodejs.org) 20 ya da üstü gerekir.

1. Bu sayfada **Code > Download ZIP** de ve klasörü çıkar.
2. `baslat.bat` dosyasına çift tıkla. Tarayıcında açılır.

Daha kısası: altyazıyı, filmi ya da bütün klasörü fareyle tutup **`baslat.bat` üstüne bırak**. Altyazılar filmleriyle birlikte açılır, düzeltilmişi yanlarına kaydedilir.

Yanında dosya yoksa **Örnekle dene** de. Örnekteki iki martılı film de altyazısı da uydurmadır.

### Arayüz açmadan

Altyazıyı `hizli-duzelt.bat` üstüne bırak. Kaç saniye kayacağını sorar, düzeltilmişi `Film.duzeltilmis.srt` adıyla yanına yazar. Bir klasör dolusu dizi bölümünde de çalışır.

## Neler yapıyor

- **Kaydırma:** Sarı şeridi tutup çek, düğmeleri kullan ya da saniyeyi yaz.
- **Cümleden eşitleme:** Filmi bir cümlenin söylendiği ana getir, cümleyi listeden seç. Kaç saniye kaydığını hesaplamak zorunda kalmazsın.
- **Hız farkı:** Altyazı başta doğru, sonda kayıyorsa sonlardan bir cümle daha seç. 23,976 ile 25 kare arasındaki fark böyle düzelir.
- **Harf onarımı:** `þ ð ý`, `ÅŸ Ä± Ã¼`, `&#351;` gibi bozulmaları tanır, iki kez bozulmuş olanı da.
- **Üst üste binen** satırları ayırır, **uzun satırı** anlamlı yerinden böler, **okunmadan geçeni** boşluk varsa uzatır.
- **İstersen** reklamları, `[kapı çalar]` gibi betimlemeleri ve biçim kodlarını çıkarır. Çevirmen adına dokunmaz.
- Satır ekler, siler, düzenler. Araya reklam girdiyse yalnızca bir satırdan sonrasını kaydırır. **Ctrl+Z** çalışır.
- SRT, VTT, ASS ve bunların olduğu ZIP dosyalarını açar. SRT ya da VTT verir.

<p>
  <img src="docs/masaustu.png" alt="Bilgisayarda açık tema" width="71%">
  <img src="docs/telefon.png" alt="Telefon boyutunda koyu tema" width="24%">
</p>

### Televizyonda hâlâ bozuksa

Dosya UTF-8 olarak kaydedilir. Eski televizyonların bir kısmı bunu tanımaz. **Kaydet** bölümünde eski televizyon seçeneğini (Windows-1254) seçip yeniden dene. Televizyon altyazıyı hiç bulmuyorsa **Filmle aynı adı ver** kutusunu işaretle.

### Klavye

| Tuş | Ne yapar |
|---|---|
| Boşluk | Oynatır, durdurur |
| ← → | 5 saniye sarar |
| Shift + ← → | Altyazıyı 0,1 saniye kaydırır |
| Ctrl+Z, Ctrl+Y | Geri alır, yineler |

## Dosyaların nereye gidiyor?

Hiçbir yere. Program yalnızca kendi bilgisayarına (`127.0.0.1`) açılır, ağdaki başka cihazlar göremez. Sayfanın internete bağlanması da [CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) ile kapalıdır.

Asıl altyazının üstüne yazılmaz. **Filmle aynı adı ver** dersen o addaki eski dosya silinmez, sonuna `.yedek` eklenir. Tarayıcında yalnızca ayarların hatırlanır.

## Sınırları

- **Kaymayı kendiliğinden bulmaz.** Filmi dinleyip eşitlemez, bir cümleyi sen gösterirsin.
- Dosyaya `?` ya da `�` olarak kaydedilmiş harf geri gelmez. O satırları gösterir, elle düzeltirsin.
- `þ ð ý` harflerini İzlandaca ve Çekçe metinde bırakır ama karışık dilli dosyada yanılabilir. Öyleyse **Bozuk harf** düğmesini kapat.
- Filmi tarayıcı oynatır. MKV açılmayabilir, AC3 ve DTS ses duyulmaz. O zaman filmi kendi oynatıcında açıp cümlenin süresini elle yaz.
- Görüntüye gömülü altyazıyı, `.sub` dosyasını ve RAR'ı açmaz.
- ASS dosyasının rengi, yazı tipi ve konumu gider. Yalnızca yukarıda duran yazı yukarıda kalır.
- Yaptıkların kaydedene kadar yalnızca açık sayfadadır, sayfayı yenilersen gider.
- Telefondan açılmaz. Sayfa telefon ekranına sığar ama program yalnızca kendi bilgisayarına hizmet verir.
- Windows 11'de Chrome ve Edge ile denendi. Gerçek film yerine 80 saniyelik üretilmiş bir MP4 kullanıldı. **Gerçek televizyon, MKV, Firefox ve Safari denenmedi.**

## Nasıl çalışıyor

Düzeltme kodu tek yerdedir (`web/cekirdek`). Arayüz de `hizli-duzelt.bat` da onu kullanır.

1. **`kodlama.js`** dosyanın hangi kodlamayla yazıldığını bulur, yarısı farklı yazılmış dosyayı satır satır okur.
2. **`harf.js`** yanlış açılıp kaydedilmiş harfleri geri çevirir.
3. **`coz.js`** numarası, boş satırı ya da zamanı bozuk dosyayı da satırlara ayırır.
4. **`duzelt.js`** bütün düzeltmeleri hep aynı sırayla uygular. Sonuç her seferinde asıl dosyadan hesaplanır, bu yüzden her ayar geri alınabilir.
5. **`bol.js`** uzun satır için bütün bölme yerlerini puanlar: cümle sonu iyi, `bir | elma` kötü.
6. **`sunucu/`** dosyaları okur, filmi parça parça gönderir, düzeltilmişi yanına yazar.
7. **`web/ornek.js`** örnek filmi kodla çizer, depoda video yoktur.

Çatısız JavaScript, çalışırken hiçbir paket kullanmaz. Yazı tipi [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), [lisansı](web/yazitipi/LICENSE.txt) yanında.

## Geliştirme

```bash
npm install
npm test
```

`npm install` yalnızca testler içindir. 69 test yarım dakika kadar sürer ve kurulu Chrome ya da Edge'i kullanır. `.bat` testleri dosyayı Gezgin'in bıraktığı gibi verir, adında `&`, `!`, `%` ve boşluk olanlarla dener. Yalnızca Edge için: `ALTYAZI_TARAYICI=msedge`.

## Sırada ne var

- İki dilli altyazı: iki dosyayı üst üste birleştirme
- Sesten otomatik eşitleme
- Altyazıdan kelime listesi çıkarma
