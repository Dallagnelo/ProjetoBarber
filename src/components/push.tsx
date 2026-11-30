"use client";

import { useCallback, useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/app/notificacoes/actions";
import { BellIcon, CloseIcon } from "./icons";
import { VAPID_PUBLIC_KEY } from "@/lib/push";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Estado das notificacoes neste aparelho e acoes para ligar/desligar */
export function usePush() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") return setState("denied");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // mantem o aparelho ligado a conta atual
        const json = sub.toJSON();
        await savePushSubscription({
          endpoint: sub.endpoint,
          keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
          userAgent: navigator.userAgent,
        });
        setState("on");
      } else setState("off");
    } catch {
      setState("unsupported");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consulta o navegador ao abrir
    refresh();
  }, [refresh]);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }));
      const json = sub.toJSON();
      const res = await savePushSubscription({
        endpoint: sub.endpoint,
        keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
        userAgent: navigator.userAgent,
      });
      if (!res.ok) throw new Error("save");
      setState("on");
    } catch {
      setError("Não foi possível ativar agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  return { state, busy, error, enable, disable };
}

const HINT: Partial<Record<State, string>> = {
  "ios-install":
    "No iPhone, primeiro adicione o app à tela de início: toque em Compartilhar e depois em \"Adicionar à Tela de Início\". Abra por lá e ative.",
  denied: "As notificações estão bloqueadas para este site. Libere nas configurações do navegador e volte aqui.",
  unsupported: "Este navegador não recebe notificações. Tente pelo Chrome, Edge, Firefox ou Safari atualizado.",
};

/** Cartao com o estado das notificacoes deste aparelho (perfil e caixa de avisos) */
export function PushCard() {
  const { state, busy, error, enable, disable } = usePush();
  if (state === "loading") return null;
  return (
    <section className="card flex flex-col gap-3 rounded-[20px] p-4">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            state === "on" ? "bg-brand text-ink" : "bg-line text-muted"
          }`}
        >
          <BellIcon size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[15px]">Notificações neste aparelho</b>
          <span className="text-[13px] text-muted">
            {state === "on" ? "Ativadas: lembretes do seu horário e novidades" : "Receba lembrete 1 dia e 2h antes do corte"}
          </span>
        </span>
        {state === "on" ? (
          <button type="button" onClick={disable} disabled={busy} className="btn-ghost shrink-0">
            {busy ? "..." : "Desativar"}
          </button>
        ) : state === "off" ? (
          <button type="button" onClick={enable} disabled={busy} className="btn-primary-sm shrink-0">
            {busy ? "Ativando..." : "Ativar"}
          </button>
        ) : null}
      </div>
      {HINT[state] && <p className="text-[13px] text-muted">{HINT[state]}</p>}
      {error && <p className="text-[13px] text-bad">{error}</p>}
    </section>
  );
}

/** Convite discreto na pagina inicial; some quando ativado ou dispensado */
export function PushBanner() {
  const { state, busy, enable } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem("push-banner-dismissed") === "1";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia salva no aparelho
    setHidden(dismissed);
  }, []);
  if (hidden || (state !== "off" && state !== "ios-install")) return null;
  const dismiss = () => {
    try {
      localStorage.setItem("push-banner-dismissed", "1");
    } catch {}
    setHidden(true);
  };
  return (
    <section className="flex items-center gap-3 rounded-[20px] border border-brand/40 bg-brand-tint p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-ink">
        <BellIcon size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-[15px]">Não perca seu horário</b>
        <span className="text-[13px] text-[#CFC7B8]">
          {state === "ios-install"
            ? "Adicione o app à tela de início para receber lembretes."
            : "Ative os lembretes de 1 dia e 2h antes do corte."}
        </span>
      </span>
      {state === "off" && (
        <button type="button" onClick={enable} disabled={busy} className="btn-primary-sm shrink-0">
          {busy ? "..." : "Ativar"}
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Dispensar" className="shrink-0 text-muted hover:text-bone">
        <CloseIcon size={18} />
      </button>
    </section>
  );
}
