import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Organization } from "@/lib/catalog";
import type { QuoteCustomerRow, QuoteItemRow, QuoteRow } from "@/lib/quotes";
import { totalsFromItems } from "@/lib/quotes";
import { formatDateBR, quoteNumberLabel } from "@/lib/money";
import { SERVICE_KIND_LABEL } from "@/lib/types";

function brl(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents || 0) / 100);
}

function qty(value: string | number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(Number(value) || 0);
}

export function QuoteDocument({
  quote,
  items,
  customer,
  org,
  paymentName,
  logoUrl = null,
  showLogo = true,
}: {
  quote: QuoteRow;
  items: QuoteItemRow[];
  customer: QuoteCustomerRow | null;
  org: Organization;
  paymentName: string | null;
  logoUrl?: string | null;
  showLogo?: boolean;
}) {
  const brandLogo = showLogo ? logoUrl : null;
  const primary = org.primaryColor || "#0e4f7f";
  const accent = org.secondaryColor || "#22b8cf";
  const totals = totalsFromItems(quote, items);
  const services = items.filter((item) => item.kind === "SERVICE");
  const products = items.filter((item) => item.kind === "PRODUCT");
  const validity = new Date(new Date(quote.created_at).getTime() + Number(quote.validity_days) * 864e5);

  const styles = StyleSheet.create({
    page: { paddingTop: 34, paddingBottom: 58, paddingHorizontal: 34, fontSize: 9, color: "#17324b", fontFamily: "Helvetica" },
    headerRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
    brand: { flexDirection: "row", alignItems: "center", gap: 8, flexGrow: 1 },
    mark: {
      width: 32, height: 32, borderRadius: 8, backgroundColor: primary, color: "#ffffff",
      alignItems: "center", justifyContent: "center", fontSize: 13, fontFamily: "Helvetica-Bold",
    },
    logo: { width: 120, height: 40, objectFit: "contain", marginRight: 2 },
    companyName: { fontSize: 12, fontFamily: "Helvetica-Bold" },
    muted: { color: "#64748b", fontSize: 8 },
    docTitle: { fontSize: 15, fontFamily: "Helvetica-Bold", textAlign: "right", color: primary },
    docNumber: { fontSize: 9, textAlign: "right", color: "#64748b" },
    rule: { height: 1.5, backgroundColor: accent, marginTop: 10, marginBottom: 12 },
    label: { fontSize: 7, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 2 },
    boxRow: { flexDirection: "row", gap: 14, marginBottom: 12 },
    box: { flexGrow: 1, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 6, padding: 8 },
    sectionTitle: {
      fontSize: 8, fontFamily: "Helvetica-Bold", color: primary,
      textTransform: "uppercase", letterSpacing: 0.8, marginTop: 10, marginBottom: 5,
    },
    description: { fontSize: 9, lineHeight: 1.45, marginBottom: 4 },
    tableHead: {
      flexDirection: "row", backgroundColor: "#f1f5f9", paddingVertical: 4,
      paddingHorizontal: 4, borderRadius: 4,
    },
    tableRow: { flexDirection: "row", paddingVertical: 4, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: "#e2e8f0" },
    colDesc: { flexGrow: 1, paddingRight: 4 },
    colQty: { width: 48, textAlign: "right" },
    colPrice: { width: 72, textAlign: "right" },
    colTotal: { width: 82, textAlign: "right", fontFamily: "Helvetica-Bold" },
    headCell: { fontSize: 7, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4 },
    itemName: { fontSize: 9, fontFamily: "Helvetica-Bold" },
    itemDetail: { fontSize: 7.5, color: "#64748b" },
    totals: { flexDirection: "row", justifyContent: "flex-end", marginTop: 10 },
    totalsBox: { width: 220 },
    totalLine: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2.5, fontSize: 9 },
    grand: {
      flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingTop: 5,
      borderTopWidth: 1, borderTopColor: primary, fontSize: 12, fontFamily: "Helvetica-Bold",
    },
    noteText: { fontSize: 8, lineHeight: 1.4, color: "#475569", marginBottom: 2 },
    footer: {
      position: "absolute", bottom: 22, left: 34, right: 34,
      borderTopWidth: 0.5, borderTopColor: "#cbd5e1", paddingTop: 6,
      flexDirection: "row", justifyContent: "space-between", color: "#94a3b8", fontSize: 7,
    },
  });

  const initials = org.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Document
      title={`Orçamento ${quoteNumberLabel(quote.number)}`}
      author={org.name}
      subject={quote.title}
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.headerRow}>
          <View style={styles.brand}>
            {brandLogo ? (
              <Image src={brandLogo} style={styles.logo} />
            ) : (
              <View style={styles.mark}>
                <Text>{initials || "CO"}</Text>
              </View>
            )}
            <View>
              <Text style={styles.companyName}>{org.name}</Text>
              {org.document ? <Text style={styles.muted}>CNPJ/CPF {org.document}</Text> : null}
              {org.phone ? <Text style={styles.muted}>{org.phone}</Text> : null}
              {org.email ? <Text style={styles.muted}>{org.email}</Text> : null}
              {org.address ? <Text style={styles.muted}>{org.address}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={styles.docTitle}>ORÇAMENTO</Text>
            <Text style={styles.docNumber}>{quoteNumberLabel(quote.number)}</Text>
            <Text style={styles.docNumber}>Emitido em {formatDateBR(quote.created_at)}</Text>
          </View>
        </View>

        <View style={styles.rule} />

        <View style={styles.boxRow}>
          <View style={styles.box}>
            <Text style={styles.label}>Cliente</Text>
            <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold" }}>
              {customer?.name ?? "—"}
            </Text>
            {customer?.phone ? <Text style={styles.muted}>{customer.phone}</Text> : null}
            {customer?.email ? <Text style={styles.muted}>{customer.email}</Text> : null}
            {customer?.address ? <Text style={styles.muted}>{customer.address}</Text> : null}
          </View>
          <View style={styles.box}>
            <Text style={styles.label}>Serviço</Text>
            <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold" }}>{quote.title}</Text>
            <Text style={styles.muted}>{SERVICE_KIND_LABEL[quote.service_kind]}</Text>
            <Text style={styles.muted}>Validade: {formatDateBR(validity)}</Text>
            {quote.execution_days ? (
              <Text style={styles.muted}>Prazo de execução: {quote.execution_days}</Text>
            ) : null}
          </View>
        </View>

        {quote.description ? (
          <View>
            <Text style={styles.sectionTitle}>Descrição</Text>
            <Text style={styles.description}>{quote.description}</Text>
          </View>
        ) : null}

        {services.length > 0 ? (
          <View>
            <Text style={styles.sectionTitle}>Serviços</Text>
            <View style={styles.tableHead}>
              <Text style={[styles.headCell, styles.colDesc]}>Descrição</Text>
              <Text style={[styles.headCell, styles.colQty]}>Qtd</Text>
              <Text style={[styles.headCell, styles.colPrice]}>Unitário</Text>
              <Text style={[styles.headCell, styles.colTotal]}>Total</Text>
            </View>
            {services.map((item) => (
              <View key={item.id} style={styles.tableRow} wrap={false}>
                <View style={styles.colDesc}>
                  <Text style={styles.itemName}>{item.description}</Text>
                  {item.detail ? <Text style={styles.itemDetail}>{item.detail}</Text> : null}
                  {item.manual_price ? <Text style={styles.itemDetail}>preço ajustado</Text> : null}
                </View>
                <Text style={styles.colQty}>{qty(item.quantity)}</Text>
                <Text style={styles.colPrice}>{brl(Number(item.unit_price_cents))}</Text>
                <Text style={styles.colTotal}>{brl(Number(item.total_cents))}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {products.length > 0 ? (
          <View>
            <Text style={styles.sectionTitle}>Materiais</Text>
            <View style={styles.tableHead}>
              <Text style={[styles.headCell, styles.colDesc]}>Descrição</Text>
              <Text style={[styles.headCell, styles.colQty]}>Qtd</Text>
              <Text style={[styles.headCell, styles.colPrice]}>Unitário</Text>
              <Text style={[styles.headCell, styles.colTotal]}>Total</Text>
            </View>
            {products.map((item) => (
              <View key={item.id} style={styles.tableRow} wrap={false}>
                <View style={styles.colDesc}>
                  <Text style={styles.itemName}>{item.description}</Text>
                  {item.detail ? <Text style={styles.itemDetail}>{item.detail}</Text> : null}
                  {item.manual_price ? <Text style={styles.itemDetail}>preço ajustado</Text> : null}
                </View>
                <Text style={styles.colQty}>{qty(item.quantity)}</Text>
                <Text style={styles.colPrice}>{brl(Number(item.unit_price_cents))}</Text>
                <Text style={styles.colTotal}>{brl(Number(item.total_cents))}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.totals}>
          <View style={styles.totalsBox}>
            <View style={styles.totalLine}>
              <Text style={{ color: "#64748b" }}>Subtotal serviços</Text>
              <Text>{brl(totals.subtotalServicesCents)}</Text>
            </View>
            <View style={styles.totalLine}>
              <Text style={{ color: "#64748b" }}>Subtotal materiais</Text>
              <Text>{brl(totals.subtotalProductsCents)}</Text>
            </View>
            {totals.discountCents > 0 ? (
              <View style={styles.totalLine}>
                <Text style={{ color: "#047857" }}>Desconto</Text>
                <Text style={{ color: "#047857" }}>- {brl(totals.discountCents)}</Text>
              </View>
            ) : null}
            {totals.surchargeCents > 0 ? (
              <View style={styles.totalLine}>
                <Text style={{ color: "#64748b" }}>Acréscimo</Text>
                <Text>{brl(totals.surchargeCents)}</Text>
              </View>
            ) : null}
            <View style={styles.grand}>
              <Text>Total</Text>
              <Text>{brl(totals.totalCents)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Condições</Text>
        {paymentName ? (
          <Text style={styles.noteText}>
            Forma de pagamento: {paymentName}
            {quote.payment_notes ? ` — ${quote.payment_notes}` : ""}
          </Text>
        ) : null}
        <Text style={styles.noteText}>Validade do orçamento: {quote.validity_days} dias.</Text>
        {quote.warranty_text ? <Text style={styles.noteText}>Garantia: {quote.warranty_text}</Text> : null}
        {quote.terms_text ? <Text style={styles.noteText}>{quote.terms_text}</Text> : null}
        {quote.notes ? <Text style={styles.noteText}>Observações: {quote.notes}</Text> : null}
        {org.footerNote ? <Text style={styles.noteText}>{org.footerNote}</Text> : null}

        <View style={styles.footer} fixed>
          <Text>{org.name}</Text>
          <Text>{quoteNumberLabel(quote.number)}</Text>
          <Text
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
