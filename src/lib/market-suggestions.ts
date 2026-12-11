import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { DIMENSIONS, PRODUCT_CATEGORIES, REGIONS, WOULD_RETURN } from "./eki";
import { marketSlug, type MarketDraft } from "./market-creation";

const required = (label: string) => z.string().trim().min(1, `${label} is required.`).max(160);
const optionalDate = z
  .string()
  .refine(
    (value) =>
      value === "" ||
      (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value),
    "Enter a valid date.",
  );
export const suggestionSchema = z
  .object({
    name: required("Market name"),
    organiser: required("Organiser name"),
    city: required("City or town"),
    location: z.string().trim().max(300),
    postcode: z.string().trim().max(30),
    type: z.string().trim().max(80),
    region: z
      .string()
      .refine((value) => value === "" || REGIONS.includes(value), "Choose a region."),
    recurrence: z.enum(["", "recurring", "one_off"]),
    event_date: optionalDate,
  })
  .superRefine((value, ctx) => {
    if (value.recurrence !== "one_off" && value.event_date)
      ctx.addIssue({
        code: "custom",
        path: ["event_date"],
        message: "Event dates apply to one-off markets only.",
      });
  });
export type SuggestionDraft = z.input<typeof suggestionSchema>;
export const emptySuggestion: SuggestionDraft = {
  name: "",
  organiser: "",
  city: "",
  location: "",
  region: "",
  postcode: "",
  type: "",
  recurrence: "",
  event_date: "",
};
const score = z.number().int().min(1).max(5);
export const reviewDraftSchema = z
  .object({
    trading_date: optionalDate.refine(
      (value) => !!value && value <= new Date().toISOString().slice(0, 10),
      "Pick a valid date in the past or today.",
    ),
    product_category: z
      .string()
      .refine((value) => PRODUCT_CATEGORIES.includes(value), "Pick your product category."),
    would_return: z
      .string()
      .refine(
        (value) => WOULD_RETURN.includes(value as (typeof WOULD_RETURN)[number]),
        "Tell us whether you'd return.",
      ),
    comment: z.string().trim().max(500).nullable(),
    footfall_quality: score,
    crowd_spend_power: score,
    organiser_communication: score,
    stall_fee_vs_return: score,
    setup_logistics: score,
  })
  .strict();
export type ReviewDraft = z.infer<typeof reviewDraftSchema>;
export const suggestionStatus = (status: string) =>
  ({ pending: "Pending", approved: "Published", rejected: "Rejected", linked: "Already listed" })[
    status
  ] ?? "Status unavailable";
const json = (value: unknown): Json => JSON.parse(JSON.stringify(value));
const rpcMessage = (error: { code?: string; message?: string } | null) =>
  error?.code === "P0001" && error.message
    ? error.message
    : error?.code === "23505"
      ? "A matching submission or market already exists. Check My Contributions or the directory."
      : "We couldn't confirm the submission. Check My Contributions before trying again.";
const receiptSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending", "approved", "rejected", "linked"]),
});
export function createSuggestionSubmitter(
  client: Pick<SupabaseClient<Database>, "rpc">,
  requestId: string,
) {
  let pending = false;
  return async (draft: SuggestionDraft, review: ReviewDraft | null) => {
    if (pending) throw new Error("A submission is already in progress.");
    const market = suggestionSchema.parse(draft);
    const checkedReview = review === null ? null : reviewDraftSchema.parse(review);
    pending = true;
    try {
      const { data, error } = await client.rpc("submit_market_suggestion", {
        p_request_id: requestId,
        p_market: json(market),
        p_review: json(checkedReview),
      });
      if (error) throw new Error(rpcMessage(error));
      const result = receiptSchema.safeParse(data);
      if (!result.success) throw new Error(rpcMessage(null));
      return result.data;
    } finally {
      pending = false;
    }
  };
}
export type SuggestionDecision = "publish" | "reject" | "link";
export type ReviewDecisionStatus = "pending" | "approved" | "rejected";
export function createSuggestionModerator(client: Pick<SupabaseClient<Database>, "rpc">) {
  let pending = false;
  return async (
    id: string,
    action: SuggestionDecision,
    reviewStatus: ReviewDecisionStatus,
    market: MarketDraft | null = null,
    target: number | null = null,
  ) => {
    if (pending) throw new Error("A decision is already in progress.");
    pending = true;
    try {
      const { data, error } = await client.rpc("moderate_market_suggestion", {
        p_id: id,
        p_action: action,
        p_review_status: reviewStatus,
        p_market: json(market),
        p_target_market_id: target,
      });
      if (error)
        throw new Error(
          error.code === "P0001"
            ? error.message
            : "Could not confirm the decision. Refresh before trying again.",
        );
      const result = receiptSchema
        .extend({ market_id: z.number().int().nullable(), review_id: z.string().uuid().nullable() })
        .safeParse(data);
      if (
        !result.success ||
        result.data.id !== id ||
        result.data.status !==
          { publish: "approved", reject: "rejected", link: "linked" }[action] ||
        (action !== "reject" && result.data.market_id === null)
      )
        throw new Error("Could not confirm the decision. Refresh the queue.");
      return result.data;
    } finally {
      pending = false;
    }
  };
}
export function suggestionsQuery(
  client: Pick<SupabaseClient<Database>, "from">,
  userId: string,
  admin = false,
) {
  return {
    queryKey: ["market_suggestions", admin ? "pending" : "mine", userId] as const,
    enabled: !!userId,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      if (!userId) throw new Error("Sign in to view contributions.");
      let query = client
        .from("market_suggestions")
        .select(
          "id,name,organiser,city,location,region,postcode,type,recurrence,event_date,review,review_status,status,market_id,review_id,created_at,markets(name,slug),reviews(status)",
        );
      query = admin ? query.eq("status", "pending") : query.eq("user_id", userId);
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .abortSignal(signal);
      if (error) throw error;
      if (!data) throw new Error("Could not load contributions.");
      return data;
    },
  };
}
export type Suggestion = Awaited<
  ReturnType<ReturnType<typeof suggestionsQuery>["queryFn"]>
>[number];
export function suggestionMarketDraft(s: Suggestion): MarketDraft {
  return {
    name: s.name,
    organiser: s.organiser,
    city: s.city,
    location: s.location ?? "",
    region: s.region ?? "",
    postcode: s.postcode ?? "",
    type: s.type ?? "",
    slug: marketSlug(s.name, s.city) + (s.event_date ? `-${s.event_date}` : ""),
    event_date: s.event_date ?? "",
    frequency:
      s.recurrence === "one_off" ? "One-off" : s.recurrence === "recurring" ? "Recurring" : "",
    description: "",
    hours: "",
    typical_days: "",
    categories_accepted: [],
    stall_fee_min: "",
    stall_fee_max: "",
  };
}
export function suggestionReviewRows(suggestions: Suggestion[]) {
  return suggestions.flatMap((s) => {
    if (s.review_id || !s.review) return [];
    const review = reviewDraftSchema.safeParse(s.review);
    if (!review.success) return [];
    return [
      {
        ...review.data,
        id: s.id,
        status: s.review_status ?? "pending",
        created_at: s.created_at,
        markets: null,
        suggestedMarketName: s.name,
      },
    ];
  });
}
export function reviewAverage(review: ReviewDraft) {
  return DIMENSIONS.reduce((sum, d) => sum + review[d.key], 0) / DIMENSIONS.length;
}
