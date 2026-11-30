"use client";

import { useState } from "react";
import { formatPhone } from "@/lib/format";

/** Campo de WhatsApp que formata enquanto a pessoa digita: (47) 99999-0000 */
export function PhoneInput({
  name,
  defaultValue,
  className = "field",
  autoComplete = "tel",
}: {
  name: string;
  defaultValue?: string | null;
  className?: string;
  autoComplete?: string;
}) {
  const [value, setValue] = useState(() => formatPhone(defaultValue));
  return (
    <input
      name={name}
      type="tel"
      inputMode="tel"
      autoComplete={autoComplete}
      placeholder="(47) 99999-0000"
      value={value}
      onChange={(e) => setValue(maskPhone(e.target.value))}
      className={className}
    />
  );
}

/** Mascara parcial, aplicada a cada tecla */
export function maskPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  // celular (9 digitos) separa 5+4; fixo (8 digitos) separa 4+4
  const head = rest.length > 8 ? 5 : 4;
  if (rest.length <= head) return `(${ddd}) ${rest}`;
  return `(${ddd}) ${rest.slice(0, head)}-${rest.slice(head)}`;
}
