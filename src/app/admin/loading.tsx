import { PageSkeleton } from "@/components/skeleton";

// Mostra o esqueleto na hora ao trocar de tela no painel (o menu lateral fica parado)
export default function AdminLoading() {
  return <PageSkeleton variant="admin" />;
}
