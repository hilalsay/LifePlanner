import { CONTACT_URL, CONTROLLER } from "./meta";
import type { LegalTexts } from "./types";

const who = CONTROLLER.name ? `Veri sorumlusu: ${CONTROLLER.name}.` : "Veri sorumlusu, Life Planner’ı kişisel bir proje olarak işleten kişidir.";
const contact = CONTROLLER.email
  ? `Başvurunu [${CONTROLLER.email}](mailto:${CONTROLLER.email}) adresine gönderebilirsin.`
  : `Life Planner’ı işleten kişiye [GitHub’daki bildirim sayfasından](${CONTACT_URL}) ulaşabilirsin. O sayfa herkese açıktır: adını, e-postanı ya da başka bir kişisel bilgini yazma; yalnızca “KVKK başvurusu yapmak istiyorum” yazman yeterli. Kimliğini doğrulama ve yanıt için özel bir yol orada kararlaştırılır.`;
const support = CONTROLLER.email
  ? `Sorununu [${CONTROLLER.email}](mailto:${CONTROLLER.email}) adresine yazabilirsin.`
  : `Sorunu [GitHub’daki bildirim sayfasına](${CONTACT_URL}) yazabilirsin. Sayfa herkese açıktır; kişisel bilgi yazma.`;

const CONTRACT = "Sözleşmenin kurulması ve ifası (KVKK m.5/2-c)";
const INTEREST = "Meşru menfaat (KVKK m.5/2-f)";
const UNTIL_ACCOUNT = "Hesabını silene kadar";
const UNTIL_DELETED = "Sen silene ya da hesabını silene kadar. Sildiğin kayıt 30 gün sonra kalıcı olarak silinir";
const AI_WHERE = "Life Planner’a bağlı ayrı bir bilgisayarda çalışan açık bir dil modeline (Ollama)";

