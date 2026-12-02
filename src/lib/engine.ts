import { discountCentsFor, itemTotalCents } from "./money";
import type {
  ActionDef,
  AnswerValue,
  Answers,
  CatalogKit,
  CatalogProduct,
  CatalogService,
  DraftItem,
  Question,
  QuoteTotals,
  Rule,
  Template,
} from "./types";

/**
 * Motor de orçamento — função pura, usada no cliente (resumo em tempo real) e
 * no servidor (fonte da verdade ao salvar). Nenhum preço, pergunta ou regra
 * fica no código: tudo vem do catálogo carregado do banco.
 */

export interface EngineCatalog {
  products: CatalogProduct[];
  services: CatalogService[];
  kits: CatalogKit[];
}

export function indexCatalog(catalog: EngineCatalog) {
  return {
    products: new Map(catalog.products.map((p) => [p.id, p])),
    services: new Map(catalog.services.map((s) => [s.id, s])),
    kits: new Map(catalog.kits.map((k) => [k.id, k])),
  };
}

export function numericAnswer(a: AnswerValue): { value: number; unit: string | null } | null {
  if (typeof a === "number") return { value: a, unit: null };
  if (a && typeof a === "object" && !Array.isArray(a) && "value" in a) {
    const value = Number((a as { value: number }).value);
    if (!Number.isFinite(value)) return null;
    return { value, unit: (a as { unit?: string }).unit ?? null };
  }
  return null;
}

export function answerIsFilled(a: AnswerValue): boolean {
  if (a === null || a === undefined) return false;
  if (typeof a === "string") return a.trim().length > 0;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === "number") return Number.isFinite(a);
  if (typeof a === "boolean") return true;
  return true;
}

function ruleMatches(rule: Rule, questionById: Map<string, Question>, answers: Answers): boolean {
  const condition = questionById.get(rule.conditionQuestionId);
  if (!condition) return false;
  const answer = answers[condition.id];
  const raw = typeof answer === "string" ? answer : null;
  switch (rule.operator) {
    case "EQUALS":
      return typeof answer === "string" && answer === rule.value;
    case "NOT_EQUALS":
      return typeof answer === "string" && answer !== rule.value;
    case "IS_TRUE":
      return answer === true;
    case "IS_FALSE":
      return answer === false;
    case "ANSWERED":
      return answerIsFilled(answer);
    case "NOT_ANSWERED":
      return !answerIsFilled(answer);
    case "INCLUDES":
      return Array.isArray(answer) && raw === null && rule.value
        ? answer.includes(rule.value)
        : false;
    case "GT": {
      const n = numericAnswer(answer);
      return !!n && n.value > Number(rule.value ?? 0);
    }
    case "LT": {
      const n = numericAnswer(answer);
      return !!n && n.value < Number(rule.value ?? 0);
    }
    default:
      return false;
  }
}

export function isQuestionVisible(
  question: Question,
  rules: Rule[],
  questionById: Map<string, Question>,
  answers: Answers,
): boolean {
  if (!question.active) return false;
  const own = rules.filter((r) => r.active && r.questionId === question.id);
  if (own.length === 0) return true;
  if (own.some((r) => r.action === "HIDE" && ruleMatches(r, questionById, answers))) return false;
  const show = own.filter((r) => r.action === "SHOW");
  if (show.length === 0) return true;
  return show.some((r) => ruleMatches(r, questionById, answers));
}

export function visibleQuestions(template: Template, answers: Answers): Question[] {
  const byId = new Map(template.questions.map((q) => [q.id, q]));
  return [...template.questions]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((q) => isQuestionVisible(q, template.rules, byId, answers));
}

export function isQuestionAnswered(question: Question, answers: Answers): boolean {
  const value = answers[question.id];
  if (question.type === "BOOLEAN") return value === true || value === false;
  return answerIsFilled(value);
}

/** Próxima pergunta obrigatória pendente (para validação passo a passo). */
export function firstUnanswered(
  template: Template,
  answers: Answers,
  fromIndex = 0,
): { index: number; question: Question } | null {
  const list = visibleQuestions(template, answers);
  for (let i = fromIndex; i < list.length; i++) {
    const q = list[i];
    if (q.required && !isQuestionAnswered(q, answers)) return { index: i, question: q };
  }
  return null;
}

function convertQuantity(value: number, fromUnit: string | null, toUnit: string): number {
  if (!fromUnit || fromUnit === toUnit) return value;
  if (toUnit === "kg" && fromUnit === "g") return value / 1000;
  if (toUnit === "g" && fromUnit === "kg") return value * 1000;
  if (toUnit === "m" && fromUnit === "cm") return value / 100;
  return value;
}

