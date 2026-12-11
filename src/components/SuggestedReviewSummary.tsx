import { reviewAverage, reviewDraftSchema } from "@/lib/market-suggestions";

export function SuggestedReviewSummary({ value }: { value: unknown }) {
  const parsed = reviewDraftSchema.safeParse(value);
  if (!parsed.success)
    return (
      <p role="alert">The attached review could not be displayed. Refresh before moderating.</p>
    );
  const review = parsed.data;
  return (
    <div className="mt-4 space-y-2 rounded-md border border-border p-4">
      <h3 className="font-semibold">Associated review</h3>
      <p className="text-sm">
        Traded {review.trading_date} · {review.product_category} ·{" "}
        {reviewAverage(review).toFixed(1)} out of 5
      </p>
      <p className="text-sm">Would return: {review.would_return}</p>
      <p className="whitespace-pre-wrap break-words text-sm">
        {review.comment || "No written review provided."}
      </p>
    </div>
  );
}
