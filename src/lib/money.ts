export const toCents = (value: number) => Math.round(value);

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format((cents || 0) / 100);
}

/**
 * Lê um número digitado aceitando ponto OU vírgula como separador decimal.
 *
 * - "0,270" e "0.270"  → 0.27   (o caso da quantidade de gás)
 * - "1.234,56"         → 1234.56 (vírgula decimal, ponto de milhar)
 * - "1,234.56"         → 1234.56 (ponto decimal, vírgula de milhar)
 * - "1.234.567"        → 1234567 (só pontos de milhar)
 *
 * `dotAsGrouping` (usado em dinheiro) mantém "1.234" como 1234; em
 * quantidade o ponto é sempre decimal, porque é assim que o valor volta
 * do banco (numeric) e é o que o usuário digita em "0.270".
 */
function normalizeNumber(input: string | number | null | undefined, dotAsGrouping: boolean): number {
  if (input === null || input === undefined || input === "") return 0;
  if (typeof input === "number") return Number.isFinite(input) ? input : 0;

  let text = String(input)
    .trim()
    .replace(/[\s\u00a0]/g, "")
    .replace(/[^\d,.\-]/g, "");
  if (!text) return 0;

  const negative = text.startsWith("-");
  text = text.replace(/-/g, "").replace(/[.,]$/, "");
  if (!text) return 0;

  const hasComma = text.includes(",");
  const dots = text.split(".").length - 1;

  if (hasComma) {
    // vírgula manda: é o decimal, ponto vira milhar
    const parts = text.split(",");
    const decimals = parts.pop() ?? "";
    text = `${parts.join("").replace(/\./g, "")}.${decimals}`;
  } else if (dots > 1) {
    // vários pontos, sem vírgula: todos são milhar
    text = text.replace(/\./g, "");
  } else if (dots === 1) {
    const [int, dec] = text.split(".");
    const looksLikeThousands =
      dotAsGrouping && dec.length === 3 && int.length >= 1 && int.length <= 3 && int !== "0";
    text = looksLikeThousands ? `${int}${dec}` : `${int || "0"}.${dec}`;
  }

  const value = Number.parseFloat(text);
  if (!Number.isFinite(value)) return 0;
  return negative ? -value : value;
}

/** Converte dinheiro digitado ("1.234,56", "1234.56", "0.50") em centavos. */
export function parseMoneyToCents(input: string | number | null | undefined): number {
  return Math.round(normalizeNumber(input, true) * 100);
}

/** Converte centavos em string editável com vírgula decimal. */
export function centsToInput(cents: number): string {
  return ((cents || 0) / 100).toFixed(2).replace(".", ",");
}

/** Quantidade digitada, com ponto ou vírgula ("0.270", "0,270" e "270" são válidos). */
export function parseQuantity(input: string | number | null | undefined): number {
  return normalizeNumber(input, false);
}

/** Quantidade exibida em campo de texto: vírgula decimal e sem separador de milhar. */
export function formatQuantity(qty: number): string {
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 3,
    useGrouping: false,
  }).format(qty || 0);
}

/**
 * Quantidade pronta para editar (ida e volta estável):
 * 0.27 → "0,27", 1.234 → "1,234", 1500 → "1500".
 */
export function quantityToInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "number" ? value : parseQuantity(value);
  if (!Number.isFinite(n)) return "";
  return String(n).replace(".", ",");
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
