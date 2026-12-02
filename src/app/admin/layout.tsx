import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/ui";
import { AdminNav } from "./nav";
import { AdminNavForRole, AdminUser } from "./user";
import { PageSkeleton } from "@/components/skeleton";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="print:hidden flex shrink-0 flex-col gap-4 border-b border-line bg-ink-2 px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:self-start lg:w-60 lg:gap-7 lg:border-b-0 lg:border-r lg:px-5 lg:py-7">
        <div className="flex items-center justify-between gap-2.5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-[28px] tracking-[1px]">BALTAZAR</span>
          </Link>
          <Link href="/" className="text-[13px] font-semibold text-brand lg:hidden">
            Ver app
          </Link>
        </div>
        <Suspense fallback={<AdminNav admin />}>
          <AdminNavForRole />
        </Suspense>
        <div className="mt-auto hidden flex-col gap-3 lg:flex">
          <Link href="/" className="text-[13px] font-semibold text-brand">
            Ver app do cliente
          </Link>
          <Suspense>
            <AdminUser />
          </Suspense>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <Suspense fallback={<PageSkeleton variant="admin" />}>
          {children}
        </Suspense>
      </div>
    </div>
  );
}
