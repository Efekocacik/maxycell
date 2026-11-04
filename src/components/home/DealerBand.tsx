import Link from "next/link";
import { ArrowRight, Boxes } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { DISPATCH_SHORT } from "@/lib/shipping";

/** A slim call-out for shop owners, between the shop hand-off and the membership form. */
export function DealerBand() {
  return (
    <section className="py-10 sm:py-14" aria-labelledby="bayilik-baslik">
      <div className="container-x">
        <Reveal className="flex flex-col items-start justify-between gap-6 rounded-[2rem] border border-line bg-surface px-6 py-8 sm:flex-row sm:items-center sm:px-10 sm:py-10">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue text-white"><Boxes size={22} aria-hidden="true" /></span>
            <div>
              <p className="label-mono">Bayilik ve toptan</p>
              <h2 id="bayilik-baslik" className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Dükkânınız için toptan fiyat teklifi alın.</h2>
              <p className="mt-2 max-w-xl text-ink-2">Saatçi, anahtarcı, elektronik ve market işletmeleri için koli bazlı sipariş. {DISPATCH_SHORT}.</p>
            </div>
          </div>
          <Link href="/bayilik" className="btn btn-night shrink-0 !px-7">Bayilik başvurusu <ArrowRight size={18} /></Link>
        </Reveal>
      </div>
    </section>
  );
}
