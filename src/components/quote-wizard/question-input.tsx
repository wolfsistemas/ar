"use client";

import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { numericAnswer } from "@/lib/engine";
import { parseQuantity } from "@/lib/money";
import type { AnswerValue, CatalogProduct, CatalogService, Question } from "@/lib/types";
import { UNIT_LABEL } from "@/lib/types";

function ChoiceButton({
  active,
  onClick,
  children,
  emphasis,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  emphasis?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-center text-sm font-medium transition-all",
        active
          ? "border-brand-600 bg-brand-700 text-white shadow-sm"
          : "border-slate-200 bg-white text-ink-800 hover:border-brand-300 hover:bg-brand-50/40",
        emphasis && !active && "min-h-16",
      )}
    >
      {children}
    </button>
  );
}

function NumberQuestion({
  question,
  answer,
  onChange,
}: {
  question: Question;
  answer: AnswerValue;
  onChange: (value: AnswerValue) => void;
}) {
  const parsed = numericAnswer(answer);
  const [text, setText] = useState(parsed ? String(parsed.value).replace(".", ",") : "");
  const unit = parsed?.unit ?? question.unitOptions?.[0] ?? question.unit ?? "";

  useEffect(() => {
    if (!parsed) setText("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer === null || answer === undefined]);

  const commit = (nextText: string) => {
    setText(nextText);
    const value = parseQuantity(nextText);
    onChange(question.unitOptions?.length ? { value, unit } : value);
  };

  const step = Number(question.step) || 1;
  const bump = (delta: number) => {
    const current = parseQuantity(text) || 0;
    const next = Math.max(0, Number((current + delta).toFixed(3)));
    commit(String(next).replace(".", ","));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => bump(-step)}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-ink-700 hover:bg-slate-50"
          aria-label="Diminuir"
        >
          <Minus size={18} />
        </button>
        <div className="relative flex-1">
          <input
            inputMode="decimal"
            value={text}
            onChange={(event) => commit(event.target.value)}
            placeholder="0"
            className="h-14 w-full rounded-xl border border-slate-200 bg-white px-3 text-center text-xl font-semibold tabular text-ink-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
            {UNIT_LABEL[unit] ?? unit}
          </span>
        </div>
        <button
          type="button"
          onClick={() => bump(step)}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-ink-700 hover:bg-slate-50"
          aria-label="Aumentar"
        >
          <Plus size={18} />
        </button>
      </div>

      {question.quickValues?.length ? (
        <div className="flex flex-wrap gap-2">
          {question.quickValues.map((value) => {
            const active = parseQuantity(text) === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => commit(String(value).replace(".", ","))}
                className={cn(
                  "h-10 rounded-full border px-4 text-sm font-semibold tabular transition-colors",
                  active
                    ? "border-brand-600 bg-brand-700 text-white"
                    : "border-slate-200 bg-white text-ink-700 hover:border-brand-300",
                )}
              >
                {String(value).replace(".", ",")} {UNIT_LABEL[unit] ?? unit ?? ""}
              </button>
            );
          })}
        </div>
      ) : null}

      {question.unitOptions?.length ? (
        <div className="flex gap-2">
          {question.unitOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange({ value: parseQuantity(text), unit: option })}
              className={cn(
                "h-9 rounded-lg border px-4 text-xs font-semibold uppercase tracking-wide",
                unit === option
                  ? "border-brand-600 bg-brand-50 text-brand-800"
                  : "border-slate-200 bg-white text-slate-600",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProductPicker({
  question,
  answer,
  products,
  services,
  onChange,
}: {
  question: Question;
  answer: AnswerValue;
  products: CatalogProduct[];
  services: CatalogService[];
  onChange: (value: AnswerValue) => void;
}) {
  const [term, setTerm] = useState("");
  const isService = question.type === "SERVICE";
  const list = isService ? services : products;
  const multiple = question.type === "PRODUCT";
  const selected = Array.isArray(answer) ? answer : typeof answer === "string" ? [answer] : [];

  const filtered = useMemo(() => {
    const normalized = term.trim().toLowerCase();
    if (!normalized) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(normalized) ||
        (item.categoryName ?? "").toLowerCase().includes(normalized),
    );
  }, [list, term]);

  const toggle = (id: string) => {
    if (!multiple) {
      onChange(id);
      return;
    }
    onChange(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Pesquisar no cadastro…"
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-500">
            Nenhum item encontrado. Cadastre no painel administrativo.
          </p>
        ) : (
          filtered.map((item) => {
            const active = selected.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggle(item.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                  active ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white hover:bg-slate-50",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink-900">{item.name}</span>
                  {item.categoryName ? (
                    <span className="block text-[11px] text-slate-500">{item.categoryName}</span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs font-semibold tabular text-slate-600">
                  {item.priceCents > 0
                    ? (item.priceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                    : "sem preço"}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function QuestionInput({
  question,
  answer,
  products,
  services,
  onChange,
}: {
  question: Question;
  answer: AnswerValue;
  products: CatalogProduct[];
  services: CatalogService[];
  onChange: (value: AnswerValue) => void;
}) {
  if (question.type === "BOOLEAN") {
    return (
      <div className="grid grid-cols-2 gap-3">
        <ChoiceButton active={answer === false} onClick={() => onChange(false)} emphasis>
          Não
        </ChoiceButton>
        <ChoiceButton active={answer === true} onClick={() => onChange(true)} emphasis>
          Sim
        </ChoiceButton>
      </div>
    );
  }

  if (question.type === "SINGLE") {
    return (
      <div className={cn("grid gap-2.5", question.options.length > 4 ? "grid-cols-2" : "grid-cols-1")}>
        {question.options
          .filter((option) => option.active)
          .map((option) => (
            <ChoiceButton
              key={option.id}
              active={answer === option.value}
              onClick={() => onChange(option.value)}
            >
              <span className="truncate">{option.label}</span>
            </ChoiceButton>
          ))}
      </div>
    );
  }

  if (question.type === "MULTIPLE") {
    const selected = Array.isArray(answer) ? answer : [];
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {question.options
          .filter((option) => option.active)
          .map((option) => {
            const active = selected.includes(option.value);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() =>
                  onChange(active ? selected.filter((v) => v !== option.value) : [...selected, option.value])
                }
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-sm font-medium transition-colors",
                  active
                    ? "border-brand-500 bg-brand-50 text-brand-900"
                    : "border-slate-200 bg-white text-ink-800 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold",
                    active ? "border-brand-600 bg-brand-700 text-white" : "border-slate-300 bg-white text-transparent",
                  )}
                >
                  ✓
                </span>
                <span className="min-w-0 truncate">{option.label}</span>
              </button>
            );
          })}
      </div>
    );
  }

  if (question.type === "NUMBER" || question.type === "QUANTITY") {
    return <NumberQuestion question={question} answer={answer} onChange={onChange} />;
  }

  if (question.type === "PRODUCT" || question.type === "SERVICE") {
    return (
      <ProductPicker
        question={question}
        answer={answer}
        products={products}
        services={services}
        onChange={onChange}
      />
    );
  }

  return (
    <textarea
      value={typeof answer === "string" ? answer : ""}
      onChange={(event) => onChange(event.target.value)}
      rows={3}
      placeholder="Digite…"
      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
    />
  );
}