function resolveQuantity(
  action: ActionDef,
  ownAnswer: AnswerValue,
  question: Question,
  answers: Answers,
  questionById: Map<string, Question>,
): number {
  if (action.quantityMode === "FIXED") return action.fixedQuantity || 1;
  if (action.quantityMode === "FROM_ANSWER") {
    if (!action.quantityQuestionId) return 1;
    const q = questionById.get(action.quantityQuestionId);
    const n = numericAnswer(answers[action.quantityQuestionId]);
    if (!n) return 0;
    return n.value;
  }
  const own = numericAnswer(ownAnswer);
  if (!own) return 0;
  return own.value;
}

interface ItemAccumulator {
  [key: string]: DraftItem;
}

function pushItem(items: ItemAccumulator, item: DraftItem) {
  const existing = items[item.key];
  if (existing) {
    existing.quantity = Number((existing.quantity + item.quantity).toFixed(3));
    return;
  }
  items[item.key] = item;
}

export interface ComputeResult {
  items: DraftItem[];
  warnings: string[];
}

export function computeDraftItems(
  template: Template,
  answers: Answers,
  catalog: EngineCatalog,
): ComputeResult {
  const idx = indexCatalog(catalog);
  const questionById = new Map(template.questions.map((q) => [q.id, q]));
  const acc: ItemAccumulator = {};
  const warnings: string[] = [];

  const addService = (serviceId: string | null, quantity: number, detail?: string | null) => {
    if (!serviceId || quantity <= 0) return;
    const service = idx.services.get(serviceId);
    if (!service) return;
    if (service.priceCents === 0) warnings.push(`Serviço sem preço cadastrado: ${service.name}`);
    pushItem(acc, {
      key: `SERVICE:${service.id}`,
      kind: "SERVICE",
      refId: service.id,
      productId: null,
      serviceId: service.id,
      description: service.name,
      detail: detail ?? null,
      unit: service.unit,
      quantity,
      unitPriceCents: service.priceCents,
      manualPrice: false,
      manualItem: false,
    });
  };

  const addProduct = (
    productId: string | null,
    quantity: number,
    fromUnit: string | null,
    detail?: string | null,
  ) => {
    if (!productId || quantity <= 0) return;
    const product = idx.products.get(productId);
    if (!product) return;
    const qty = convertQuantity(quantity, fromUnit, product.unit);
    if (qty <= 0) return;
    if (product.priceCents === 0) warnings.push(`Produto sem preço cadastrado: ${product.name}`);
    pushItem(acc, {
      key: `PRODUCT:${product.id}`,
      kind: "PRODUCT",
      refId: product.id,
      productId: product.id,
      serviceId: null,
      description: product.name,
      detail: detail ?? null,
      unit: product.unit,
      quantity: Number(qty.toFixed(3)),
      unitPriceCents: product.priceCents,
      manualPrice: false,
      manualItem: false,
    });
  };

  const addKit = (kitId: string | null, meters: number, fromUnit: string | null) => {
    if (!kitId || meters <= 0) return;
    const kit = idx.kits.get(kitId);
    if (!kit) return;
    for (const item of kit.items) {
      const product = idx.products.get(item.productId);
      if (!product) continue;
      addProduct(
        item.productId,
        meters * Number(item.quantityPerUnit || 0),
        fromUnit,
        `Kit ${kit.name}`,
      );
    }
  };

  const applyAction = (
    action: ActionDef | undefined,
    quantity: number,
    fromUnit: string | null,
    detail?: string | null,
  ) => {
    if (!action || action.type === "NONE") return;
    if (action.type === "ADD_PRODUCT") addProduct(action.productId, quantity, fromUnit, detail);
    else if (action.type === "ADD_SERVICE") addService(action.serviceId, quantity, detail);
    else if (action.type === "ADD_KIT") addKit(action.kitId, quantity, fromUnit);
  };

  // 1. Mão de obra principal do modelo
  addService(template.baseServiceId, 1);

  // 2. Perguntas visíveis, na ordem configurada
  for (const question of visibleQuestions(template, answers)) {
    const answer = answers[question.id];
    if (answer === null || answer === undefined) continue;

    switch (question.type) {
      case "BOOLEAN": {
        if (answer === true) {
          applyAction(question.action, resolveQuantity(question.action, answer, question, answers, questionById), null);
        }
        break;
      }
      case "SINGLE": {
        if (typeof answer !== "string") break;
        const option = question.options.find((o) => o.value === answer);
        if (!option) break;
        const qty = resolveQuantity(option.action, answer, question, answers, questionById);
        applyAction(option.action, qty, numericAnswer(answers[option.action.quantityQuestionId ?? ""])?.unit ?? null);
        break;
      }
      case "MULTIPLE": {
        if (!Array.isArray(answer)) break;
        for (const value of answer) {
          const option = question.options.find((o) => o.value === value);
          if (!option) continue;
          const qty = resolveQuantity(option.action, answer, question, answers, questionById);
          applyAction(option.action, qty, null);
        }
        break;
      }
      case "NUMBER":
      case "QUANTITY": {
        const n = numericAnswer(answer);
        if (!n || n.value <= 0) break;
        applyAction(question.action, n.value, n.unit);
        break;
      }
      case "PRODUCT": {
        const ids = Array.isArray(answer) ? answer : typeof answer === "string" ? [answer] : [];
        const qty = resolveQuantity(question.action, answer, question, answers, questionById) || 1;
        for (const id of ids) addProduct(id, qty, null);
        break;
      }
      case "SERVICE": {
        const ids = Array.isArray(answer) ? answer : typeof answer === "string" ? [answer] : [];
        for (const id of ids) addService(id, 1);
        break;
      }
      default:
        break;
    }
  }

  // Ordena: serviços primeiro, depois produtos, cada grupo em ordem de cadastro
  const items = Object.values(acc).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "SERVICE" ? -1 : 1;
    return a.description.localeCompare(b.description, "pt-BR");
  });

  return { items, warnings: [...new Set(warnings)] };
}

