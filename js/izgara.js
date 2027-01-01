/* Excel gibi düzenlenebilir ızgara (016). Veri bilmez: sütunları, satırları ve yazma/silme/yapıştırma fonksiyonlarını dışarıdan alır.
   Klavye: oklar hücre değiştirir · Enter/F2 veya yazmaya başlamak düzenler · Enter kaydedip aşağı, Tab kaydedip sağa geçer · Esc vazgeçer
           Delete hücreyi boşaltır · Ctrl+C hücreyi kopyalar · Ctrl+V Excel'den kopyalanan hücreleri (birden çok satır olabilir) yapıştırır.
   Fare/dokunma: hücreye bir kez tıklamak seçer, seçili hücreye tekrar tıklamak (veya çift tıklamak) düzenler.
   Sıralama (tasi verilirse): satır başındaki ⠿ tutamağı fareyle veya parmakla sürüklenir · Alt+↑ / Alt+↓ satırı taşır.
   En alttaki boş satır yeni kayıttır; zorunlu alanlar dolunca kaydedilir. Kilitli satır (başka sayfadan gelen) düzenlenmez, nedeni gösterilir.

   izgara({ id, sutunlar: [{ ad, etiket, tip, secenek, bicim, genis, dar }], satirlar: [{ id, deger(ad), kilit, rozet, uyari }],
            sütunda sag: sayı gibi sağa yaslanır, sinif: sütuna ek sınıf; satırda hucreKilit(ad): yalnız o hücrenin kilit nedeni, dugum(ad): hücrede metin yerine gösterilecek öğe
            yeniSatir: { deger(ad), ipucu } | null, yaz(satirId, ad, metin) → Promise<yeniId?>, sil(satirId), yapistir(satirId, ad, metin), tasi(satirId, hedefId, sonra) | null, alt: { ad: metin } }) */
import { el, tl, tr } from './dom.js';

export const YENI = '__yeni__';
const durum = new Map();   // ızgara kimliği → { r: satır kimliği, c: sütun adı, odak }

const varsayilanBicim = (s, v) => {
  if (v === null || v === undefined || v === '') return '';
  if (s.bicim) return s.bicim(v);
  if (s.tip === 'para') return tl(v);
  if (s.tip === 'sayi') return Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 3 });
  if (s.tip === 'tarih') return tr(String(v));
  if (s.tip === 'secim') return s.secenek?.[v] ?? String(v);
  return String(v);
};
// Düzenlemeye başlarken kutuya gelen metin: para "27139,65", tarih "14.09.2026"
const duzenMetni = (s, v) => {
  if (v === null || v === undefined) return '';
  if (s.tip === 'para' || s.tip === 'sayi') return String(v).replace('.', ',');
  return varsayilanBicim(s, v);
};

const tabloBul = id => document.querySelector(`table[data-izgara="${CSS.escape(id)}"]`);
const satirIdleri = t => [...t.tBodies[0].rows].map(r => r.dataset.rid);
const sutunAdlari = t => [...t.tHead.rows[0].cells].map(c => c.dataset.alan).filter(Boolean);
const hucreBul = (t, rid, alan) => t?.querySelector(`td[data-rid="${CSS.escape(rid)}"][data-alan="${CSS.escape(alan)}"]`);

