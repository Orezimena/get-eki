import { useEffect, useRef, useState } from "react";
import { StarPicker } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIMENSIONS, PRODUCT_CATEGORIES, WOULD_RETURN, type DimensionKey } from "@/lib/eki";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { isProfileComplete } from "@/lib/auth-flow";

import { reviewDraftSchema, type ReviewDraft } from "@/lib/market-suggestions";

const today = new Date().toISOString().slice(0, 10);

export function ReviewForm({
  marketName,
  onSubmitReview,
  onBack,
}: {
  marketName: string;
  onSubmitReview: (review: ReviewDraft) => Promise<void>;
  onBack?: () => void;
}) {
  const { user, profile, loading, error: authError } = useAuth();

  const [scores, setScores] = useState<Record<DimensionKey, number>>({
    footfall_quality: 0,
    crowd_spend_power: 0,
    organiser_communication: 0,
    stall_fee_vs_return: 0,
    setup_logistics: 0,
  });
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("");
  const [wouldReturn, setWouldReturn] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (profile?.product_category) setCategory(profile.product_category);
  }, [profile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked.current || loading || authError || !user || !isProfileComplete(profile)) return;
    const parsed = reviewDraftSchema.safeParse({
      trading_date: date,
      product_category: category,
      would_return: wouldReturn,
      comment: comment.trim() || null,
      ...scores,
    });
    if (!parsed.success) {
      setFailure(parsed.error.issues[0].message);
      return;
    }
    locked.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await onSubmitReview(parsed.data);
    } catch (cause) {
      if (mounted.current)
        setFailure(
          cause instanceof Error
            ? cause.message
            : "Could not confirm submission. Please check My Contributions before retrying.",
        );
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Leave a review</h1>
      <p className="mt-1 text-muted-foreground">
        Your review is published anonymously once it's been checked.
      </p>

      <form onSubmit={submit} aria-busy={busy} className="eki-panel mt-6 p-6 sm:p-8">
        <fieldset disabled={busy} className="space-y-6">
          <div className="space-y-1.5">
            <Label htmlFor="market">Market</Label>
            <Input id="market" value={marketName} readOnly disabled />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="date">Date traded</Label>
              <Input
                id="date"
                type="date"
                max={today}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Product category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-6">
            {DIMENSIONS.map((d) => (
              <div key={d.key} className="flex flex-wrap items-center justify-between gap-2">
                <Label>{d.label}</Label>
                <StarPicker
                  name={d.label}
                  value={scores[d.key]}
                  onChange={(v) => setScores((p) => ({ ...p, [d.key]: v }))}
                />
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-border pt-6">
            <Label>Would you return?</Label>
            <div className="flex gap-2">
              {WOULD_RETURN.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={wouldReturn === w}
                  onClick={() => setWouldReturn(w)}
                  className={cn(
                    "flex-1 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors",
                    wouldReturn === w
                      ? "border-mint bg-mint text-mint-foreground"
                      : "border-border hover:border-mint",
                  )}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="comment">Comment (optional)</Label>
            <Textarea
              id="comment"
              rows={5}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="What should other traders know before they book?"
            />
            <p className="text-right text-xs text-muted-foreground">{comment.length}/500</p>
          </div>

          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          {onBack && (
            <Button type="button" variant="outline" onClick={onBack}>
              Back to market details
            </Button>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Submitting…" : "Submit review"}
          </Button>
        </fieldset>
      </form>
    </div>
  );
}
