import type { CatalogKit, CatalogProduct, CatalogService, DraftItem, Template } from "@/lib/types";
import type { Organization } from "@/lib/catalog";

export interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
}

export interface PaymentOption {
  id: string;
  name: string;
  note: string | null;
  maxInstallments: number | null;
}

export interface WizardCatalog {
  templates: Template[];
  products: CatalogProduct[];
  services: CatalogService[];
  kits: CatalogKit[];
  payments: PaymentOption[];
  org: Organization;
  missingPrices: number;
}

export type ItemOverride = {
  quantity?: number;
  unitPriceCents?: number;
  description?: string;
  removed?: boolean;
};

export function applyOverrides(items: DraftItem[], overrides: Record<string, ItemOverride>): DraftItem[] {
  return items
    .filter((item) => !overrides[item.key]?.removed)
    .map((item) => {
      const override = overrides[item.key];
      if (!override) return item;
      const unitPriceCents = override.unitPriceCents ?? item.unitPriceCents;
      return {
        ...item,
        quantity: override.quantity ?? item.quantity,
        unitPriceCents,
        description: override.description ?? item.description,
        manualPrice: unitPriceCents !== item.unitPriceCents || item.manualPrice,
      };
    });
}

export const STEP_LABELS = ["Serviço", "Equipamento", "Adicionais", "Resumo", "Cliente", "Finalizar"] as const;