export const legalTr: LegalTexts = {
  notice: {
    title: "KVKK Aydınlatma Metni",
    lead: "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun (KVKK) 10. maddesine göre, Life Planner’ı kullandığında hangi verinin ne için işlendiğini anlatır.",
    sections: [
      { h: "Veri sorumlusu ve iletişim", body: [who, contact] },
      { h: "Hangi veri, ne için, ne kadar süre", body: [
        { head: ["Veri", "Amaç", "Hukuki sebep", "Süre"], rows: [
          ["Hesap: e-posta adresin, görünen adın, Google kimlik numaran, profil fotoğrafın, kayıt tarihin, ayarların. Eskiden e-posta ve şifreyle açılmış hesaplarda şifrenin geri çevrilemeyen özeti", "Hesabını açmak ve seni tanımak", CONTRACT, `${UNTIL_ACCOUNT}. Eski şifre özeti artık kullanılmaz ve Google ile ilk girişinde silinir`],
          ["Planın: hedeflerin, odakların, önceliklerin, görevlerin, notların, alışkanlıkların, takvimden aktardığın etkinliklerin adı ve saati, kitapların ve kitap notların", "Planını kaydetmek ve sana göstermek", CONTRACT, UNTIL_DELETED],
          ["AIzen: yazdığın mesajlar, aldığın yanıtlar ve haftalık değerlendirmelerin", "Açtıysan yapay zekâ özelliklerini çalıştırmak ve geçmişini göstermek", CONTRACT, UNTIL_DELETED],
          ["Ruh hali ve sağlık kayıtların: ruh hali, enerji, uyku, su, egzersiz, kilo, adım, bunlara yazılan notlar ve etiketler", "Kendi kayıtlarını tutabilmen", "Açık rıza (KVKK m.6/3-a)", "Rızanı geri alana ya da hesabını silene kadar"],
          ["Kullanım sayaçları: hangi gün hangi özelliği kaç kez kullandığın ve son görülme zamanın. Ruh hali ve sağlık bölümü sayılmaz", "Hizmeti işletmek ve iyileştirmek", INTEREST, UNTIL_ACCOUNT],
          ["Güvenlik kayıtları: şüpheli ya da engellenen istekler, hesap açılışı, hesap silinmesi ve yönetici işlemleri için IP adresi, zaman, istenen adres, tarayıcı bilgisi; varsa hesap numarası. Eski kayıtlarda e-posta adresi de bulunabilir", "Saldırıları ve kötüye kullanımı önlemek", INTEREST, "90 gün; süresi dolan kayıt en geç bir gün sonra silinir"],
          ["Sunucu erişim kaydı: IP adresin, istek zamanı, istenen adres (kitap ararken yazdığın kelimeler dahil), tarayıcı bilgin. Hesabına bağlanmaz", "Güvenlik ve hata bulma", INTEREST, "En fazla 15 gün"],
          ["Bu metni okuduğunun ve sağlık verisi rızanın kaydı: metnin sürümü, dili, işlem ve zaman", "Bilgilendirmenin yapıldığını ve rızanı gösterebilmek", INTEREST, UNTIL_ACCOUNT],
          ["Yedekler: güncellemelerden önce alınan veritabanı kopyası", "Arıza durumunda verini geri getirebilmek", INTEREST, "30 günü geçen kopya, bir sonraki güncellemede silinir"],
        ] },
        "Ruh hali ve sağlık bölümü dışında senden sağlık, din, siyasi görüş ya da KVKK m.6’da sayılan diğer özel nitelikli veriler istenmez. Görevlerine, notlarına ve sohbete bu tür bilgileri ya da başkalarının özel bilgilerini yazma.",
      ] },
      { h: "Veriler nasıl toplanır", body: ["Sitedeki formlardan, Google ile girişten ve sunucu kayıtlarından, tamamen otomatik yolla toplanır. Takvim dosyan sunucuya gönderilmez; tarayıcında okunur, yalnızca seçtiğin etkinlikler kaydedilir."] },
      { h: "Kime, ne için aktarılır", body: [
        { head: ["Alıcı", "Amaç", "Giden veri", "Ülke"], rows: [
          ["Keyubu (sunucu sağlayıcısı)", "Sitenin ve veritabanının çalıştığı sunucuyu barındırmak", "Yukarıdaki tabloda yazan, sunucuda duran verilerin tamamı", "Türkiye"],
          ["Google LLC (Google ile giriş)", "Kimliğini doğrulamak", "Google’ın giriş sayfası açılır; Google IP adresini ve Life Planner’a girdiğini görür. Life Planner’a e-postan, adın, profil fotoğrafının adresi ve Google kimlik numaran gelir", "ABD"],
          ["Google LLC (Google Kitaplar ve profil fotoğrafı)", "Kitap aramak, kapak resimlerini ve Google profil fotoğrafını göstermek", "Yalnızca aradığın kelimeler ve resmin adresi; isteği sunucumuz yapar, senin IP adresin gitmez", "ABD"],
        ] },
        `Yapay zekâ özellikleri kapalı gelir. Açarsan, aşağıda yazan bilgiler ${AI_WHERE} gönderilir; bir yapay zekâ şirketine gönderilmez.`,
        "Verilerin satılmaz ve reklam için kullanılmaz. Yetkili kurumların hukuka uygun talepleri bunun dışındadır.",
      ] },
      { h: "Yapay zekâya giden bilgiler", body: [
        "Yalnızca sen açarsan ve özelliği kullandığında gönderilir:",
        { list: [
          "AIzen sohbeti: o sohbetteki mesajların, iliştirdiğin öğeler, bu ayki odakların, bu haftaki önceliklerin, alışkanlıkların ve bugünkü görevlerin.",
          "Haftalık değerlendirme: ilk adın, bu haftaki görevlerin ve durumları, haftalık önceliklerin, alışkanlıkların ve kaç kez yaptığın.",
          "Motivasyon sözü: seninle ilgili hiçbir bilgi.",
        ] },
        "Ruh hali ve sağlık kayıtların yapay zekâya gönderilmez. E-posta adresin de gönderilmez.",
      ] },
      { h: "Kim görebilir", body: [{ list: [
        "Planını, notlarını, sohbetlerini ve sağlık kayıtlarını uygulamada yalnızca sen görürsün.",
        "Yönetici, yönetim panelinde e-posta adresini, adını, kayıt ve son görülme zamanını, özellik başına kayıt sayını ve güvenlik kayıtlarını görebilir. Yazdıkların, ruh hali ve sağlık kayıtların panelde görünmez.",
        "Sunucuyu yöneten kişiler, bakım için veritabanına teknik olarak erişebilir.",
      ] }] },
      { h: "Verini indirmek ve silmek", body: [{ list: [
        "İndirmek için: Ayarlar → Hesap → Verilerimi indir.",
        "Silmek için: Ayarlar → Hesap → Hesabı sil. Hesabın ve içindeki her şey sunucudan hemen silinir.",
        "Güvenlik kayıtlarından e-postan, adın ve hesap numaran hemen çıkarılır; kalan IP adresi ve istek bilgisi en geç 90 gün içinde silinir.",
        "Yedekteki kopya, 30 günü geçtikten sonraki ilk güncellemede silinir.",
      ] }] },
      { h: "Hakların (KVKK m.11)", body: [
        "Veri sorumlusuna başvurarak şunları isteyebilirsin:",
        { list: [
          "Kişisel verinin işlenip işlenmediğini öğrenmek",
          "İşlenmişse buna ilişkin bilgi istemek",
          "İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenmek",
          "Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilmek",
          "Eksik veya yanlış işlenmişse düzeltilmesini istemek",
          "KVKK m.7’deki şartlar çerçevesinde silinmesini veya yok edilmesini istemek",
          "Düzeltme, silme ve yok etme işlemlerinin, verinin aktarıldığı üçüncü kişilere bildirilmesini istemek",
          "Verinin yalnızca otomatik sistemlerle analiz edilmesi sonucu aleyhine bir sonuç çıkmasına itiraz etmek",
          "Kanuna aykırı işleme nedeniyle zarara uğrarsan zararın giderilmesini istemek",
        ] },
        contact,
        "Başvurun en geç 30 gün içinde yanıtlanır. Yanıttan memnun kalmazsan Kişisel Verileri Koruma Kurulu’na şikâyette bulunabilirsin.",
      ] },
      { h: "Değişiklikler", body: ["Bu metin değişirse sürüm numarası ve tarihi güncellenir. Önemli bir değişiklikte, girişten sonra bir kez haber verilir."] },
    ],
  },

  consent: {
    title: "Sağlık Verisi Açık Rıza Metni",
    lead: "Ruh hali ve sağlık bölümü isteğe bağlıdır. Bu kayıtlar özel nitelikli kişisel veri olduğu için yalnızca açık rızanla tutulur (KVKK m.6/3-a).",
    sections: [
      { h: "Neye rıza veriyorsun", body: [
        "Ruh hali, enerji, uyku, su, egzersiz, kilo ve adım bilgilerinin, bunlara yazılan not ve etiketlerin, kendi kayıtlarını sana göstermek amacıyla Life Planner tarafından kaydedilmesine.",
        "Bu kayıtlar sunucuyu barındıran Keyubu’nun Türkiye’deki sunucusunda durur. Yapay zekâya gönderilmez, yönetim panelinde gösterilmez ve başka kimseyle paylaşılmaz.",
      ] },
      { h: "Rıza vermezsen", body: ["Yalnızca bu bölüm kapalı kalır. Life Planner’ın geri kalanını eksiksiz kullanırsın."] },
      { h: "Rızanı geri almak", body: ["İstediğin an Ayarlar → Ruh hali ve sağlık kayıtları bölümünden geri alabilirsin. Geri aldığında yeni kayıt durur ve bu bölümdeki bütün kayıtların silinir. Geri alman, o zamana kadarki işlemeyi hukuka aykırı yapmaz."] },
      { h: "Ayrıntılar", body: ["Veri sorumlusu, saklama süreleri ve hakların için: [Aydınlatma Metni](/aydinlatma)."] },
    ],
  },

  cookies: {
    title: "Çerez ve Yerel Depolama Bilgisi",
    lead: "Life Planner’da reklam, izleme ya da analiz çerezi yoktur. Aşağıdakiler yalnızca giriş yapman ve tercihlerinin hatırlanması için gereklidir; bu yüzden bir çerez izni penceresi görmezsin.",
    sections: [
      { h: "Çerezler", body: [{ head: ["Ad", "Amaç", "Süre"], rows: [
        ["access_token", "Oturumunu açık tutar", "15 dakika; kullandıkça yenilenir"],
        ["refresh_token", "Oturumunu yeniler", "7 gün ya da çıkış yapana kadar"],
        ["session", "Google ile girişin seni başlatan tarayıcıya döndüğünü doğrular", "10 dakika; giriş bitince silinir"],
      ] }] },
      { h: "Tarayıcındaki yerel depolama", body: [{ head: ["Ad", "Amaç", "Süre"], rows: [
        ["lang", "Seçtiğin dil", "Tarayıcı verilerini temizleyene kadar"],
        ["theme", "Seçtiğin görünüm (açık, koyu)", "Tarayıcı verilerini temizleyene kadar"],
        ["pref.hideCompleted", "Asistanda tamamlanan görevleri gizleme tercihin", "Tarayıcı verilerini temizleyene kadar"],
        ["pref.hideHealth", "Ruh hali ve sağlık kartını istemediğini hatırlar", "Tarayıcı verilerini temizleyene ya da bölümü açana kadar"],
        ["lp-task-order-(tarih)", "Bir günün görevlerini dizdiğin sıra (yalnızca görev numaraları)", "Tarayıcı verilerini temizleyene kadar"],
        ["lp-rollover-dismissed-(tarih)", "“Bitmeyenleri taşı” önerisini o gün kapattığını hatırlar", "Tarayıcı verilerini temizleyene kadar"],
        ["page-reload (oturum deposu)", "Güncellemeden sonra sayfanın üst üste yenilenmesini önler", "Sekmeyi kapatana kadar"],
        ["Uygulama önbelleği", "Sitenin dosyalarını saklar, böylece hızlı açılır. Kişisel verini içermez", "Yeni sürüm gelene ya da tarayıcı verilerini temizleyene kadar"],
      ] }, "Hesabını sildiğinde bu tarayıcıdaki yerel depolama da temizlenir."] },
      { h: "Başka siteler", body: ["Life Planner’ın sayfaları tarayıcını başka bir siteye bağlamaz: yazı tipleri sitenin içindedir, kitap kapaklarını ve Google profil fotoğrafını sunucumuz getirir. Tek istisna Google ile giriştir: düğmeye bastığında Google’ın kendi sayfası açılır ve orada [Google’ın gizlilik politikası](https://policies.google.com/privacy?hl=tr) geçerlidir."] },
      { h: "Silmek", body: ["Çerezleri ve yerel depolamayı tarayıcının “site verilerini temizle” seçeneğiyle silebilirsin. Hesabındaki veriler bundan etkilenmez. Ayrıntılar için: [Aydınlatma Metni](/aydinlatma)."] },
    ],
  },

  terms: {
    title: "Kullanım Koşulları",
    lead: "Life Planner, hedeflerini ve günlerini planlaman için ücretsiz, açık kaynaklı, kişisel bir projedir.",
    sections: [
      { h: "Hesabın", body: [{ list: [
        "Life Planner’a Google hesabınla girersin. Google hesabının güvenliği senin sorumluluğundadır.",
        "Hesabını istediğin an Ayarlar → Hesap bölümünden silebilirsin.",
        "Hizmeti bozmaya çalışan ya da başkalarına zarar veren hesaplar kapatılabilir.",
      ] }] },
      { h: "Yazdıkların", body: [{ list: [
        "Yazdıkların senindir. Life Planner onları yalnızca hizmeti sana sunmak için işler.",
        "Şifre, kimlik bilgisi ya da başkasına ait özel bilgi yazma.",
        "Yalnızca kullanma hakkın olan fotoğrafı yükle.",
      ] }] },
      { h: "Yapay zekâ", body: ["AIzen’in yanıtlarını yapay zekâ yazar ve hata içerebilir. Tıbbi, hukuki ya da mali kararlar için bunlara güvenme."] },
      { h: "Sağlık kayıtları", body: ["Ruh hali ve sağlık bölümü yalnızca kendi notlarını tutman içindir. Life Planner tıbbi bir ürün değildir; teşhis ya da öneri sunmaz."] },
      { h: "Hizmetin sürekliliği", body: ["Life Planner kesintisiz çalışma sözü vermez; özellikler değişebilir ya da hizmet durabilir. Önemli verilerin için Ayarlar → Hesap → Verilerimi indir ile kopya al. Bu madde, kanundan doğan haklarını sınırlamaz."] },
      { h: "İletişim", body: [support, "Kişisel verilerin için [Aydınlatma Metni](/aydinlatma) geçerlidir."] },
    ],
  },

  help: {
    title: "Yardım ve SSS",
    lead: "Verilerin, hesabın ve AIzen hakkında sık sorulan sorular.",
    sections: [
      { h: "Hangi verilerimi tutuyorsunuz?", body: ["Hesap bilgilerini (e-posta, ad, profil fotoğrafı), yazdığın planı, açtıysan AIzen sohbetlerini, rıza verdiysen ruh hali ve sağlık kayıtlarını, kullanım sayaçlarını ve güvenlik kayıtlarını. Tam liste, amaçlar ve süreler [Aydınlatma Metni](/aydinlatma) sayfasında."] },
      { h: "Verilerimi nasıl indiririm?", body: ["Ayarlar → Hesap → Verilerimi indir. Hesabındaki her şeyi içeren bir JSON dosyası iner: planın, sohbetlerin, sağlık kayıtların, yüklediğin profil fotoğrafı, rıza kayıtların, kullanım sayaçların ve hesabına bağlı güvenlik kayıtları. Son 30 günde sildiğin kayıtlar dosyada yer almaz."] },
      { h: "Hesabımı nasıl silerim, silince ne kalır?", body: [
        "Ayarlar → Hesap → Hesabı sil. Onay için e-posta adresini yazarsın; silme hemen olur ve geri alınamaz.",
        "Kalanlar: güvenlik kayıtlarında e-postan, adın ve hesap numaran olmadan IP adresi ve istek bilgisi (en fazla 90 gün), sunucu erişim kaydı (en fazla 15 gün) ve yedek kopya (30 günü geçtikten sonraki ilk güncellemede silinir).",
      ] },
      { h: "AIzen hangi bilgilerimi görüyor, nasıl kapatırım?", body: [
        "Yapay zekâ özellikleri kapalı gelir; sen açmadan hiçbir şey gönderilmez. Açarsan AIzen o sohbetteki mesajlarını, iliştirdiğin öğeleri, bu ayki odaklarını, bu haftaki önceliklerini, alışkanlıklarını ve bugünkü görevlerini görür. Haftalık değerlendirme ayrıca ilk adını ve bu haftaki görevlerini kullanır. Ruh hali ve sağlık kayıtların gönderilmez.",
        `Bilgiler ${AI_WHERE} gider, bir yapay zekâ şirketine değil.`,
        "Kapatmak için: Ayarlar → Yapay zekâ özellikleri. Eski sohbetlerin sen silene kadar durur.",
      ] },
      { h: "Sağlık kaydı rızamı nasıl geri alırım?", body: ["Ayarlar → Ruh hali ve sağlık kayıtları → Rızamı geri al. Onaylarsan yeni kayıt durur ve bu bölümdeki bütün kayıtların silinir. Önce bir kopya istersen verilerini indir."] },
      { h: "Google ile girince ne alıyorsunuz?", body: ["E-posta adresini, adını, profil fotoğrafının adresini ve Google kimlik numaranı. Google şifreni, e-postalarını, takvimini ya da kişilerini göremeyiz."] },
      { h: "Doğrulama e-postası gelmedi", body: ["Artık doğrulama e-postası gönderilmiyor. E-posta ve şifreyle kayıt kapandı; giriş yalnızca Google ile yapılır."] },
      { h: "Şifremi unuttum", body: [
        "Life Planner’da artık şifre yok. Eskiden e-posta ve şifreyle açtığın hesaba, aynı e-posta adresine sahip Google hesabınla gir; verilerin yerinde durur.",
        `O adresle bir Google hesabın yoksa bize yaz. ${support}`,
      ] },
      { h: "Sorun bildirmek veya KVKK başvurusu yapmak istiyorum", body: [support, contact, "KVKK başvuruları en geç 30 gün içinde yanıtlanır."] },
    ],
  },
};
