/**
 * Wording and versions shared by the legal pages, the checkout and the consent records.
 * Pure TypeScript with no environment access, so server and client components can both import it.
 * Company facts (unvan, adres, VKN, e-posta …) never live here: they come only from src/data/company.ts.
 */

/**
 * Version of the contract / KVKK texts. Bump it TOGETHER with LEGAL_LAST_UPDATED whenever the wording of
 * /mesafeli-satis-sozlesmesi, /gizlilik-ve-kvkk, /iade-ve-iptal or /teslimat changes: it is stored with each
 * consent, so an old order can be matched to the text the customer actually accepted.
 */
export const CONSENT_VERSION = "2026-12-01";
/** The same date, as printed under the title of every legal page. */
export const LEGAL_LAST_UPDATED = "1 Aralık 2026";

export const CONTRACT_TITLE = "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi";
export const CONTRACT_PATH = "/mesafeli-satis-sozlesmesi";
export const PRIVACY_TITLE = "Gizlilik ve KVKK Aydınlatma Metni";
export const PRIVACY_PATH = "/gizlilik-ve-kvkk";
export const RETURNS_PATH = "/iade-ve-iptal";
/** Anchor of the standard withdrawal form (Cayma Formu) on the returns page. */
export const WITHDRAWAL_FORM_PATH = `${RETURNS_PATH}#cayma-formu`;

/** One rule for opened packs, repeated word for word on the contract, the returns page and the FAQ. */
export const OPENED_PACK_RULE =
  "Teslimden sonra ambalajı (çocuk güvenlikli blister dahil) açılmış veya blisteri kesilmiş ürünlerden, iadesi sağlık ve hijyen açısından uygun olmayanlar Mesafeli Sözleşmeler Yönetmeliği uyarınca cayma hakkı kapsamı dışında kalabilir. Diğer durumlarda, cayma süresi içinde ürünün kullanımından doğan değer kaybından alıcı sorumludur. Ayıplı ürünlerde yasal seçimlik haklarınız saklıdır.";

/** When the money comes back after a withdrawal: one sentence for the contract and the returns page. */
export const REFUND_RULE =
  "Bedel, cayma bildiriminin tarafımıza ulaşmasından itibaren 14 gün içinde ödeme yönteminize iade edilir; ürün elimize ulaşana veya gönderildiği kanıtlanana kadar iade bekletilebilir.";

/** How a returned parcel travels. Who pays for it is an owner decision and is deliberately not stated (see the report). */
export const RETURN_SHIPPING_NOTE =
  "İade, anlaşmalı kargo firmasıyla gönderilir; iade kargo kodu cayma bildiriminizden sonra e-posta ile iletilir.";

/** Complaint route without any monetary threshold: the Ministry changes those every year. */
export const COMPLAINT_ROUTE =
  "Uyuşmazlıklarda, Ticaret Bakanlığı'nca her yıl ilan edilen parasal sınırlar dahilinde alıcının yerleşim yerindeki veya işlemin yapıldığı yerdeki İl/İlçe Tüketici Hakem Heyeti'ne (başvuru e-Devlet üzerinden veya heyet başkanlığına yapılabilir), sınırı aşan uyuşmazlıklarda Tüketici Mahkemelerine başvurulabilir.";
