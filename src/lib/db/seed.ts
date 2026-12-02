import type { Db as DbInterface } from "./index";
import priceTable from "../../../db/prices.json";

/**
 * Carga inicial de CONFIGURAÇÃO.
 *
 * Produtos e serviços entram com os preços de referência de mercado de
 * db/prices.json (médias do Brasil, editáveis no painel administrativo).
 * Perguntas, opções, ações e regras condicionais também nascem aqui, mas
 * ficam totalmente editáveis no banco.
 */

const productPrice = (name: string) => priceTable.products[name as keyof typeof priceTable.products] ?? 0;
const servicePrice = (name: string) => priceTable.services[name as keyof typeof priceTable.services] ?? 0;

type Db = DbInterface;

async function insertRow(db: Db, table: string, data: Record<string, unknown>): Promise<string> {
  const keys = Object.keys(data);
  const cols = keys.join(", ");
  const params = keys.map((_, i) => `$${i + 1}`).join(", ");
  const res = await db.query<{ id: string }>(
    `INSERT INTO ${table} (${cols}) VALUES (${params}) RETURNING id`,
    keys.map((k) => data[k]) as never[],
  );
  return res.rows[0].id;
}

type ActionSpec = {
  type: "NONE" | "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT";
  product?: string;
  service?: string;
  kit?: string;
  qtyMode?: "ANSWER" | "FIXED" | "FROM_ANSWER";
  qtyFixed?: number;
  qtyQuestion?: string;
};

type OptionSpec = { value: string; label: string; action?: ActionSpec; description?: string };

type QuestionSpec = {
  key: string;
  text: string;
  type: "BOOLEAN" | "SINGLE" | "MULTIPLE" | "NUMBER" | "QUANTITY" | "TEXT" | "PRODUCT" | "SERVICE";
  required?: boolean;
  unit?: string;
  unitOptions?: string[];
  quick?: number[];
  help?: string;
  action?: ActionSpec;
  options?: OptionSpec[];
};

type RuleSpec = {
  question: string;
  when: string;
  op: "EQUALS" | "NOT_EQUALS" | "IS_TRUE" | "IS_FALSE" | "ANSWERED" | "NOT_ANSWERED" | "INCLUDES" | "GT" | "LT";
  value?: string;
  action?: "SHOW" | "HIDE";
};

// ---------------------------------------------------------------------
// Produtos: nome → unidade (SEM preço)
// ---------------------------------------------------------------------
const PRODUCTS: { category: string; name: string; unit: string; description?: string }[] = [
  { category: "Tubulação", name: "Tubo de cobre 1/4", unit: "m" },
  { category: "Tubulação", name: "Tubo de cobre 3/8", unit: "m" },
  { category: "Tubulação", name: "Tubo de cobre 1/2", unit: "m" },
  { category: "Tubulação", name: "Tubo de cobre 5/8", unit: "m" },
  { category: "Isolamento", name: "Isolamento térmico 1/4", unit: "m" },
  { category: "Isolamento", name: "Isolamento térmico 3/8", unit: "m" },
  { category: "Isolamento", name: "Isolamento térmico 1/2", unit: "m" },
  { category: "Isolamento", name: "Isolamento térmico 5/8", unit: "m" },
  { category: "Elétrica", name: "Cabo 2,5 mm²", unit: "m" },
  { category: "Elétrica", name: "Cabo 4 mm²", unit: "m" },
  { category: "Elétrica", name: "Cabo 6 mm²", unit: "m" },
  { category: "Elétrica", name: "Disjuntor 10A", unit: "un" },
  { category: "Elétrica", name: "Disjuntor 16A", unit: "un" },
  { category: "Elétrica", name: "Disjuntor 20A", unit: "un" },
  { category: "Elétrica", name: "Disjuntor 25A", unit: "un" },
  { category: "Elétrica", name: "Disjuntor 32A", unit: "un" },
  { category: "Elétrica", name: "Terminal elétrico", unit: "un" },
  { category: "Fixação", name: "Suporte padrão", unit: "un" },
  { category: "Fixação", name: "Suporte reforçado", unit: "un" },
  { category: "Fixação", name: "Bucha e parafuso", unit: "un" },
  { category: "Drenagem", name: "Mangueira de dreno", unit: "m" },
  { category: "Drenagem", name: "Tubo de dreno PVC 3/4", unit: "m" },
  { category: "Acabamento", name: "Canaleta 50x50", unit: "m" },
  { category: "Acabamento", name: "Canaleta 30x50", unit: "m" },
  { category: "Acabamento", name: "Fita PVC", unit: "un" },
  { category: "Refrigerantes", name: "Refrigerante R32", unit: "kg" },
  { category: "Refrigerantes", name: "Refrigerante R410A", unit: "kg" },
  { category: "Refrigerantes", name: "Refrigerante R22", unit: "kg" },
  { category: "Refrigerantes", name: "Refrigerante R134a", unit: "kg" },
  { category: "Refrigerantes", name: "Refrigerante R407C", unit: "kg" },
  { category: "Peças", name: "Capacitor 25uF", unit: "un" },
  { category: "Peças", name: "Capacitor 30uF", unit: "un" },
  { category: "Peças", name: "Capacitor 35uF", unit: "un" },
  { category: "Peças", name: "Capacitor 45uF", unit: "un" },
  { category: "Peças", name: "Placa universal", unit: "un" },
  { category: "Peças", name: "Sensor de temperatura", unit: "un" },
  { category: "Peças", name: "Contator", unit: "un" },
  { category: "Peças", name: "Protetor térmico", unit: "un" },
  { category: "Peças", name: "Rolete / turbina do evaporador", unit: "un" },
  { category: "Consumíveis", name: "Conectores 1/4 + 3/8 (par)", unit: "un" },
  { category: "Consumíveis", name: "Conectores 1/2 + 5/8 (par)", unit: "un" },
  { category: "Consumíveis", name: "Fita isolante", unit: "un" },
  { category: "Consumíveis", name: "Abraçadeira", unit: "un" },
];

