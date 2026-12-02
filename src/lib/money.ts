export const toCents = (value: number) => Math.round(value);

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format((cents || 0) / 100);
}

/** Converte texto digitado ("1.234,56" ou "1234.56") em centavos. */
export function parseMoneyToCents(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === "") return 0;
  if (typeof input === "number") return Math.round(input * 100);
  const clean = input
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}\b)/g, "")
    .replace(",", ".");
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Converte centavos em string editável com vírgula decimal. */
export function centsToInput(cents: number): string {
  return ((cents || 0) / 100).toFixed(2).replace(".", ",");
}

export function parseQuantity(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === "") return 0;
  if (typeof input === "number") return input;
  const clean = input.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? n : 0;
}

export function formatQuantity(qty: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(qty || 0);
}

/** Total de um item: quantidade × preço unitário, sempre em centavos inteiros. */
export function itemTotalCents(quantity: number, unitPriceCents: number): number {
  return Math.round((Number(quantity) || 0) * (Number(unitPriceCents) || 0));
}

export function discountCentsFor(
  subtotalCents: number,
  mode: "VALUE" | "PERCENT",
  value: number,
): number {
  if (!value || value <= 0) return 0;
  if (mode === "PERCENT") {
    const pct = Math.min(100, Math.max(0, value));
    return Math.round((subtotalCents * pct) / 100);
  }
  return Math.min(Math.round(value * 100), Math.max(subtotalCents, 0));
}

export function formatDateBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(d);
}

export function formatDateTimeBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(d);
}

export function formatBtu(btu: number | null | undefined): string {
  if (!btu) return "";
  return new Intl.NumberFormat("pt-BR").format(btu) + " BTU";
}

export function quoteNumberLabel(n: number): string {
  return "#" + String(n).padStart(6, "0");
}
