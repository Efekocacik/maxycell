import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-x py-24 text-center">
      <p className="label-mono">404</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Sayfa bulunamadı</h1>
      <p className="mt-3 text-muted">Aradığınız pil kodu değişmiş olabilir.</p>
      <Link href="/urunler" className="btn btn-primary mt-8">Ürünlere dön</Link>
    </div>
  );
}