// ---------------------------------------------------------------------
// Serviços: nome → categoria (SEM preço)
// ---------------------------------------------------------------------
const SERVICES: { category: string; name: string; minutes?: number }[] = [
  { category: "Instalação", name: "Instalação Split 9.000 BTU", minutes: 240 },
  { category: "Instalação", name: "Instalação Split 12.000 BTU", minutes: 240 },
  { category: "Instalação", name: "Instalação Split 18.000 BTU", minutes: 300 },
  { category: "Instalação", name: "Instalação Split 24.000 BTU", minutes: 360 },
  { category: "Instalação", name: "Instalação Split 30.000 BTU", minutes: 420 },
  { category: "Instalação", name: "Instalação Split 36.000 BTU", minutes: 480 },
  { category: "Instalação", name: "Instalação de ar-condicionado (capacidade personalizada)", minutes: 300 },
  { category: "Manutenção", name: "Manutenção preventiva", minutes: 90 },
  { category: "Manutenção", name: "Manutenção corretiva", minutes: 120 },
  { category: "Manutenção", name: "Diagnóstico técnico", minutes: 60 },
  { category: "Higienização", name: "Higienização Split 9.000 BTU", minutes: 90 },
  { category: "Higienização", name: "Higienização Split 12.000 BTU", minutes: 90 },
  { category: "Higienização", name: "Higienização Split 18.000 BTU", minutes: 120 },
  { category: "Higienização", name: "Higienização Split 24.000 BTU", minutes: 120 },
  { category: "Higienização", name: "Higienização de ar-condicionado (outro equipamento)", minutes: 150 },
  { category: "Higienização", name: "Limpeza profunda", minutes: 45 },
  { category: "Higienização", name: "Desmontagem para higienização", minutes: 45 },
  { category: "Higienização", name: "Higienização química", minutes: 45 },
  { category: "Higienização", name: "Sanitização", minutes: 30 },
  { category: "Elétrica", name: "Instalação elétrica dedicada", minutes: 180 },
  { category: "Elétrica", name: "Adequação elétrica", minutes: 120 },
  { category: "Elétrica", name: "Instalação de disjuntor", minutes: 60 },
  { category: "Serviços complementares", name: "Instalação de suporte", minutes: 60 },
  { category: "Serviços complementares", name: "Furação", minutes: 45 },
  { category: "Serviços complementares", name: "Passagem de tubulação", minutes: 120 },
  { category: "Serviços complementares", name: "Instalação de canaleta", minutes: 90 },
  { category: "Serviços complementares", name: "Retirada de equipamento antigo", minutes: 90 },
  { category: "Serviços complementares", name: "Desinstalação de equipamento", minutes: 90 },
  { category: "Serviços complementares", name: "Instalação em altura", minutes: 60 },
  { category: "Deslocamento", name: "Deslocamento (valor fixo)", minutes: 0 },
  { category: "Deslocamento", name: "Deslocamento por quilômetro", minutes: 0 },
];

// ---------------------------------------------------------------------
// Kits de tubulação por capacidade (composição configurável)
// ---------------------------------------------------------------------
const KITS: { name: string; liquid: string; gas: string }[] = [
  { name: "Kit tubulação 9.000 BTU", liquid: "1/4", gas: "3/8" },
  { name: "Kit tubulação 12.000 BTU", liquid: "1/4", gas: "3/8" },
  { name: "Kit tubulação 18.000 BTU", liquid: "1/4", gas: "1/2" },
  { name: "Kit tubulação 24.000 BTU", liquid: "1/4", gas: "5/8" },
  { name: "Kit tubulação 30.000 BTU", liquid: "3/8", gas: "5/8" },
  { name: "Kit tubulação 36.000 BTU", liquid: "3/8", gas: "5/8" },
  { name: "Kit tubulação personalizado", liquid: "1/4", gas: "3/8" },
];

