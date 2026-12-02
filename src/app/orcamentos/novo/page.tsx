import { loadTemplates, loadProducts, loadServices, loadKits, loadOrganization, loadPaymentMethods } from "@/lib/catalog";
import { query } from "@/lib/db";
import { getOrganizationId } from "@/lib/db";
import { QuoteWizard } from "@/components/quote-wizard/quote-wizard";
import type { CustomerOption } from "@/components/quote-wizard/types";

export const dynamic = "force-dynamic";

export default async function NovoOrcamentoPage() {
  const orgId = await getOrganizationId();
  const [templates, products, services, kits, org, payments, customerRows] = await Promise.all([
    loadTemplates(),
    loadProducts(),
    loadServices(),
    loadKits(),
    loadOrganization(),
    loadPaymentMethods(),
    query<CustomerOption>(
      "SELECT id, name, phone, whatsapp, email, document, address FROM customers WHERE org_id = $1 ORDER BY name LIMIT 200",
      [orgId],
    ),
  ]);

  const missingPrices =
    products.filter((product) => product.priceCents === 0).length +
    services.filter((service) => service.priceCents === 0).length;

  return (
    <QuoteWizard
      catalog={{ templates, products, services, kits, org, payments, missingPrices }}
      customers={customerRows}
    />
  );
}
