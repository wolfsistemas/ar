export type ServiceKind = "INSTALLATION" | "MAINTENANCE" | "CLEANING";

export type QuestionType =
  | "BOOLEAN"
  | "SINGLE"
  | "MULTIPLE"
  | "NUMBER"
  | "QUANTITY"
  | "TEXT"
  | "PRODUCT"
  | "SERVICE";

export type ActionType = "NONE" | "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT";
export type QuantityMode = "ANSWER" | "FIXED" | "FROM_ANSWER";
export type RuleOperator =
  | "EQUALS"
  | "NOT_EQUALS"
  | "IS_TRUE"
  | "IS_FALSE"
  | "ANSWERED"
  | "NOT_ANSWERED"
  | "INCLUDES"
  | "GT"
  | "LT";

export type QuoteStatus = "DRAFT" | "SENT" | "VIEWED" | "APPROVED" | "REJECTED" | "EXPIRED" | "CANCELED";

export interface ActionDef {
  type: ActionType;
  productId: string | null;
  serviceId: string | null;
  kitId: string | null;
  quantityMode: QuantityMode;
  fixedQuantity: number;
  quantityQuestionId: string | null;
}

export interface CatalogProduct {
  id: string;
  name: string;
  unit: string;
  priceCents: number;
  categoryId: string | null;
  categoryName: string | null;
  active: boolean;
  description: string | null;
}

export interface CatalogService {
  id: string;
  name: string;
  unit: string;
  priceCents: number;
  categoryId: string | null;
  categoryName: string | null;
  active: boolean;
  description: string | null;
}

export interface CatalogKitItem {
  productId: string;
  quantityPerUnit: number;
}

export interface CatalogKit {
  id: string;
  name: string;
  items: CatalogKitItem[];
}

export interface QuestionOption {
  id: string;
  value: string;
  label: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  action: ActionDef;
}

export interface Question {
  id: string;
  key: string;
  text: string;
  helpText: string | null;
  type: QuestionType;
  unit: string | null;
  unitOptions: string[] | null;
  minValue: number | null;
  maxValue: number | null;
  step: number;
  quickValues: number[] | null;
  required: boolean;
  sortOrder: number;
  active: boolean;
  action: ActionDef;
  options: QuestionOption[];
}

export interface Rule {
  id: string;
  questionId: string;
  conditionQuestionId: string;
  operator: RuleOperator;
  value: string | null;
  action: "SHOW" | "HIDE";
  active: boolean;
}

export interface Template {
  id: string;
  serviceKind: ServiceKind;
  equipmentType: string;
  capacityBtu: number | null;
  name: string;
  subtitle: string | null;
  descriptionTemplate: string | null;
  baseServiceId: string | null;
  pipeKitId: string | null;
  sortOrder: number;
  active: boolean;
  questions: Question[];
  rules: Rule[];
}

export type AnswerValue =
  | boolean
  | string
  | string[]
  | number
  | { value: number; unit: string }
  | null;

export type Answers = Record<string, AnswerValue>;

export type ItemKind = "SERVICE" | "PRODUCT";

export interface DraftItem {
  key: string;
  kind: ItemKind;
  refId: string | null;
  productId: string | null;
  serviceId: string | null;
  description: string;
  detail: string | null;
  unit: string;
  quantity: number;
  unitPriceCents: number;
  manualPrice: boolean;
  manualItem: boolean;
}

export interface QuoteTotals {
  subtotalServicesCents: number;
  subtotalProductsCents: number;
  subtotalCents: number;
  discountCents: number;
  surchargeCents: number;
  totalCents: number;
}

export const SERVICE_KIND_LABEL: Record<ServiceKind, string> = {
  INSTALLATION: "Instalação",
  MAINTENANCE: "Manutenção",
  CLEANING: "Higienização",
};

export const SERVICE_KIND_ICON: Record<ServiceKind, string> = {
  INSTALLATION: "❄️",
  MAINTENANCE: "🔧",
  CLEANING: "🧼",
};

export const EQUIPMENT_TYPE_LABEL: Record<string, string> = {
  SPLIT: "Split",
  CASSETE: "Cassete",
  PISO_TETO: "Piso-teto",
  DUTADO: "Dutado",
  OUTRO: "Outro",
};

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  DRAFT: "Rascunho",
  SENT: "Enviado",
  VIEWED: "Visualizado",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
  EXPIRED: "Expirado",
  CANCELED: "Cancelado",
};

export const UNIT_LABEL: Record<string, string> = {
  un: "un",
  m: "m",
  kg: "kg",
  g: "g",
  l: "L",
};