export function computeTotals(
  items: DraftItem[],
  discountMode: "VALUE" | "PERCENT",
  discountValue: number,
  surchargeCents: number,
): QuoteTotals {
  let services = 0;
  let products = 0;
  for (const item of items) {
    const total = itemTotalCents(item.quantity, item.unitPriceCents);
    if (item.kind === "SERVICE") services += total;
    else products += total;
  }
  const subtotal = services + products;
  const discount = discountCentsFor(subtotal, discountMode, discountValue);
  const surcharge = Math.max(0, Math.round(surchargeCents || 0));
  return {
    subtotalServicesCents: services,
    subtotalProductsCents: products,
    subtotalCents: subtotal,
    discountCents: discount,
    surchargeCents: surcharge,
    totalCents: Math.max(0, subtotal - discount + surcharge),
  };
}

/** Descrição comercial automática (editável pelo técnico no resumo). */
export function buildDescription(
  template: Template,
  answers: Answers,
  items: DraftItem[],
): string {
  const byId = new Map(template.questions.map((q) => [q.id, q]));
  const templateValues: Record<string, string> = {
    equipamento: template.name,
  };

  // Tecnologia / marca / gás, quando existirem no modelo
  for (const key of ["tecnologia", "marca", "refrigerante"]) {
    const q = template.questions.find((qq) => qq.key === key);
    if (!q) continue;
    const a = answers[q.id];
    if (typeof a !== "string") continue;
    const option = q.options.find((o) => o.value === a);
    if (option) templateValues[key] = option.label;
  }

  let text: string;
  if (template.descriptionTemplate) {
    text = template.descriptionTemplate.replace(/\{(\w+)\}/g, (_, key: string) => templateValues[key] ?? "");
  } else {
    const kindText =
      template.serviceKind === "INSTALLATION"
        ? "Instalação"
        : template.serviceKind === "CLEANING"
          ? "Higienização"
          : "Manutenção";
    const tech = templateValues.tecnologia ? ` ${templateValues.tecnologia}` : "";
    text = `${kindText} de aparelho de ar-condicionado ${template.name.replace(/^(Instalação|Higienização|Manutenção)\s*/i, "")}${tech}, incluindo mão de obra técnica e os materiais expressamente relacionados neste orçamento.`;
  }

  // Metros de linha frigorígena efetivamente usados
  let meters = 0;
  for (const q of template.questions) {
    if (q.action.type !== "ADD_KIT") continue;
    const n = numericAnswer(answers[q.id]);
    if (n) meters = Math.max(meters, n.value);
  }
  if (meters > 0) {
    const hasPipe = items.some((i) => i.detail?.startsWith("Kit "));
    if (hasPipe) {
      text += ` Inclui fornecimento e instalação de aproximadamente ${new Intl.NumberFormat("pt-BR", {
        maximumFractionDigits: 1,
      }).format(meters)} metros de linha frigorígena, conforme composição apresentada.`;
    }
  }
  return text.trim();
}

/** Respostas legíveis para o resumo/PDF (somente perguntas respondidas). */
export function summarizeAnswers(template: Template, answers: Answers): { label: string; value: string }[] {
  const result: { label: string; value: string }[] = [];
  for (const q of visibleQuestions(template, answers)) {
    const a = answers[q.id];
    if (!answerIsFilled(a)) continue;
    let value = "";
    if (q.type === "BOOLEAN") value = a === true ? "Sim" : "Não";
    else if (q.type === "SINGLE") value = q.options.find((o) => o.value === a)?.label ?? String(a);
    else if (q.type === "MULTIPLE")
      value = (a as string[])
        .map((v) => q.options.find((o) => o.value === v)?.label ?? v)
        .join(", ");
    else if (q.type === "QUANTITY") {
      const n = numericAnswer(a);
      value = n ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(n.value)} ${n.unit ?? q.unit ?? ""}`.trim() : "";
    } else if (q.type === "NUMBER") {
      const n = numericAnswer(a);
      value = n ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(n.value)} ${q.unit ?? ""}`.trim() : "";
    } else if (typeof a === "string") value = a;
    if (value) result.push({ label: q.text, value });
  }
  return result;
}