// ---------------------------------------------------------------------
// Perguntas de INSTALAÇÃO (iguais por capacidade; kit varia por modelo)
// ---------------------------------------------------------------------
function installQuestions(pipeKitKey: string): { questions: QuestionSpec[]; rules: RuleSpec[] } {
  const questions: QuestionSpec[] = [
    {
      key: "marca",
      text: "Qual a marca do equipamento?",
      type: "SINGLE",
      options: [
        { value: "LG", label: "LG" },
        { value: "SAMSUNG", label: "Samsung" },
        { value: "MIDEA", label: "Midea" },
        { value: "GREE", label: "Gree" },
        { value: "DAIKIN", label: "Daikin" },
        { value: "ELECTROLUX", label: "Electrolux" },
        { value: "ELGIN", label: "Elgin" },
        { value: "OUTRA", label: "Outra" },
      ],
    },
    {
      key: "tecnologia",
      text: "Qual a tecnologia do equipamento?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "INVERTER", label: "Inverter" },
        { value: "CONVENCIONAL", label: "Convencional" },
      ],
    },
    {
      key: "refrigerante",
      text: "Qual o refrigerante do equipamento?",
      type: "SINGLE",
      help: "Confira na etiqueta do equipamento. O sistema não assume o gás pela capacidade.",
      options: [
        { value: "R32", label: "R32" },
        { value: "R410A", label: "R410A" },
        { value: "R22", label: "R22" },
        { value: "R134A", label: "R134a" },
        { value: "R407C", label: "R407C" },
        { value: "VERIFICAR", label: "Verificar no equipamento" },
      ],
    },
    {
      key: "tubulacao_existente",
      text: "Já existe tubulação disponível no local?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "metros_tubulacao",
      text: "Quantos metros de tubulação serão necessários?",
      type: "QUANTITY",
      unit: "m",
      quick: [3, 4, 5, 6, 8, 10],
      required: true,
      help: "O kit de tubulação, isolamento e conexões é calculado por metro.",
      action: { type: "ADD_KIT", kit: pipeKitKey, qtyMode: "ANSWER" },
    },
    {
      key: "suporte",
      text: "Será necessário fornecer suporte para a condensadora?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "suporte_tipo",
      text: "Qual tipo de suporte?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "PADRAO", label: "Suporte padrão", action: { type: "ADD_PRODUCT", product: "Suporte padrão", qtyMode: "FROM_ANSWER", qtyQuestion: "suporte_qtd" } },
        { value: "REFORCADO", label: "Suporte reforçado", action: { type: "ADD_PRODUCT", product: "Suporte reforçado", qtyMode: "FROM_ANSWER", qtyQuestion: "suporte_qtd" } },
      ],
    },
    {
      key: "suporte_qtd",
      text: "Quantos suportes?",
      type: "QUANTITY",
      unit: "un",
      quick: [1, 2],
      required: true,
    },
    {
      key: "fiacao",
      text: "Será necessário fornecer fiação?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "fiacao_tipo",
      text: "Qual a bitola do cabo?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "2.5", label: "Cabo 2,5 mm²", action: { type: "ADD_PRODUCT", product: "Cabo 2,5 mm²", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_fiacao" } },
        { value: "4", label: "Cabo 4 mm²", action: { type: "ADD_PRODUCT", product: "Cabo 4 mm²", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_fiacao" } },
        { value: "6", label: "Cabo 6 mm²", action: { type: "ADD_PRODUCT", product: "Cabo 6 mm²", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_fiacao" } },
      ],
    },
    {
      key: "metros_fiacao",
      text: "Quantos metros de cabo?",
      type: "QUANTITY",
      unit: "m",
      quick: [5, 10, 15, 20],
      required: true,
    },
    {
      key: "disjuntor",
      text: "Será necessário fornecer disjuntor?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "disjuntor_tipo",
      text: "Qual a amperagem do disjuntor?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "10", label: "10A", action: { type: "ADD_PRODUCT", product: "Disjuntor 10A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_disjuntor" } },
        { value: "16", label: "16A", action: { type: "ADD_PRODUCT", product: "Disjuntor 16A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_disjuntor" } },
        { value: "20", label: "20A", action: { type: "ADD_PRODUCT", product: "Disjuntor 20A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_disjuntor" } },
        { value: "25", label: "25A", action: { type: "ADD_PRODUCT", product: "Disjuntor 25A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_disjuntor" } },
        { value: "32", label: "32A", action: { type: "ADD_PRODUCT", product: "Disjuntor 32A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_disjuntor" } },
      ],
    },
    {
      key: "qtd_disjuntor",
      text: "Quantos disjuntores?",
      type: "QUANTITY",
      unit: "un",
      quick: [1, 2],
      required: true,
    },
    {
      key: "conectores",
      text: "Será necessário fornecer conectores/terminais?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "conectores_tipo",
      text: "Quais conectores?",
      type: "MULTIPLE",
      help: "Toque em todos os itens necessários.",
      options: [
        { value: "PAR_14_38", label: "Conectores 1/4 + 3/8", action: { type: "ADD_PRODUCT", product: "Conectores 1/4 + 3/8 (par)", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "PAR_12_58", label: "Conectores 1/2 + 5/8", action: { type: "ADD_PRODUCT", product: "Conectores 1/2 + 5/8 (par)", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "TERMINAIS", label: "Terminais elétricos", action: { type: "ADD_PRODUCT", product: "Terminal elétrico", qtyMode: "FIXED", qtyFixed: 2 } },
      ],
    },
    {
      key: "dreno",
      text: "Será necessário material para dreno?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "dreno_tipo",
      text: "Qual o material do dreno?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "MANGUEIRA", label: "Mangueira de dreno", action: { type: "ADD_PRODUCT", product: "Mangueira de dreno", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_dreno" } },
        { value: "TUBO", label: "Tubo PVC 3/4", action: { type: "ADD_PRODUCT", product: "Tubo de dreno PVC 3/4", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_dreno" } },
      ],
    },
    {
      key: "metros_dreno",
      text: "Quantos metros de dreno?",
      type: "QUANTITY",
      unit: "m",
      quick: [2, 3, 4, 5],
      required: true,
    },
    {
      key: "canaleta",
      text: "Será necessária canaleta?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "canaleta_tipo",
      text: "Qual o tamanho da canaleta?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "50X50", label: "Canaleta 50x50", action: { type: "ADD_PRODUCT", product: "Canaleta 50x50", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_canaleta" } },
        { value: "30X50", label: "Canaleta 30x50", action: { type: "ADD_PRODUCT", product: "Canaleta 30x50", qtyMode: "FROM_ANSWER", qtyQuestion: "metros_canaleta" } },
      ],
    },
    {
      key: "metros_canaleta",
      text: "Quantos metros de canaleta?",
      type: "QUANTITY",
      unit: "m",
      quick: [2, 4, 6, 8],
      required: true,
    },
    {
      key: "recarga",
      text: "Será necessário realizar recarga de refrigerante?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "recarga_gas",
      text: "Qual refrigerante será utilizado?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "R32", label: "R32", action: { type: "ADD_PRODUCT", product: "Refrigerante R32", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
        { value: "R410A", label: "R410A", action: { type: "ADD_PRODUCT", product: "Refrigerante R410A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
        { value: "R22", label: "R22", action: { type: "ADD_PRODUCT", product: "Refrigerante R22", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
        { value: "R134A", label: "R134a", action: { type: "ADD_PRODUCT", product: "Refrigerante R134a", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
        { value: "R407C", label: "R407C", action: { type: "ADD_PRODUCT", product: "Refrigerante R407C", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
      ],
    },
    {
      key: "qtd_gas",
      text: "Quanto de refrigerante?",
      type: "QUANTITY",
      unit: "kg",
      unitOptions: ["kg", "g"],
      quick: [0.5, 1, 1.5],
      required: true,
      help: "Escolha a unidade abaixo do valor. O preço é cadastrado por kg.",
    },
    {
      key: "equipamento_antigo",
      text: "Existe equipamento antigo para retirar?",
      type: "BOOLEAN",
      required: true,
      action: { type: "ADD_SERVICE", service: "Desinstalação de equipamento", qtyMode: "FIXED", qtyFixed: 1 },
    },
    {
      key: "servicos_adicionais",
      text: "Algum serviço adicional será necessário?",
      type: "MULTIPLE",
      help: "Opcional. Toque nos serviços que farão parte deste orçamento.",
      options: [
        { value: "FURACAO", label: "Furação", action: { type: "ADD_SERVICE", service: "Furação", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "PASSAGEM", label: "Passagem de tubulação", action: { type: "ADD_SERVICE", service: "Passagem de tubulação", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "ALTURA", label: "Instalação em altura", action: { type: "ADD_SERVICE", service: "Instalação em altura", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "CANALETA", label: "Instalação de canaleta", action: { type: "ADD_SERVICE", service: "Instalação de canaleta", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "ELETRICA", label: "Instalação elétrica dedicada", action: { type: "ADD_SERVICE", service: "Instalação elétrica dedicada", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "ADEQUACAO", label: "Adequação elétrica", action: { type: "ADD_SERVICE", service: "Adequação elétrica", qtyMode: "FIXED", qtyFixed: 1 } },
      ],
    },
    {
      key: "deslocamento",
      text: "Há cobrança de deslocamento?",
      type: "BOOLEAN",
      required: true,
    },
    {
      key: "deslocamento_modo",
      text: "Como o deslocamento será cobrado?",
      type: "SINGLE",
      required: true,
      options: [
        { value: "FIXO", label: "Valor fixo", action: { type: "ADD_SERVICE", service: "Deslocamento (valor fixo)", qtyMode: "FIXED", qtyFixed: 1 } },
        { value: "POR_KM", label: "Por quilômetro", action: { type: "ADD_SERVICE", service: "Deslocamento por quilômetro", qtyMode: "FROM_ANSWER", qtyQuestion: "km" } },
      ],
    },
    {
      key: "km",
      text: "Quantos quilômetros?",
      type: "QUANTITY",
      unit: "km",
      quick: [5, 10, 20, 30],
      required: true,
    },
  ];

  const rules: RuleSpec[] = [
    { question: "metros_tubulacao", when: "tubulacao_existente", op: "IS_FALSE" },
    { question: "suporte_tipo", when: "suporte", op: "IS_TRUE" },
    { question: "suporte_qtd", when: "suporte", op: "IS_TRUE" },
    { question: "fiacao_tipo", when: "fiacao", op: "IS_TRUE" },
    { question: "metros_fiacao", when: "fiacao", op: "IS_TRUE" },
    { question: "disjuntor_tipo", when: "disjuntor", op: "IS_TRUE" },
    { question: "qtd_disjuntor", when: "disjuntor", op: "IS_TRUE" },
    { question: "conectores_tipo", when: "conectores", op: "IS_TRUE" },
    { question: "dreno_tipo", when: "dreno", op: "IS_TRUE" },
    { question: "metros_dreno", when: "dreno", op: "IS_TRUE" },
    { question: "canaleta_tipo", when: "canaleta", op: "IS_TRUE" },
    { question: "metros_canaleta", when: "canaleta", op: "IS_TRUE" },
    { question: "recarga_gas", when: "recarga", op: "IS_TRUE" },
    { question: "qtd_gas", when: "recarga", op: "IS_TRUE" },
    { question: "deslocamento_modo", when: "deslocamento", op: "IS_TRUE" },
    { question: "km", when: "deslocamento_modo", op: "EQUALS", value: "POR_KM" },
  ];

  return { questions, rules };
}

function cleaningQuestions(): { questions: QuestionSpec[]; rules: RuleSpec[] } {
  return {
    questions: [
      {
        key: "limpeza_profunda",
        text: "Precisa de limpeza profunda?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Limpeza profunda", qtyMode: "FIXED", qtyFixed: 1 },
      },
      {
        key: "desmontagem",
        text: "Precisa de desmontagem do equipamento?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Desmontagem para higienização", qtyMode: "FIXED", qtyFixed: 1 },
      },
      {
        key: "higienizacao_quimica",
        text: "Precisa de higienização química?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Higienização química", qtyMode: "FIXED", qtyFixed: 1 },
      },
      {
        key: "sanitizacao",
        text: "Precisa de sanitização?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Sanitização", qtyMode: "FIXED", qtyFixed: 1 },
      },
      {
        key: "deslocamento",
        text: "Há cobrança de deslocamento?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Deslocamento (valor fixo)", qtyMode: "FIXED", qtyFixed: 1 },
      },
    ],
    rules: [],
  };
}

function maintenanceQuestions(): { questions: QuestionSpec[]; rules: RuleSpec[] } {
  return {
    questions: [
      {
        key: "problema",
        text: "Qual o problema relatado?",
        type: "SINGLE",
        required: true,
        options: [
          { value: "NAO_GELA", label: "Não gela" },
          { value: "GELA_POUCO", label: "Gela pouco" },
          { value: "NAO_LIGA", label: "Não liga" },
          { value: "VAZANDO_AGUA", label: "Está vazando água" },
          { value: "CONGELANDO", label: "Está congelando" },
          { value: "BARULHO", label: "Está fazendo barulho" },
          { value: "MAU_CHEIRO", label: "Está com mau cheiro" },
          { value: "CODIGO_ERRO", label: "Código de erro no display" },
          {
            value: "PREVENTIVA",
            label: "Manutenção preventiva",
            action: { type: "ADD_SERVICE", service: "Manutenção preventiva", qtyMode: "FIXED", qtyFixed: 1 },
          },
          { value: "OUTRO", label: "Outro" },
        ],
      },
      {
        key: "mao_de_obra_corretiva",
        text: "Incluir mão de obra corretiva?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Manutenção corretiva", qtyMode: "FIXED", qtyFixed: 1 },
      },
      {
        key: "recarga",
        text: "Será necessário realizar recarga de refrigerante?",
        type: "BOOLEAN",
        required: true,
      },
      {
        key: "recarga_gas",
        text: "Qual refrigerante será utilizado?",
        type: "SINGLE",
        required: true,
        options: [
          { value: "R32", label: "R32", action: { type: "ADD_PRODUCT", product: "Refrigerante R32", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
          { value: "R410A", label: "R410A", action: { type: "ADD_PRODUCT", product: "Refrigerante R410A", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
          { value: "R22", label: "R22", action: { type: "ADD_PRODUCT", product: "Refrigerante R22", qtyMode: "FROM_ANSWER", qtyQuestion: "qtd_gas" } },
        ],
      },
      {
        key: "qtd_gas",
        text: "Quanto de refrigerante?",
        type: "QUANTITY",
        unit: "kg",
        unitOptions: ["kg", "g"],
        quick: [0.5, 1],
        required: true,
      },
      {
        key: "deslocamento",
        text: "Há cobrança de deslocamento?",
        type: "BOOLEAN",
        required: true,
        action: { type: "ADD_SERVICE", service: "Deslocamento (valor fixo)", qtyMode: "FIXED", qtyFixed: 1 },
      },
    ],
    rules: [
      { question: "recarga_gas", when: "recarga", op: "IS_TRUE" },
      { question: "qtd_gas", when: "recarga", op: "IS_TRUE" },
    ],
  };
}

export async function seed(db: Db): Promise<void> {
  const existing = await db.query<{ c: number }>("SELECT count(*)::int AS c FROM organizations");
  if (Number(existing.rows[0]?.c ?? 0) > 0) return;

  // ---------- Organização ----------
  const orgId = await insertRow(db, "organizations", {
    name: "Minha Empresa de Climatização",
    primary_color: "#0e4f7f",
    secondary_color: "#22b8cf",
    quote_validity_days: 10,
    terms_text:
      "Este orçamento contempla exclusivamente os serviços e materiais descritos. Serviços adicionais eventualmente identificados durante a execução serão previamente comunicados ao cliente.",
    warranty_text: "Garantia de 90 dias sobre a mão de obra executada.",
    footer_note: "Obrigado pela preferência!",
  });

  // ---------- Categorias ----------
  const productCats = new Map<string, string>();
  const productCatNames = [...new Set(PRODUCTS.map((p) => p.category))];
  for (let i = 0; i < productCatNames.length; i++) {
    productCats.set(
      productCatNames[i],
      await insertRow(db, "product_categories", { org_id: orgId, name: productCatNames[i], sort_order: i }),
    );
  }

  const serviceCats = new Map<string, string>();
  const serviceCatNames = [...new Set(SERVICES.map((s) => s.category))];
  for (let i = 0; i < serviceCatNames.length; i++) {
    serviceCats.set(
      serviceCatNames[i],
      await insertRow(db, "service_categories", { org_id: orgId, name: serviceCatNames[i], sort_order: i }),
    );
  }

  // ---------- Produtos (preço de referência) ----------
  const productIds = new Map<string, string>();
  for (const p of PRODUCTS) {
    const price = productPrice(p.name);
    productIds.set(
      p.name,
      await insertRow(db, "products", {
        org_id: orgId,
        category_id: productCats.get(p.category) ?? null,
        name: p.name,
        unit: p.unit,
        description: p.description ?? null,
        cost_cents: Math.round(price * 0.65),
        price_cents: price,
        suggested_price_cents: price,
        active: true,
      }),
    );
  }

  // ---------- Serviços (preço de referência) ----------
  const serviceIds = new Map<string, string>();
  for (const s of SERVICES) {
    serviceIds.set(
      s.name,
      await insertRow(db, "services", {
        org_id: orgId,
        category_id: serviceCats.get(s.category) ?? null,
        name: s.name,
        unit: "un",
        price_cents: servicePrice(s.name),
        estimated_minutes: s.minutes ?? null,
        active: true,
      }),
    );
  }

  // ---------- Kits de tubulação ----------
  const kitIds = new Map<string, string>();
  for (const kit of KITS) {
    const kitId = await insertRow(db, "pipe_kits", {
      org_id: orgId,
      name: kit.name,
      description: `Tubo líquido ${kit.liquid} + tubo gás ${kit.gas} com isolamento equivalente`,
    });
    kitIds.set(kit.name, kitId);
    const items = [
      `Tubo de cobre ${kit.liquid}`,
      `Tubo de cobre ${kit.gas}`,
      `Isolamento térmico ${kit.liquid}`,
      `Isolamento térmico ${kit.gas}`,
    ];
    let order = 0;
    for (const name of items) {
      const productId = productIds.get(name);
      if (!productId) continue;
      await insertRow(db, "pipe_kit_items", {
        kit_id: kitId,
        product_id: productId,
        quantity_per_unit: 1,
        sort_order: order++,
      });
    }
  }

  // ---------- Formas de pagamento ----------
  const payments: { name: string; note?: string; max?: number }[] = [
    { name: "PIX" },
    { name: "Dinheiro" },
    { name: "Cartão de débito" },
    { name: "Cartão de crédito" },
    { name: "Parcelado", note: "Parcelamento no cartão", max: 12 },
    { name: "Boleto" },
    { name: "Transferência" },
  ];
  for (let i = 0; i < payments.length; i++) {
    await insertRow(db, "payment_methods", {
      org_id: orgId,
      name: payments[i].name,
      note: payments[i].note ?? null,
      max_installments: payments[i].max ?? null,
      sort_order: i,
      active: true,
    });
  }

  // ---------- Documento padrão ----------
  await insertRow(db, "document_templates", {
    org_id: orgId,
    name: "Padrão",
    is_default: true,
    terms_text:
      "Este orçamento contempla exclusivamente os serviços e materiais descritos. Serviços adicionais eventualmente identificados durante a execução serão previamente comunicados ao cliente.",
    footer_text: "Obrigado pela preferência!",
    show_logo: true,
  });

  // ---------- Modelos + perguntas ----------
  const capacities = [
    { btu: 9000, label: "9.000 BTU", service: "Instalação Split 9.000 BTU", kit: "Kit tubulação 9.000 BTU" },
    { btu: 12000, label: "12.000 BTU", service: "Instalação Split 12.000 BTU", kit: "Kit tubulação 12.000 BTU" },
    { btu: 18000, label: "18.000 BTU", service: "Instalação Split 18.000 BTU", kit: "Kit tubulação 18.000 BTU" },
    { btu: 24000, label: "24.000 BTU", service: "Instalação Split 24.000 BTU", kit: "Kit tubulação 24.000 BTU" },
    { btu: 30000, label: "30.000 BTU", service: "Instalação Split 30.000 BTU", kit: "Kit tubulação 30.000 BTU" },
    { btu: 36000, label: "36.000 BTU", service: "Instalação Split 36.000 BTU", kit: "Kit tubulação 36.000 BTU" },
  ];

  const cleaningCaps = [
    { btu: 9000, label: "9.000 BTU", service: "Higienização Split 9.000 BTU" },
    { btu: 12000, label: "12.000 BTU", service: "Higienização Split 12.000 BTU" },
    { btu: 18000, label: "18.000 BTU", service: "Higienização Split 18.000 BTU" },
    { btu: 24000, label: "24.000 BTU", service: "Higienização Split 24.000 BTU" },
  ];

  const insertQuestions = async (
    templateId: string,
    specs: QuestionSpec[],
    rules: RuleSpec[],
  ) => {
    const byKey = new Map<string, string>();
    const byKeySpec = new Map<string, QuestionSpec>();
    let order = 0;
    for (const q of specs) {
      byKeySpec.set(q.key, q);
      const a = q.action;
      const id = await insertRow(db, "quote_questions", {
        org_id: orgId,
        template_id: templateId,
        key: q.key,
        text: q.text,
        help_text: q.help ?? null,
        type: q.type,
        unit: q.unit ?? null,
        unit_options: q.unitOptions ? `{${q.unitOptions.join(",")}}` : null,
        quick_values: q.quick ? `{${q.quick.join(",")}}` : null,
        required: q.required ?? false,
        sort_order: order++,
        active: true,
        action_type: a?.type ?? "NONE",
        action_product_id: a?.product ? (productIds.get(a.product) ?? null) : null,
        action_service_id: a?.service ? (serviceIds.get(a.service) ?? null) : null,
        action_kit_id: a?.kit ? (kitIds.get(a.kit) ?? null) : null,
        quantity_mode: a?.qtyMode ?? "FIXED",
        quantity_fixed: a?.qtyFixed ?? 1,
      });
      byKey.set(q.key, id);
      // Guarda a especificação para resolver quantity_question_id depois
      (q as QuestionSpec & { id?: string }).id = id;
    }

    // Resolve referências de quantidade (opções e perguntas)
    for (const q of specs) {
      if (q.action?.qtyQuestion) {
        await db.query(
          "UPDATE quote_questions SET quantity_question_id = $1 WHERE id = $2",
          [byKey.get(q.action.qtyQuestion) ?? null, byKey.get(q.key)!] as never[],
        );
      }
      let optOrder = 0;
      for (const opt of q.options ?? []) {
        const a = opt.action;
        await insertRow(db, "quote_question_options", {
          org_id: orgId,
          question_id: byKey.get(q.key)!,
          value: opt.value,
          label: opt.label,
          description: opt.description ?? null,
          sort_order: optOrder++,
          active: true,
          action_type: a?.type ?? "NONE",
          action_product_id: a?.product ? (productIds.get(a.product) ?? null) : null,
          action_service_id: a?.service ? (serviceIds.get(a.service) ?? null) : null,
          action_kit_id: a?.kit ? (kitIds.get(a.kit) ?? null) : null,
          quantity_mode: a?.qtyMode ?? "FIXED",
          quantity_fixed: a?.qtyFixed ?? 1,
          quantity_question_id: a?.qtyQuestion ? (byKey.get(a.qtyQuestion) ?? null) : null,
        });
      }
    }

    for (const r of rules) {
      const questionId = byKey.get(r.question);
      const conditionId = byKey.get(r.when);
      if (!questionId || !conditionId) continue;
      await insertRow(db, "quote_rules", {
        org_id: orgId,
        template_id: templateId,
        question_id: questionId,
        condition_question_id: conditionId,
        operator: r.op,
        value: r.value ?? null,
        action: r.action ?? "SHOW",
        active: true,
      });
    }
  };

  // INSTALAÇÃO por capacidade
  let sort = 0;
  for (const cap of capacities) {
    const templateId = await insertRow(db, "quote_templates", {
      org_id: orgId,
      service_kind: "INSTALLATION",
      equipment_type: "SPLIT",
      capacity_btu: cap.btu,
      name: `Split ${cap.label}`,
      subtitle: `Instalação de ar-condicionado Split ${cap.label}`,
      base_service_id: serviceIds.get(cap.service) ?? null,
      pipe_kit_id: kitIds.get(cap.kit) ?? null,
      sort_order: sort++,
      active: true,
    });
    const { questions, rules } = installQuestions(cap.kit);
    await insertQuestions(templateId, questions, rules);
  }

  // INSTALAÇÃO — outra capacidade
  const customInstall = await insertRow(db, "quote_templates", {
    org_id: orgId,
    service_kind: "INSTALLATION",
    equipment_type: "SPLIT",
    capacity_btu: null,
    name: "Outra capacidade",
    subtitle: "Instalação de ar-condicionado Split — capacidade personalizada",
    base_service_id: serviceIds.get("Instalação de ar-condicionado (capacidade personalizada)") ?? null,
    pipe_kit_id: kitIds.get("Kit tubulação personalizado") ?? null,
    sort_order: sort++,
    active: true,
  });
  {
    const { questions, rules } = installQuestions("Kit tubulação personalizado");
    await insertQuestions(customInstall, questions, rules);
  }

  // HIGIENIZAÇÃO
  sort = 0;
  for (const cap of cleaningCaps) {
    const templateId = await insertRow(db, "quote_templates", {
      org_id: orgId,
      service_kind: "CLEANING",
      equipment_type: "SPLIT",
      capacity_btu: cap.btu,
      name: `Split ${cap.label}`,
      subtitle: `Higienização de Split ${cap.label}`,
      base_service_id: serviceIds.get(cap.service) ?? null,
      pipe_kit_id: null,
      sort_order: sort++,
      active: true,
    });
    const { questions, rules } = cleaningQuestions();
    await insertQuestions(templateId, questions, rules);
  }
  {
    const templateId = await insertRow(db, "quote_templates", {
      org_id: orgId,
      service_kind: "CLEANING",
      equipment_type: "OUTRO",
      capacity_btu: null,
      name: "Cassete / Piso-teto / Dutado",
      subtitle: "Higienização de outros tipos de equipamento",
      base_service_id: serviceIds.get("Higienização de ar-condicionado (outro equipamento)") ?? null,
      pipe_kit_id: null,
      sort_order: sort++,
      active: true,
    });
    const { questions, rules } = cleaningQuestions();
    await insertQuestions(templateId, questions, rules);
  }

  // MANUTENÇÃO
  {
    const templateId = await insertRow(db, "quote_templates", {
      org_id: orgId,
      service_kind: "MAINTENANCE",
      equipment_type: "SPLIT",
      capacity_btu: null,
      name: "Manutenção corretiva",
      subtitle: "Diagnóstico e manutenção de ar-condicionado",
      base_service_id: serviceIds.get("Diagnóstico técnico") ?? null,
      pipe_kit_id: null,
      sort_order: 0,
      active: true,
    });
    const { questions, rules } = maintenanceQuestions();
    await insertQuestions(templateId, questions, rules);
  }
}
