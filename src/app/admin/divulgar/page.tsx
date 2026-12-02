import { headers } from "next/headers";
import { SectionTabs } from "../section-tabs";
import QRCode from "qrcode";
import { Suspense } from "react";
import { getShop, requireAdmin } from "@/lib/auth";
import { CopyButton, PrintButton } from "./buttons";
import { PageSkeleton } from "@/components/skeleton";

export default function DivulgarPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="admin" />}>
      <Content />
    </Suspense>
  );
}

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function qr(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0d0d0d", light: "#ffffff" } });
}

async function Content() {
  const [{ supabase }, shop, origin] = await Promise.all([requireAdmin(), getShop(), siteOrigin()]);
  const { data: barbers } = await supabase.from("barbers").select("id, name").eq("active", true).order("name");
  const main = `${origin}/agendar`;
  const mainQr = await qr(main);
  const perBarber = await Promise.all(
    (barbers ?? []).map(async (b) => {
      const url = `${origin}/agendar?barbeiro=${b.id}`;
      return { ...b, url, svg: await qr(url) };
    }),
  );

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <SectionTabs group="divulgar" current="/admin/divulgar" />
      <header className="flex flex-col gap-0.5 print:hidden">
        <h1 className="font-display m-0 text-5xl leading-none">DIVULGAR</h1>
      </header>

      <section className="card flex flex-col gap-3 p-5 print:hidden">
        <b className="text-[15px]">Link de agendamento</b>
        <p className="m-0 text-sm text-muted">
          Coloque na bio do Instagram, no perfil do Google (campo &quot;Link para agendamento&quot;) e no status do WhatsApp.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="field flex h-11 min-w-0 flex-1 items-center overflow-x-auto whitespace-nowrap py-0">{main}</code>
          <CopyButton text={main} />
        </div>
      </section>

      {/* Cartaz para imprimir */}
      <section className="flex flex-col items-start gap-3">
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <b className="text-[15px]">Cartaz com QR code</b>
          <PrintButton />
        </div>
        <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[24px] bg-brand p-7 text-center text-ink print:max-w-none print:rounded-none">
          <span className="font-display text-[40px] leading-[0.95]">
            AGENDE
            <br />
            SEU HORÁRIO
          </span>
          <div
            className="w-full max-w-[260px] rounded-2xl bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: mainQr }}
          />
          <span className="text-sm font-semibold">Aponte a câmera do celular</span>
          <span className="font-display text-2xl tracking-[1px]">{shop.name.toUpperCase()}</span>
        </div>
      </section>

      {perBarber.length > 1 && (
        <section className="flex flex-col gap-3 print:hidden">
          <b className="text-[15px]">Link de cada barbeiro</b>
          <p className="m-0 text-sm text-muted">Já abre com o barbeiro escolhido. Bom para o Instagram de cada um.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {perBarber.map((b) => (
              <div key={b.id} className="card flex items-center gap-3.5 p-4">
                <div
                  className="w-20 shrink-0 rounded-lg bg-white p-1 [&>svg]:h-auto [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: b.svg }}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <b>{b.name}</b>
                  <CopyButton text={b.url} small />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
