import Link from "next/link";
import { Suspense } from "react";
import { BottomNav, MobileShell, PageHeader } from "@/components/shell";
import { BellIcon, CalendarIcon, BagIcon } from "@/components/icons";
import { PushCard } from "@/components/push";
import { getShop, requireUser } from "@/lib/auth";
import { addDays, nowMs, ymdInTz } from "@/lib/time";
import { MarkRead } from "./mark-read";
import { PageSkeleton } from "@/components/skeleton";

export default function NotificacoesPage() {
  return (
    <MobileShell size="medium">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
      <BottomNav />
    </MobileShell>
  );
}

// Data curta para caber ao lado do titulo: "agora", "há 5 min", "há 3 h", "ontem", "24/11"
function when(iso: string, tz: string) {
  const d = new Date(iso);
  const diff = nowMs() - d.getTime();
  if (diff < 60_000) return "agora";
  if (diff < 3_600_000) return `há ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `há ${Math.floor(diff / 3_600_000)} h`;
  const ymd = ymdInTz(d, tz);
  if (ymd === addDays(ymdInTz(new Date(nowMs()), tz), -1)) return "ontem";
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}

async function Content() {
  const [{ supabase, userId }, shop] = await Promise.all([requireUser("/notificacoes"), getShop()]);
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, title, body, url, created_at, read_at")
    .eq("user_id", userId)
    .neq("kind", "review") // avaliacoes foram removidas do app
    .order("created_at", { ascending: false })
    .limit(50);
  const list = data ?? [];
  const unread = list.filter((n) => !n.read_at).length;

  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-4 pt-7 lg:pt-4">
      <MarkRead unread={unread} />
      <PageHeader title="Notificações" backHref="/" bell={false} />
      <PushCard />
      {!list.length ? (
        <div className="card flex flex-col items-center gap-2 rounded-[20px] p-8 text-center">
          <span className="text-line-2">
            <BellIcon size={36} />
          </span>
          <b>Nenhuma notificação ainda</b>
          <p className="text-sm text-muted">Os lembretes dos seus horários e as novidades da barbearia aparecem aqui.</p>
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {list.map((n) => {
            const Icon =
              n.kind === "announcement" ? (n.url === "/produtos" ? BagIcon : BellIcon) : CalendarIcon;
            const inner = (
              <>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    n.read_at ? "bg-line text-muted" : "bg-brand text-ink"
                  }`}
                >
                  <Icon size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <b className="text-[15px]">{n.title}</b>
                    <span className="shrink-0 text-xs text-muted">{when(n.created_at, shop.timezone)}</span>
                  </span>
                  <span className="text-[13px] text-muted">{n.body}</span>
                </span>
              </>
            );
            const cls = `flex items-start gap-3 rounded-2xl border p-3.5 ${
              n.read_at ? "border-line bg-card" : "border-brand/40 bg-brand-tint"
            }`;
            return (
              <li key={n.id}>
                {n.url ? (
                  <Link href={n.url} className={`${cls} hover:border-line-2`}>
                    {inner}
                  </Link>
                ) : (
                  <div className={cls}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
