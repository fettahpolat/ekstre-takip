/* Silinenler sayfası: silinen kayıtlar ve geri getirme (025). Hesap js/silinenler.js'te; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import { silinenler, silinenOzet, TABLO_ADI } from './silinenler.js';

let liste = null, tur = '';   // liste: null (okunmadı) | 'bekle' | dizi | { hata }
export const sifirla = () => { liste = null; };
export function sayfa(ctx) {
  const { veri, btn, rozet, S } = ctx, bas = el('h1', {}, 'Silinenler');
  if (veri.v16Yok) return [bas, ctx.uyari('s_', 'Bu sayfa için 016 ve 025 numaralı veritabanı güncellemeleri çalıştırılmalı.')];
  if (!liste) { liste = 'bekle'; S.gunlukOku({ islem: 'sil', limit: 1000 }).then(l => { liste = l; }, e => { liste = { hata: e.message }; }).finally(ctx.ciz); }
  if (liste === 'bekle') return [bas, ctx.kutu(el('span', { class: 'soluk' }, 'Yükleniyor…'))];
  if (liste.hata) return [bas, ctx.uyari('k', 'Silinenler okunamadı: ' + liste.hata), btn('Yeniden dene', () => { sifirla(); ctx.ciz(); })];
  const l = silinenler(liste, (t, id) => (veri[t] || []).some(x => x.id === id)), turler = [...new Set(l.map(x => x.tablo))];
  if (!turler.includes(tur)) tur = '';
  const secim = el('select', { 'aria-label': 'Tür', onchange: e => { tur = e.target.value; ctx.ciz(); } }, el('option', { value: '' }, 'Bütün türler'), turler.map(t => el('option', { value: t, selected: t === tur }, TABLO_ADI[t])));
  const getir = x => btn('Geri getir', async () => {
    if (!confirm(`${TABLO_ADI[x.tablo]} geri getirilsin mi?${x.ek ? ` Onunla birlikte silinen ${x.ek} kayıt da gelir.` : ''}`)) return;
    await S.silineniGetir(x.id); sifirla(); await ctx.yenile();
  }, 'kucuk');
  return [bas, el('p', { class: 'soluk' }, 'Yanlışlıkla sildiğiniz kayıt burada durur. Örnek: daireyi silince taksitleri de silinir; "Geri getir" ikisini birlikte ve cari borcuyla geri yazar. Arşivdeki dosyalar ve postalar buraya düşmez.'),
    turler.length > 1 ? ctx.kutu(secim) : null,
    ctx.tablo(['Silindiği zaman', 'Tür', 'Kayıt', ''], l.filter(x => !tur || x.tablo === tur).map(x => () => [new Date(x.zaman).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }), rozet(TABLO_ADI[x.tablo]),
      el('span', {}, silinenOzet(x, { cariAdi: ctx.cariAdi, santiyeAdi: ctx.santiyeAdi, tl, tr }) || '—', x.ek ? el('span', { class: 'soluk' }, ` (+${x.ek} kayıt)`) : null), getir(x)]), { bos: 'Silinmiş kayıt yok.' })];
}
