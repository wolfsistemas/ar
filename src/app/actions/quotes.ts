"use server";

import { revalidatePath } from "next/cache";
import {
  createQuote,
  deleteQuote,
  duplicateQuote,
  updateQuote,
  updateQuoteStatus,
  validateQuoteInput,
  type QuoteInput,
} from "@/lib/quotes";
import type { QuoteStatus } from "@/lib/types";

export type ActionResult =
  | { ok: true; id: string; number?: number }
  | { ok: false; error: string };

export async function saveQuoteAction(input: QuoteInput): Promise<ActionResult> {
  try {
    const errors = validateQuoteInput(input);
    if (errors.length) return { ok: false, error: errors[0] };
    const { id, number } = await createQuote(input);
    revalidatePath("/");
    revalidatePath("/orcamentos");
    return { ok: true, id, number };
  } catch (error) {
    console.error("saveQuoteAction", error);
    return { ok: false, error: "Não foi possível salvar o orçamento. Verifique os dados e tente novamente." };
  }
}

export async function updateQuoteAction(id: string, input: QuoteInput): Promise<ActionResult> {
  try {
    const errors = validateQuoteInput(input);
    if (errors.length) return { ok: false, error: errors[0] };
    await updateQuote(id, input);
    revalidatePath("/");
    revalidatePath("/orcamentos");
    revalidatePath(`/orcamentos/${id}`);
    return { ok: true, id };
  } catch (error) {
    console.error("updateQuoteAction", error);
    return { ok: false, error: "Não foi possível salvar as alterações." };
  }
}

export async function setQuoteStatusAction(id: string, status: QuoteStatus): Promise<ActionResult> {
  try {
    await updateQuoteStatus(id, status);
    revalidatePath("/orcamentos");
    revalidatePath(`/orcamentos/${id}`);
    return { ok: true, id };
  } catch (error) {
    console.error("setQuoteStatusAction", error);
    return { ok: false, error: "Não foi possível alterar o status." };
  }
}

export async function duplicateQuoteAction(id: string): Promise<ActionResult> {
  try {
    const { id: newId, number } = await duplicateQuote(id);
    revalidatePath("/orcamentos");
    return { ok: true, id: newId, number };
  } catch (error) {
    console.error("duplicateQuoteAction", error);
    return { ok: false, error: "Não foi possível duplicar o orçamento." };
  }
}

export async function deleteQuoteAction(id: string): Promise<ActionResult> {
  try {
    await deleteQuote(id);
    revalidatePath("/");
    revalidatePath("/orcamentos");
    return { ok: true, id };
  } catch (error) {
    console.error("deleteQuoteAction", error);
    return { ok: false, error: "Não foi possível excluir o orçamento." };
  }
}
