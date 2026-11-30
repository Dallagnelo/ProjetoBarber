import { revalidatePath } from "next/cache";

/**
 * Depois de qualquer alteracao (agendar, cancelar, salvar no painel...),
 * apaga as telas guardadas no aparelho para nada antigo aparecer.
 * Use dentro de server actions, antes do redirect.
 */
export function clearSavedScreens() {
  revalidatePath("/", "layout");
}