/* Seçili hücreyi işaretler ve odaklar (yeniden çizimden sonra da çalışır) */
export function odakla(id) {
  const d = durum.get(id), t = tabloBul(id);
  if (!d || !t || !d.r) return;
  let td = hucreBul(t, d.r, d.c);
  if (!td) { const ids = satirIdleri(t), c = sutunAdlari(t); if (!ids.length) return; d.r = ids.includes(d.r) ? d.r : ids.at(-1); d.c = c.includes(d.c) ? d.c : c[0]; td = hucreBul(t, d.r, d.c); }
  if (!td) return;
  for (const x of t.querySelectorAll('td.aktif')) { x.classList.remove('aktif'); x.tabIndex = -1; }
  td.classList.add('aktif'); td.tabIndex = 0;
  td.focus({ preventScroll: true }); td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function izgara(o) {
  const d = durum.get(o.id) || { r: null, c: null, odak: false };
  durum.set(o.id, d);
  const satirlar = [...o.satirlar, ...(o.yeniSatir ? [{ id: YENI, deger: o.yeniSatir.deger || (() => null), yeni: true }] : [])];
  const sutun = ad => o.sutunlar.find(s => s.ad === ad);
  const satir = rid => satirlar.find(s => s.id === rid);
  let duzen = null;   // { td, kutu, rid, alan, ilk, bitti }

  const sec = (rid, alan) => { d.r = rid; d.c = alan; d.odak = true; odakla(o.id); };
  const komsu = (rid, alan, dr, dc) => {
    const t = tabloBul(o.id), ids = satirIdleri(t), c = sutunAdlari(t);
    let ri = ids.indexOf(rid), ci = c.indexOf(alan);
    ci += dc;
    if (ci >= c.length) { ci = 0; ri++; } else if (ci < 0) { ci = c.length - 1; ri--; }
    ri = Math.max(0, Math.min(ids.length - 1, ri + dr));
    return [ids[ri], c[ci]];
  };
  const hata = e => alert(e?.message || String(e));

  const basla = (td, ilkMetin) => {
    const rid = td.dataset.rid, alan = td.dataset.alan, s = sutun(alan), r = satir(rid);
    if (r?.kilit) { alert(r.kilit); return; }
    const hk = r?.hucreKilit?.(alan); if (hk) { alert(hk); return; }
    if (s.salt) { alert(s.salt); return; }
    const ilk = duzenMetni(s, r.deger(alan));
    const liste = s.tip === 'secim' ? `dl-${o.id}-${alan}` : null;
    const kutu = el('input', { type: 'text', class: 'izgara-kutu', value: ilkMetin ?? ilk, list: liste, inputMode: s.tip === 'para' || s.tip === 'sayi' ? 'decimal' : undefined,
      placeholder: s.tip === 'tarih' ? 'gg.aa.yyyy' : s.tip === 'ay' ? 'Ağustos 2026' : '', 'aria-label': s.etiket });
    duzen = { td, kutu, rid, alan, ilk, bitti: false };
    td.replaceChildren(kutu, liste ? el('datalist', { id: liste }, [...(s.bosYazi ? [s.bosYazi] : []), ...Object.values(s.secenek)].map(v => el('option', { value: v }))) : null);
    td.classList.add('duzende');
    kutu.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); bitir(true, e.shiftKey ? -1 : 1, 0); }
      else if (e.key === 'Tab') { e.preventDefault(); bitir(true, 0, e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); bitir(false, 0, 0); }
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && ilkMetin !== undefined) { e.preventDefault(); bitir(true, e.key === 'ArrowUp' ? -1 : 1, 0); }
      e.stopPropagation();
    });
    kutu.addEventListener('paste', e => {
      const m = e.clipboardData?.getData('text/plain') || '';
      if (/[\t\n]/.test(m.replace(/\r?\n$/, '')) && o.yapistir) { e.preventDefault(); const { rid: r0, alan: a0 } = duzen; duzen.bitti = true; duzen = null; calis(() => o.yapistir(r0, a0, m)); }
    });
    kutu.addEventListener('blur', () => { if (duzen && duzen.kutu === kutu && !duzen.bitti) bitir(true, 0, 0, true); });
    kutu.focus();
    if (ilkMetin === undefined) kutu.select(); else kutu.setSelectionRange(kutu.value.length, kutu.value.length);
  };

  const calis = async f => { try { await f(); } catch (e) { hata(e); } finally { odakla(o.id); } };

  const bitir = async (kaydet, dr, dc, odakKayboldu) => {
    const z = duzen; if (!z || z.bitti) return;
    z.bitti = true;
    const metin = z.kutu.value;
    const [hr, ha] = (dr || dc) ? komsu(z.rid, z.alan, dr, dc) : [z.rid, z.alan];
    if (!kaydet || metin === z.ilk) {
      duzen = null; z.td.classList.remove('duzende');
      z.td.replaceChildren(varsayilanBicim(sutun(z.alan), satir(z.rid).deger(z.alan)));
      if (!odakKayboldu) sec(hr, ha);
      return;
    }
    try {
      const yeniId = await o.yaz(z.rid, z.alan, metin);
      duzen = null;
      if (!odakKayboldu) {   // odak başka hücreye geçtiyse kullanıcının yeni seçimi korunur
        d.r = z.rid === YENI && yeniId && hr === z.rid ? yeniId : hr; d.c = ha;
        d.odak = true; odakla(o.id);
      }
    } catch (e) {
      z.bitti = false;
      hata(e);
      if (document.contains(z.kutu)) { z.kutu.focus(); z.kutu.select(); } else duzen = null;
    }
  };

  /* Satırı sürükleme: pointer olayları fare ve dokunmada aynı çalışır. Kenara yaklaşınca liste kendiliğinden kayar; Esc vazgeçer. */
  const surukle = (e, rid) => {
    if (e.button !== 0 || duzen) return;
    e.preventDefault();
    const tutamak = e.currentTarget, tr0 = tutamak.closest('tr'), tb = tr0.closest('table'), kap = tb.closest('.izgara-kap');
    const trler = [...tb.tBodies[0].rows].filter(r => r.dataset.rid !== YENI);
    let hedef = null, sonra = false, raf = null, y = e.clientY, aktif = true;
    tutamak.setPointerCapture(e.pointerId);
    tr0.classList.add('suruklenen');
    const isaretSil = () => { for (const r of trler) r.classList.remove('birak-ust', 'birak-alt'); };
    const hesapla = () => {
      const r = trler.find(x => y <= x.getBoundingClientRect().bottom) || trler.at(-1), k = r.getBoundingClientRect();
      isaretSil();
      hedef = r === tr0 ? null : r; sonra = y > k.top + k.height / 2;
      hedef?.classList.add(sonra ? 'birak-alt' : 'birak-ust');
    };
    const kaydir = () => {
      raf = null; if (!aktif) return;
      const k = kap.getBoundingClientRect(), yon = y < k.top + 40 ? -1 : y > k.bottom - 40 ? 1 : 0;
      if (yon) { kap.scrollTop += yon * 8; hesapla(); raf = requestAnimationFrame(kaydir); }
    };
    const hareket = ev => { y = ev.clientY; hesapla(); raf ??= requestAnimationFrame(kaydir); };
    const temizle = () => {
      if (!aktif) return; aktif = false;
      isaretSil(); tr0.classList.remove('suruklenen');
      if (raf !== null) cancelAnimationFrame(raf);
      tutamak.removeEventListener('pointermove', hareket); tutamak.removeEventListener('pointerup', birak); tutamak.removeEventListener('pointercancel', temizle);
      document.removeEventListener('keydown', kac, true);
    };
    const birak = () => { const h = hedef?.dataset.rid; temizle(); if (h) calis(() => o.tasi(rid, h, sonra)); };
    const kac = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); temizle(); } };
    tutamak.addEventListener('pointermove', hareket); tutamak.addEventListener('pointerup', birak); tutamak.addEventListener('pointercancel', temizle);
    document.addEventListener('keydown', kac, true);
  };

  const tusa = e => {
    if (duzen) return;
    const td = e.target.closest('td[data-alan]'); if (!td) return;
    const { rid, alan } = td.dataset;
    const git = (dr, dc) => { e.preventDefault(); sec(...komsu(rid, alan, dr, dc)); };
    if (e.altKey && o.tasi && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const yon = e.key === 'ArrowDown' ? 1 : -1, [h] = komsu(rid, alan, yon, 0);
      if (rid !== YENI && h !== YENI && h !== rid) { d.odak = true; calis(() => o.tasi(rid, h, yon > 0)); }
    }
    else if (e.key === 'ArrowDown') git(1, 0);
    else if (e.key === 'ArrowUp') git(-1, 0);
    else if (e.key === 'ArrowRight') git(0, 1);
    else if (e.key === 'ArrowLeft') git(0, -1);
    else if (e.key === 'Tab') git(0, e.shiftKey ? -1 : 1);
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); basla(td); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey) {
      e.preventDefault();
      const r = satir(rid), s = sutun(alan);
      if (r.kilit) return alert(r.kilit);
      const hk = r.hucreKilit?.(alan); if (hk) return alert(hk);
      if (s.salt) return alert(s.salt);
      if (r.deger(alan) === null || r.deger(alan) === undefined || r.deger(alan) === '') return;
      calis(() => o.yaz(rid, alan, ''));
    }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); navigator.clipboard?.writeText(td.textContent || '').catch(() => {}); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); basla(td, e.key); }
  };
  const yapistirOlay = e => {
    if (duzen) return;
    const td = e.target.closest('td[data-alan]'); if (!td) return;
    const m = e.clipboardData?.getData('text/plain') || '';
    if (!m) return;
    e.preventDefault();
    const { rid, alan } = td.dataset, r = satir(rid);
    if (/[\t\n]/.test(m.replace(/\r?\n$/, '')) && o.yapistir) return calis(() => o.yapistir(rid, alan, m));
    const hk = r.kilit || r.hucreKilit?.(alan) || sutun(alan).salt; if (hk) return alert(hk);
    calis(() => o.yaz(rid, alan, m.replace(/\r?\n$/, '')));
  };

  const t = el('table', { class: 'hucreler', 'data-izgara': o.id, onkeydown: tusa, onpaste: yapistirOlay,
    onfocusout: e => { if (!e.relatedTarget || !t.contains(e.relatedTarget)) d.odak = false; } },
    el('thead', {}, el('tr', {}, el('th', { class: 'no' }, '#'), o.sutunlar.map(s => el('th', { 'data-alan': s.ad, class: [s.tip === 'para' || s.tip === 'sayi' || s.sag ? 's' : '', s.genis ? 'genis' : '', s.dar ? 'dar' : '', s.sinif || ''].join(' ').trim() || null, title: s.ipucu || null }, s.etiket)), o.sil ? el('th', { class: 'no' }) : null)),
    el('tbody', {}, satirlar.map((r, i) => el('tr', { 'data-rid': r.id, class: [r.yeni ? 'yeni' : '', r.kilit ? 'kilitli' : '', r.uyari ? 'uyarili' : '', r.sinif || ''].join(' ').trim() || null, title: r.uyari || null },
      el('td', { class: 'no', title: r.kilit || r.uyari || null },
        o.tasi && !r.yeni ? el('button', { type: 'button', class: 'tutamak', tabIndex: -1, title: 'Sürükleyip sırasını değiştirin (Alt+↑ / Alt+↓)', 'aria-label': 'Satırı taşı', onpointerdown: e => surukle(e, r.id) }, '⠿') : null, r.yeni ? (o.yeniSatir.taslak ? '✎' : '+') : String(i + 1), r.kilit ? ' 🔒' : '', r.uyari && !r.kilit ? ' ⚠' : ''),
      o.sutunlar.map(s => el('td', {
        'data-rid': r.id, 'data-alan': s.ad, tabIndex: -1,
        class: [s.tip === 'para' || s.tip === 'sayi' || s.sag ? 's' : '', s.genis ? 'genis' : '', s.dar ? 'dar' : '', s.sinif || ''].join(' ').trim() || null,
        onclick: e => { const td = e.currentTarget; if (duzen?.td === td) return; if (td.classList.contains('aktif')) basla(td); else sec(r.id, s.ad); },
        ondblclick: e => { if (duzen?.td !== e.currentTarget) basla(e.currentTarget); },
      }, r.yeni && i === satirlar.length - 1 && s === o.sutunlar[0] && !r.deger(s.ad) && o.yeniSatir.ipucu ? el('span', { class: 'soluk' }, o.yeniSatir.ipucu) : r.dugum?.(s.ad) || varsayilanBicim(s, r.deger(s.ad)), s === o.sutunlar.at(-1) && r.rozet ? el('span', { class: 'rozet izgara-rozet' }, r.rozet) : null)),
      o.sil ? el('td', { class: 'no' }, !r.yeni && !r.kilit && !r.silinmez ? el('button', { type: 'button', class: 'kucuk tehlike izgara-sil', title: 'Satırı sil', 'aria-label': 'Satırı sil', onclick: () => calis(() => o.sil(r.id)) }, '✕') : null) : null))),
    o.alt ? el('tfoot', {}, el('tr', {}, el('td', { class: 'no' }), o.sutunlar.map(s => el('td', { class: s.tip === 'para' || s.tip === 'sayi' || s.sag ? 's' : null }, o.alt[s.ad] ?? '')), o.sil ? el('td', { class: 'no' }) : null)) : null);

  if (d.odak) setTimeout(() => odakla(o.id), 0);
  return el('div', { class: 'tablo izgara-kap' }, t);
}
