import test from 'node:test';
import assert from 'node:assert/strict';
import { santiyeIsleri, SEKME_ANAHTARLARI, sekmeGrubu } from '../js/santiye-isler.js';

const bugun = '2026-12-22', temel = ['isyeri_bildirgesi', 'yapi_ruhsati', 'insaat_sozlesmesi', 'sirket_evraki'];
const bos = { cekler: [], vergi_odemeleri: [], daireler: [], taksitler: [], bordro: [], sgk_dosyalari: [], santiye_belgeleri: [] };

test('bekleyen işler yalnız o şantiyenindir; şirket geneli kayıt karışmaz', () => {
  const v = { ...bos,
    cekler: [{ santiye_id: 's1', yon: 'verilen', durum: 'portfoy', vade: '2026-12-01', tutar: 1 }, { santiye_id: 's2', yon: 'verilen', durum: 'portfoy', vade: '2026-12-01', tutar: 1 }],
    vergi_odemeleri: [{ santiye_id: null, tur: 'kdv', vade: '2026-12-01', ana_tutar: 5 }, { santiye_id: 's2', tur: 'sgk_prim', vade: '2026-12-01', ana_tutar: 5 }] };
  const a = santiyeIsleri(v, 's1', bugun);
  assert.deepEqual(a.map(x => x.sekme), ['cekler', 'sgk']);
  assert.equal(a[0].seviye, 'yuksek');
  assert.ok(santiyeIsleri(v, 's2', bugun).some(x => x.sekme === 'vergi'));
});

test('SGK dosyası: eksik belge, bitmiş inşaat ve düşük işçilik; belgeler tamam ve ilişiksizse iş kalmaz', () => {
  const d = { id: 'd1', santiye_id: 's1', ad: 'A blok', durum: 'bitti', alan_m2: 1000, birim_maliyet: 18200, iscilik_orani: 9, bildirilen_kazanc: 100 };
  const m = santiyeIsleri({ ...bos, sgk_dosyalari: [d] }, 's1', bugun).map(x => x.metin).join('|');
  assert.match(m, /4 temel belge eksik/); assert.match(m, /ilişiksizlik/); assert.match(m, /altında/);
  // başka dosyanın belgesi bu dosyayı tamamlamaz; dosyasız (şantiye geneli) belge tamamlar
  const bel = o => temel.map(kategori => ({ santiye_id: 's1', kategori, ...o }));
  const acik = { ...d, durum: 'acik' };
  assert.equal(santiyeIsleri({ ...bos, sgk_dosyalari: [acik], santiye_belgeleri: bel({ sgk_dosya_id: 'd2' }) }, 's1', bugun).length, 1);
  assert.equal(santiyeIsleri({ ...bos, sgk_dosyalari: [acik], santiye_belgeleri: bel({ sgk_dosya_id: null }) }, 's1', bugun).length, 0);
  assert.equal(santiyeIsleri({ ...bos, sgk_dosyalari: [{ ...d, durum: 'iliskisiz' }] }, 's1', bugun).length, 0);
});

test('belge geçerliliği, kaydı açılmamış prim ve 018 yapılmamış veritabanı', () => {
  const v = { ...bos, sgk_dosyalari: [{ id: 'd', santiye_id: 's1', ad: 'x', durum: 'iliskisiz' }],
    santiye_belgeleri: [{ santiye_id: 's1', kategori: 'vekaletname', gecerlilik: '2026-12-10' }, { santiye_id: 's1', kategori: 'vekaletname', gecerlilik: '2026-12-30' }],
    bordro: [{ santiye_id: 's1', ay: '2026-10', ad: 'A', cari_id: null, asgari_tutar: 1, sgk_gun: 1, sgk_tutar: 1, durum: 'odendi' }] };
  assert.equal(santiyeIsleri(v, 's1', bugun).length, 3);
  assert.deepEqual(santiyeIsleri({ ...bos, v18Yok: true }, 's1', bugun), []);
});

test('sekmeler: her anahtar bir kez, cari kartı Cariler grubunda', () => {
  assert.ok(SEKME_ANAHTARLARI.has('sgk') && SEKME_ANAHTARLARI.has('cariler'));
  assert.equal(sekmeGrubu('cari')[0], 'Cariler');
  assert.equal(sekmeGrubu('bordro')[0], 'SGK dosyası');
});
