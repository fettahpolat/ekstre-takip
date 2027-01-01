/* Ayarlar > Oturum ve cihazlar: bu cihazın süresi, hesabın açık olduğu yerler, uzaktan sonlandırma. */
import { SURELER, cihazAdi } from './oturum.js';

const zaman = t => new Date(t).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function oturumBolumu({ S, el, btn, kutu, calistir }) {
  const a = S.oturumAyari(), durum = el('p', { class: 'soluk', role: 'status' }), liste = el('div');
  const sure = el('select', { onchange: () => { S.oturumAyarYaz({ dk: Number(sure.value) }); durum.textContent = 'Süre bu cihaz için kaydedildi.'; } },
    SURELER.map(([d, ad]) => el('option', { value: String(d), selected: d === a.dk }, ad)));
  const kalici = el('input', { type: 'checkbox', checked: a.kalici, onchange: () => { S.oturumAyarYaz({ kalici: kalici.checked }); durum.textContent = kalici.checked ? 'Sekme kapansa da oturum bu cihazda açık kalır.' : 'Sekme kapanınca şifre yeniden istenir.'; } });
  const oku = async () => {
    liste.replaceChildren(el('p', { class: 'soluk' }, 'Bakılıyor…'));
    let l; try { l = await S.oturumlar(); } catch (e) { liste.replaceChildren(el('p', { class: 'soluk' }, `Açık oturumlar okunamadı: ${e.message}`)); return; }
    if (!l) { liste.replaceChildren(el('p', { class: 'soluk' }, 'Açık oturum listesi için 034 numaralı güncelleme çalıştırılmalı.')); return; }
    const kapat = (soru, is) => () => calistir(async () => { if (!confirm(soru)) return; try { await is(); durum.textContent = 'Sonlandırıldı. O cihazda site açıksa birkaç dakika içinde giriş ekranına döner.'; } finally { await oku(); } });
    liste.replaceChildren(...l.map(o => el('div', { class: 'satir', style: 'justify-content:space-between;align-items:center;padding:8px 0' },
      el('div', {}, el('b', {}, cihazAdi(o.cihaz)), o.bu ? ' (bu cihaz)' : '', el('div', { class: 'soluk' }, `Giriş: ${zaman(o.giris)} · Son görülme: ${zaman(o.son)}${o.ip ? ` · IP: ${o.ip}` : ''}`)),
      o.bu ? null : btn('Sonlandır', kapat(`${cihazAdi(o.cihaz)} üzerindeki oturum kapatılsın mı? Orada yeniden şifre istenir.`, () => S.oturumKapat(o.id)), 'kucuk'))),
    l.filter(o => !o.bu).length > 1 ? btn('Diğerlerinin hepsini sonlandır', kapat('Bu cihaz dışındaki bütün oturumlar kapatılsın mı?', () => S.digerOturumlariKapat())) : '');
  };
  oku();
  return [el('h2', {}, 'Oturum ve cihazlar'), kutu(
    el('label', {}, 'İşlem yapılmazsa oturum ne zaman kapansın?', sure),
    el('label', { class: 'onay' }, kalici, ' Sekme kapansa da bu cihazda açık kalsın'),
    el('p', { class: 'soluk' }, 'Bu iki ayar yalnız bu cihaz içindir. Başkasının da kullandığı bilgisayarda kısa süre seçin ve kutuyu boş bırakın.'),
    durum, el('h3', {}, 'Oturumun açık olduğu yerler'), liste,
    el('p', { class: 'soluk' }, 'Tanımadığınız bir cihaz görürseniz sonlandırın ve şifrenizi değiştirin. "Son görülme" yaklaşık bir saat geriden gelebilir.'))];
}
