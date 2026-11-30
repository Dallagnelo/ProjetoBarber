/**
 * Esqueleto mostrado enquanto os dados da tela chegam.
 * Ocupa o mesmo espaco do conteudo real, entao a tela nao "pula".
 */
function Bar({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-card ${className}`} />;
}

export function PageSkeleton({ variant = "client" }: { variant?: "client" | "admin" }) {
  const pad = variant === "admin" ? "px-4 py-6 lg:px-8" : "px-5 pb-6 pt-7 lg:pt-4";
  return (
    <main className={`flex flex-1 flex-col gap-4 ${pad}`} aria-busy="true" aria-label="Carregando">
      <Bar className="h-8 w-44" />
      <Bar className="h-4 w-64 max-w-full" />
      <div className="mt-2 flex flex-col gap-3">
        <Bar className="h-24" />
        <Bar className="h-24" />
        <Bar className="h-24" />
      </div>
    </main>
  );
}
