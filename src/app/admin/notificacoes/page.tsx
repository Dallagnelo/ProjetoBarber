import Link from "next/link";
import { SectionTabs } from "../section-tabs";
import { Suspense } from "react";
import { Modal } from "@/components/modal";
import { BagIcon, BellIcon, CalendarIcon, SendIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatTime, shortDate, ymdInTz } from "@/lib/time";
import { saveNotificationSettings, sendAnnouncement } from "../actions";
import { PageSkeleton } from "@/components/skeleton";

export default function NotificacoesAdminPage({ searchParams }: PageProps<"/admin/notificacoes">) {
  return (
    <Suspense fallback={<PageSkeleton variant="admin" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  sent: { label: "Entregue", cls: "bg-ok-tint text-ok" },
  no_device: { label: "Só no app", cls: "bg-line text-muted" },
  failed: { label: "Falhou", cls: "bg-bad-tint text-bad" },
  skipped: { label: "Cancelado", cls: "bg-line text-muted" },
  sending: { label: "Enviando", cls: "bg-brand-tint text-brand" },
  pending: { label: "Na fila", cls: "bg-brand-tint text-brand" },
};
const statusOf = (s: string | null) => STATUS[s?.startsWith("sent") ? "sent" : (s ?? "pending")] ?? STATUS.pending;

async function Content({ searchParams }: Pick<PageProps<"/admin/notificacoes">, "searchParams">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tz = shop.timezone;
  const weekAgo = new Date(Date.parse(new Date().toISOString()) - 7 * 86400000).toISOString();

  const [devices, people, reminders7, { data: announcements }, { data: reminders }] = await Promise.all([
    supabase.from("push_subscriptions").select("user_id"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .in("kind", ["reminder_day", "reminder_2h"])
      .gte("created_at", weekAgo),
    supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(30),
    supabase
      .from("notifications")
      .select("id, kind, body, created_at, push_status, profiles(full_name)")
      .in("kind", ["reminder_day", "reminder_2h"])
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  // leituras por aviso
  const ids = (announcements ?? []).map((a) => a.id);
  const { data: readRows } = ids.length
    ? await supabase.from("notifications").select("announcement_id").in("announcement_id", ids).not("read_at", "is", null)
    : { data: [] as { announcement_id: string | null }[] };
  const reads = new Map<string, number>();
  for (const r of readRows ?? []) if (r.announcement_id) reads.set(r.announcement_id, (reads.get(r.announcement_id) ?? 0) + 1);

  const withPush = new Set((devices.data ?? []).map((d) => d.user_id)).size;
  const err = one("erro");
  const ok = one("ok");
  const isNew = one("novo") === "1";
  const when = (iso: string) => `${shortDate(ymdInTz(new Date(iso), tz))} · ${formatTime(new Date(iso), tz)}`;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <SectionTabs group="divulgar" current="/admin/notificacoes" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display m-0 text-5xl leading-none">NOTIFICAÇÕES</h1>
        </div>
        <Link href="/admin/notificacoes?novo=1" scroll={false} className="btn-primary-sm">
          <SendIcon size={18} />
          Enviar aviso
        </Link>
      </header>

      {err && !isNew && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Kpi label="COM NOTIFICAÇÃO ATIVA" value={String(withPush)} hot />
        <Kpi label="Pessoas no app" value={String(people.count ?? 0)} />
        <Kpi label="Lembretes (7 dias)" value={String(reminders7.count ?? 0)} />
        <Kpi label="Avisos enviados" value={String(announcements?.length ?? 0)} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="card flex min-w-0 flex-col rounded-[20px]">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <b className="text-[15px]">Avisos enviados</b>
          </div>
          {!announcements?.length ? (
            <div className="flex flex-col items-start gap-3 p-5">
              <p className="text-sm text-muted">
                Nenhum aviso ainda. Use para promoções, horário especial de feriado, produto novo e o que mais quiser
                contar aos clientes.
              </p>
              <Link href="/admin/notificacoes?novo=1" scroll={false} className="btn-primary-sm">
                <SendIcon size={16} />
                Enviar primeiro aviso
              </Link>
            </div>
          ) : (
            <ul className="m-0 list-none p-0">
              {announcements.map((a) => (
                <li key={a.id} className="flex items-start gap-3 border-b border-line px-5 py-4 last:border-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-line text-brand">
                    {a.kind === "product" ? <BagIcon size={20} /> : <BellIcon size={20} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <b className="text-[15px]">{a.title}</b>
                      <span className="text-xs text-muted">{when(a.created_at)}</span>
                    </span>
                    <span className="text-[13px] text-muted">{a.body}</span>
                    <span className="mt-1 text-xs text-faint">
                      {a.kind === "product" ? "Produto novo · " : ""}
                      {a.recipients} {a.recipients === 1 ? "pessoa" : "pessoas"} · {reads.get(a.id) ?? 0} leram
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="card flex flex-col gap-3 rounded-[20px] p-5">
            <b className="text-[15px]">Envios automáticos</b>
            <form action={saveNotificationSettings} className="flex flex-col gap-3">
              <Toggle name="remind_day_before" on={shop.remind_day_before} title="Lembrete 1 dia antes">
                Para quem marcou com mais de um dia de antecedência.
              </Toggle>
              <Toggle name="remind_2h" on={shop.remind_2h} title="Lembrete 2 horas antes">
                Avisa no dia, pouco antes do horário.
              </Toggle>
              <Toggle name="whatsapp_reminders" on={shop.whatsapp_reminders} title="Lembretes também pelo WhatsApp">
                Manda os lembretes acima no WhatsApp de quem aceitou receber no perfil.
              </Toggle>
              <Toggle name="notify_new_products" on={shop.notify_new_products} title="Avisar produto novo">
                Já vem marcado ao cadastrar um produto na vitrine.
              </Toggle>
              <SubmitButton className="btn-primary-sm self-start" pendingText="Salvando...">
                Salvar regras
              </SubmitButton>
            </form>
          </section>

          <section className="card flex flex-col gap-3 rounded-[20px] p-5">
            <b className="text-[15px]">Últimos lembretes</b>
            {!reminders?.length && <p className="text-sm text-muted">Nenhum lembrete enviado ainda.</p>}
            {reminders?.map((r) => {
              const st = statusOf(r.push_status);
              return (
                <div key={r.id} className="flex items-start gap-3 border-t border-line pt-3 first:border-0 first:pt-0">
                  <span className="mt-0.5 text-muted">
                    <CalendarIcon size={18} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-sm">
                      {r.profiles?.full_name || "Cliente"} · {r.kind === "reminder_day" ? "1 dia antes" : "2h antes"}
                    </b>
                    <span className="truncate text-xs text-muted">{when(r.created_at)}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                </div>
              );
            })}
            <p className="text-xs text-faint">
              &quot;Só no app&quot;: a pessoa não ativou as notificações no aparelho, mas vê o aviso no sininho do app.
            </p>
          </section>
        </div>
      </div>

      {isNew && (
        <Modal title="ENVIAR AVISO" eyebrow="PARA TODOS OS CLIENTES" closeHref="/admin/notificacoes" error={err}>
          <form action={sendAnnouncement} className="flex flex-col gap-3">
            <Field label="Título">
              <input name="title" required maxLength={80} placeholder="Horário especial de feriado" className="field" />
            </Field>
            <Field label="Mensagem">
              <textarea
                name="body"
                required
                maxLength={300}
                rows={3}
                placeholder="Na segunda (feriado) abrimos das 9h às 14h. Garanta seu horário!"
                className="field resize-none"
              />
            </Field>
            <Field label="Ao tocar, abrir">
              <select name="url" defaultValue="/agendar" className="field">
                <option value="/agendar">Agendar horário</option>
                <option value="/produtos">Vitrine de produtos</option>
                <option value="/">Página inicial</option>
                <option value="/meus-agendamentos">Meus agendamentos</option>
                <option value="/notificacoes">Lista de notificações</option>
              </select>
            </Field>
            <p className="text-xs text-muted">
              Chega como notificação para quem ativou no aparelho ({withPush}{" "}
              {withPush === 1 ? "pessoa" : "pessoas"}) e aparece no sininho do app para todos.
            </p>
            <SubmitButton
              className="btn-primary-sm mt-1"
              pendingText="Enviando..."
              confirm="Enviar este aviso para todos os clientes agora?"
            >
              <SendIcon size={16} />
              Enviar agora
            </SubmitButton>
          </form>
        </Modal>
      )}
    </main>
  );
}

function Kpi({ label, value, hot = false }: { label: string; value: string; hot?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 rounded-[18px] px-5 py-[18px] ${hot ? "bg-brand text-ink" : "border border-line bg-card"}`}>
      <span className={hot ? "eyebrow" : "text-[13px] text-muted"}>{label}</span>
      <span className="font-display text-[40px] leading-none">{value}</span>
    </div>
  );
}

function Toggle({ name, on, title, children }: { name: string; on: boolean; title: string; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:border-line-2">
      <input type="checkbox" name={name} defaultChecked={on} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-bone after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4 peer-checked:after:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand"
      />
      <span className="flex flex-col gap-0.5">
        <b className="text-sm">{title}</b>
        <span className="text-xs text-muted">{children}</span>
      </span>
    </label>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}
