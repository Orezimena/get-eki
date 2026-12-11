import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useMarkets } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import {
  createSuggestionModerator,
  suggestionsQuery,
  suggestionMarketDraft,
  type Suggestion,
  type ReviewDecisionStatus,
  type SuggestionDecision,
} from "@/lib/market-suggestions";
import type { MarketDraft } from "@/lib/market-creation";
import { MarketForm } from "./MarketForm";
import { SuggestedReviewSummary } from "./SuggestedReviewSummary";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "./ui/alert-dialog";

export function PendingMarkets() {
  const { user, isAdmin } = useAuth();
  const query = useQuery({
    ...suggestionsQuery(supabase, user?.id ?? "", true),
    enabled: !!user && isAdmin,
  });
  return (
    <section className="mt-8" aria-labelledby="pending-markets-heading">
      <h2 id="pending-markets-heading" className="text-2xl font-bold">
        Pending Markets
      </h2>
      {query.isPending ? (
        <p role="status" className="mt-4">
          Loading suggested markets…
        </p>
      ) : query.isError ? (
        <div role="alert" className="eki-panel mt-4 p-5">
          <p>Could not load pending markets.</p>
          <Button className="mt-3" disabled={query.isFetching} onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.data.length === 0 ? (
        <p className="mt-3 text-muted-foreground">No pending market suggestions.</p>
      ) : (
        <div className="mt-4 space-y-5">
          {query.data.map((s) => (
            <SuggestionDecisionCard key={`${user?.id}:${s.id}`} suggestion={s} />
          ))}
        </div>
      )}
    </section>
  );
}
export function SuggestionDecisionCard({ suggestion: s }: { suggestion: Suggestion }) {
  const client = useQueryClient();
  const markets = useMarkets();
  const [decide] = useState(() => createSuggestionModerator(supabase));
  const [reviewStatus, setReviewStatus] = useState<ReviewDecisionStatus>("pending");
  const [target, setTarget] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [failure, setFailure] = useState<string | null>(null);
  async function run(action: SuggestionDecision, fields: MarketDraft | null = null) {
    if (lock.current) throw new Error("A decision is already in progress.");
    lock.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const result = await decide(
        s.id,
        action,
        action === "reject" ? "rejected" : reviewStatus,
        fields,
        action === "link" ? Number(target) : null,
      );
      if (!mounted.current) return result;
      toast.success(
        action === "reject"
          ? "Market and associated review rejected"
          : action === "link"
            ? "Suggestion linked to the existing market"
            : "Market approved",
      );
      void client.invalidateQueries({ queryKey: ["market_suggestions"] });
      void client.invalidateQueries({ queryKey: ["markets"] });
      void client.invalidateQueries({ queryKey: ["reviews"] });
      return result;
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Could not confirm the decision. Refresh the queue.";
      if (mounted.current) setFailure(message);
      throw new Error(message);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <article className="eki-panel p-5">
      <h3 className="break-words text-xl font-bold">{s.name}</h3>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {[
          ["Organiser", s.organiser],
          ["City or town", s.city],
          ["Location", s.location],
          ["Region", s.region],
          ["Postcode", s.postcode],
          ["Type", s.type],
          [
            "Schedule",
            s.recurrence === "one_off"
              ? "One-off"
              : s.recurrence === "recurring"
                ? "Recurring"
                : null,
          ],
          ["Event date", s.event_date],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="break-words">{value || "Not supplied"}</dd>
          </div>
        ))}
      </dl>
      {s.review && <SuggestedReviewSummary value={s.review} />}
      <fieldset disabled={busy} className="mt-5 space-y-4">
        {s.review && (
          <div className="space-y-1.5">
            <Label htmlFor={`review-decision-${s.id}`}>
              Review decision when approving or linking
            </Label>
            <select
              id={`review-decision-${s.id}`}
              value={reviewStatus}
              onChange={(event) => setReviewStatus(event.target.value as ReviewDecisionStatus)}
              className="h-10 w-full rounded-md border bg-background px-3"
            >
              <option value="pending">Leave review pending</option>
              <option value="approved">Publish review</option>
              <option value="rejected">Reject review</option>
            </select>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditing((value) => !value)}>
            {editing ? "Hide market editor" : "Edit details and approve market"}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">Reject market</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reject this market suggestion?</AlertDialogTitle>
                <AlertDialogDescription>
                  The suggestion and any attached review will remain stored as rejected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void run("reject").catch(() => {})}>
                  Reject market and review
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <div className="space-y-2 border-t pt-4">
          <Label htmlFor={`link-market-${s.id}`}>Already listed? Link to an existing market</Label>
          <select
            id={`link-market-${s.id}`}
            value={target}
            disabled={markets.isPending || markets.isError}
            onChange={(event) => setTarget(event.target.value)}
            className="h-10 w-full rounded-md border bg-background px-3"
          >
            <option value="">Choose an existing market</option>
            {markets.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.city}
                {m.event_date ? ` · ${m.event_date}` : ""}
              </option>
            ))}
          </select>
          {markets.isError && (
            <p role="alert">
              Could not load existing markets.{" "}
              <button type="button" className="underline" onClick={() => void markets.refetch()}>
                Try again
              </button>
            </p>
          )}
          <Button
            variant="outline"
            disabled={!target || markets.isError || markets.isPending}
            onClick={() => void run("link").catch(() => {})}
          >
            Link suggestion
          </Button>
        </div>
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        {busy && <p role="status">Saving decision…</p>}
        {editing && (
          <MarketForm
            initialValues={suggestionMarketDraft(s)}
            title="Complete market details"
            submitLabel={
              s.review && reviewStatus === "approved"
                ? "Approve market and review"
                : "Approve market"
            }
            onSave={async (fields) => {
              const result = await run("publish", fields);
              return { id: result.market_id!, slug: fields.slug };
            }}
          />
        )}
      </fieldset>
    </article>
  );
}
