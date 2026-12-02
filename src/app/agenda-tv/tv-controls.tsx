"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const hhmm = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(d);

/** Relógio grande do topo, anda sozinho. */
export function TvClock({ tz }: { tz: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const [h, m] = now ? hhmm(now, tz).split(":") : ["--", "--"];
  return (
    <span className="font-display leading-[0.8] tabular-nums" style={{ fontSize: "14vh" }} aria-label="Hora atual">
      {h}
      <span className="text-brand" style={{ animation: "tv-blink 2s steps(1) infinite" }}>
        :
      </span>
      {m}
    </span>
  );
}

/**
 * Faz a tela se cuidar sozinha: busca a agenda de novo a cada X segundos,
 * mantém o monitor acordado, esconde o mouse parado e oferece o botão de tela cheia.
 */
export function TvControls({ refreshSeconds, updatedAt, tz }: { refreshSeconds: number; updatedAt: string; tz: string }) {
  const router = useRouter();
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  const [online, setOnline] = useState(true);

  // atualiza sozinho (e na hora em que a aba volta a ficar visível ou a internet volta)
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const t = setInterval(refresh, refreshSeconds * 1000);
    // recarrega a página inteira de madrugada, para nunca ficar presa num dia antigo
    const reload = setInterval(() => {
      if (new Date().getHours() === 4) location.reload();
    }, 60 * 60 * 1000);
    const goOnline = () => {
      setOnline(true);
      refresh();
    };
    const goOffline = () => setOnline(false);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      clearInterval(t);
      clearInterval(reload);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [router, refreshSeconds]);

  // mantém a tela acesa (quando o navegador permite)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const ask = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        /* sem permissão: segue normal */
      }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, []);

  // tela cheia + esconder o mouse parado
  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3000);
    };
    wake();
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      clearTimeout(t);
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.cursor = idle ? "none" : "";
    return () => {
      document.documentElement.style.cursor = "";
    };
  }, [idle]);

  const toggle = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <>
      <footer className="flex items-center justify-between gap-4 pt-[1.6vh] text-faint" style={{ fontSize: "1.7vh" }}>
        <span className="flex items-center gap-2">
          <span className={`inline-block h-[1vh] w-[1vh] rounded-full ${online ? "bg-ok" : "bg-bad"}`} />
          {online
            ? `Atualizada às ${hhmm(new Date(updatedAt), tz)}. Novos horários aparecem sozinhos.`
            : "Sem internet. A agenda volta a atualizar quando a conexão voltar."}
        </span>
      </footer>

      {/* botões só aparecem quando alguém mexe no mouse ou toca na tela */}
      <div
        className={`fixed right-[2vw] top-[2vh] flex gap-2 transition-opacity duration-300 ${
          idle ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <Link href="/admin" className="btn-ghost bg-ink/80 backdrop-blur">
          Voltar ao painel
        </Link>
        <button type="button" onClick={toggle} className="btn-primary-sm">
          {full ? "Sair da tela cheia" : "Tela cheia"}
        </button>
      </div>
    </>
  );
}
