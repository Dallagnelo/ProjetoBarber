/** Com esta quantidade ou menos, o produto aparece como "estoque baixo" */
export const LOW_STOCK = 2;
/** Na vitrine, mostra "Últimas unidades" com esta quantidade ou menos */
export const FEW_LEFT = 3;

/** Data e hora curtas (30/11 14:05) no fuso da barbearia */
export function shortDateTime(iso: string, tz: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
