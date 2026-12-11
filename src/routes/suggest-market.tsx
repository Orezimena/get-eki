import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TraderAccess } from "@/components/TraderAccess";
import { ReviewForm } from "@/components/ReviewForm";
import { MarketRecurrenceHelp } from "@/components/MarketRecurrenceHelp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REGIONS } from "@/lib/eki";
import {
  createSuggestionSubmitter,
  emptySuggestion,
  suggestionSchema,
  type ReviewDraft,
} from "@/lib/market-suggestions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/suggest-market")({
  head: () => ({
    meta: [{ title: "Suggest a market — Eki" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <TraderAccess returnTo="/suggest-market">
      <SuggestionWizard />
    </TraderAccess>
  ),
});
export function SuggestionWizard() {
  const [draft, setDraft] = useState({ ...emptySuggestion });
  const [step, setStep] = useState<"details" | "review">("details");
  const [submit] = useState(() => createSuggestionSubmitter(supabase, crypto.randomUUID()));
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function valid() {
    const result = suggestionSchema.safeParse(draft);
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      setFailure("Please check the highlighted fields.");
      return false;
    }
    setErrors({});
    setFailure(null);
    return true;
  }
  async function send(review: ReviewDraft | null) {
    if (lock.current) return;
    if (!valid()) throw new Error("Check the market details before submitting.");
    lock.current = true;
    setBusy(true);
    try {
      await submit(draft, review);
      void client.invalidateQueries({ queryKey: ["market_suggestions"] });
      if (mounted.current) setSubmitted(true);
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Could not confirm submission. Check My Contributions before trying again.";
      if (mounted.current) setFailure(message);
      throw new Error(message);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function field(
    key: "name" | "organiser" | "city" | "location" | "postcode" | "type",
    label: string,
    required = false,
  ) {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={`suggestion-${key}`}>
          {label} ({required ? "required" : "optional"})
        </Label>
        <Input
          id={`suggestion-${key}`}
          name={key}
          required={required}
          maxLength={key === "location" ? 300 : key === "postcode" ? 30 : key === "type" ? 80 : 160}
          value={draft[key]}
          onChange={(e) => {
            setDraft((old) => ({ ...old, [key]: e.target.value }));
            setErrors({});
            setFailure(null);
          }}
          aria-invalid={!!errors[key]}
          aria-describedby={errors[key] ? `suggestion-${key}-error` : undefined}
        />
        {errors[key] && (
          <p id={`suggestion-${key}-error`} className="text-sm text-destructive">
            {errors[key]}
          </p>
        )}
      </div>
    );
  }
  if (submitted)
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-3xl font-bold">Thanks for your contribution</h1>
        <p role="status" className="mt-4">
          Your submission has been received. Markets and reviews are checked before publication.
        </p>
        <Link to="/my-contributions" className="mt-5 inline-block text-primary underline">
          View My Contributions
        </Link>
      </div>
    );
  return (
    <>
      <div hidden={step !== "details"} className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-3xl font-extrabold">Suggest a market</h1>
        <p className="mt-2 text-muted-foreground">
          Help other traders discover a market. You can add a review straight away.
        </p>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && valid()) setStep("review");
          }}
          aria-busy={busy}
          className="eki-panel mt-6 p-6"
        >
          <fieldset disabled={busy} className="space-y-5">
            {field("name", "Market name", true)}
            {field("organiser", "Organiser name", true)}
            {field("city", "City or town", true)}
            {field("location", "Venue or location")}
            <div className="space-y-1.5">
              <Label htmlFor="suggestion-region">Region (optional)</Label>
              <select
                id="suggestion-region"
                value={draft.region}
                className="h-10 w-full rounded-md border border-input bg-background px-3"
                onChange={(e) => setDraft((old) => ({ ...old, region: e.target.value }))}
              >
                <option value="">Not sure</option>
                {REGIONS.map((region) => (
                  <option key={region}>{region}</option>
                ))}
              </select>
            </div>
            {field("postcode", "Postcode")}
            {field("type", "Market type")}
            <fieldset>
              <legend className="flex items-center text-sm font-medium">
                Recurring or one-off? (optional)
                <MarketRecurrenceHelp />
              </legend>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    ["", "Not sure"],
                    ["recurring", "Recurring"],
                    ["one_off", "One-off"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="recurrence"
                      value={value}
                      checked={draft.recurrence === value}
                      onChange={() =>
                        setDraft((old) => ({
                          ...old,
                          recurrence: value,
                          event_date: value === "one_off" ? old.event_date : "",
                        }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {draft.recurrence === "one_off" && (
              <div className="space-y-1.5">
                <Label htmlFor="suggestion-event-date">Event date (optional)</Label>
                <Input
                  id="suggestion-event-date"
                  type="date"
                  value={draft.event_date}
                  onChange={(e) => setDraft((old) => ({ ...old, event_date: e.target.value }))}
                  aria-invalid={!!errors.event_date}
                />
                {errors.event_date && <p role="alert">{errors.event_date}</p>}
              </div>
            )}
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Continue to review</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (valid()) void send(null).catch(() => {});
                }}
              >
                {busy ? "Submitting…" : "Suggest market only"}
              </Button>
            </div>
          </fieldset>
        </form>
      </div>
      <div hidden={step !== "review"}>
        <ReviewForm
          marketName={draft.name.trim()}
          onSubmitReview={send}
          onBack={() => setStep("details")}
        />
      </div>
    </>
  );
}
