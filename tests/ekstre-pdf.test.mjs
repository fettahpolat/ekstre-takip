import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ekstreBelgesi, driveOnizleme } from '../js/ekstre-pdf.js';

const sahteDrive = b => (
  b?.drive_kimlik ? `https://drive.google.com/file/d/${b.drive_kimlik}/view` : null
);

describe('driveOnizleme', () => {
  it('sonundaki /view parçasını /preview yapar', () => {
    const b = { id: 'b-1', drive_kimlik: 'ORNEK_KIMLIK_1' };
    assert.equal(
      driveOnizleme(b, sahteDrive),
      'https://drive.google.com/file/d/ORNEK_KIMLIK_1/preview'
    );
  });

  it('yalnızca sondaki /view parçasını değiştirir', () => {
    const b = { id: 'b-2', drive_kimlik: 'view-ornek' };
    assert.equal(
      driveOnizleme(b, sahteDrive),
      'https://drive.google.com/file/d/view-ornek/preview'
    );
  });

  it("Drive'da değilse veya belge boşsa null döner", () => {
    assert.equal(driveOnizleme({ id: 'b-3' }, sahteDrive), null);
    assert.equal(driveOnizleme(null, sahteDrive), null);
    assert.equal(driveOnizleme(undefined, sahteDrive), null);
  });
});

describe('ekstreBelgesi', () => {
  it('yalnızca belge_turu ekstre, hesap_id ve donem uyan belgeyi seçer', () => {
    const belgeler = [
      { id: 'b-1', belge_turu: 'fatura', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-05' },
      { id: 'b-2', belge_turu: 'ekstre', hesap_id: 'kart-2', donem: '2026-03', olusturma: '2026-04-05' },
      { id: 'b-3', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-02', olusturma: '2026-04-05' },
      { id: 'b-4', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-01' },
    ];
    assert.equal(ekstreBelgesi(belgeler, 'kart-1', '2026-03', sahteDrive)?.id, 'b-4');
  });

  it('eşleşen belge yoksa veya liste boşsa null döner', () => {
    assert.equal(ekstreBelgesi([], 'kart-1', '2026-03', sahteDrive), null);
    assert.equal(ekstreBelgesi(null, 'kart-1', '2026-03', sahteDrive), null);
    const belgeler = [
      { id: 'b-1', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-02', olusturma: '2026-03-01' },
    ];
    assert.equal(ekstreBelgesi(belgeler, 'kart-1', '2026-03', sahteDrive), null);
  });

  it("sitede duranı daha yeni olsa bile Drive'dakine tercih eder", () => {
    const belgeler = [
      { id: 'b-drive', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-10', drive_kimlik: 'ORNEK_2' },
      { id: 'b-site', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-01' },
    ];
    assert.equal(ekstreBelgesi(belgeler, 'kart-1', '2026-03', sahteDrive)?.id, 'b-site');
  });

  it('ikisi de sitedeyse daha yeni olusturma tarihini seçer ve girdiyi değiştirmez', () => {
    const belgeler = [
      { id: 'b-eski', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-01T08:00:00Z' },
      { id: 'b-yeni', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-02T09:30:00Z' },
    ];
    const kopya = [...belgeler];
    assert.equal(ekstreBelgesi(belgeler, 'kart-1', '2026-03', sahteDrive)?.id, 'b-yeni');
    assert.deepEqual(belgeler, kopya);
  });

  it("ikisi de Drive'daysa daha yeni olusturma tarihini seçer", () => {
    const belgeler = [
      { id: 'b-d1', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-01', drive_kimlik: 'ORNEK_3' },
      { id: 'b-d2', belge_turu: 'ekstre', hesap_id: 'kart-1', donem: '2026-03', olusturma: '2026-04-04', drive_kimlik: 'ORNEK_4' },
    ];
    assert.equal(ekstreBelgesi(belgeler, 'kart-1', '2026-03', sahteDrive)?.id, 'b-d2');
  });
});
