import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { TraderAccess } from "@/components/TraderAccess";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { DIMENSIONS } from "@/lib/eki";
import {
  suggestionsQuery,
  suggestionReviewRows,
  suggestionStatus,
  type Suggestion,
} from "@/lib/market-suggestions";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { UseQueryResult } from "@tanstack/react-query";
import type { MyReview } from "@/lib/my-reviews";
import { myReviewsQuery } from "@/lib/my-reviews";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/my-reviews")({
  head: () => ({
    meta: [{ title: "My Contributions — Eki" }, { name: "robots", content: "noindex" }],
  }),
  component: ContributionsPage,
});

export function ContributionsPage() {
  return (
    <TraderAccess returnTo="/my-reviews" requireProfile={false}>
      <ContributionTabs />
    </TraderAccess>
  );
}

function ContributionTabs() {
  const { user } = useAuth();
  const suggestions = useQuery(suggestionsQuery(supabase, user!.id));
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-extrabold">My Contributions</h1>
      <Tabs defaultValue="reviews" className="mt-5">
        <TabsList aria-label="My Contributions">
          <TabsTrigger value="reviews">My Reviews</TabsTrigger>
          <TabsTrigger value="suggestions">Suggested Markets</TabsTrigger>
        </TabsList>
        <TabsContent value="reviews">
          <MyReviews suggestions={suggestions} />
        </TabsContent>
        <TabsContent value="suggestions">
          <SuggestedMarkets suggestions={suggestions} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
export function SuggestedMarkets({
  suggestions,
}: {
  suggestions: Pick<
    UseQueryResult<Suggestion[]>,
    "data" | "isPending" | "isError" | "isFetching" | "refetch"
  >;
}) {
  if (suggestions.isPending)
    return (
      <p role="status" className="mt-5">
        Loading your suggested markets…
      </p>
    );
  if (suggestions.isError)
    return (
      <div className="eki-panel mt-5 p-5">
        <p role="alert">Could not load your suggested markets.</p>
        <Button disabled={suggestions.isFetching} onClick={() => void suggestions.refetch()}>
          Try again
        </Button>
      </div>
    );
  if (!suggestions.data?.length)
    return (
      <div className="eki-panel mt-5 p-5">
        <p>You haven’t suggested any markets yet.</p>
        <Link to="/suggest-market" className="mt-3 inline-block text-primary underline">
          Suggest a market
        </Link>
      </div>
    );
  return (
    <ul className="mt-5 space-y-4" aria-label="Your suggested markets">
      {suggestions.data.map((s) => (
        <li key={s.id} className="eki-panel space-y-3 p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="break-words text-xl font-bold">{s.name}</h2>
            <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">
              {suggestionStatus(s.status)}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {s.organiser} · {s.city}
            {s.event_date ? ` · ${s.event_date}` : ""}
          </p>
          <p className="text-sm">
            {
              {
                pending: "Your suggestion is waiting for an administrator to check it.",
                approved: "Your suggested market is now published.",
                rejected:
                  "This market suggestion was not approved. Any attached review has also been rejected.",
                linked:
                  "This market was already listed. Your review keeps its own moderation status.",
              }[s.status]
            }
          </p>
          {s.review && (
            <p className="text-sm">
              Review: {statusLabels[s.reviews?.status ?? s.review_status ?? "pending"] ?? "Pending"}
            </p>
          )}
          {s.markets && (
            <Link
              to="/markets/$slug"
              params={{ slug: s.markets.slug }}
              className="inline-block text-primary underline"
            >
              View market
            </Link>
          )}
          {s.review_id && s.markets && s.reviews?.status === "approved" && (
            <Link
              to="/markets/$slug"
              params={{ slug: s.markets.slug }}
              hash={`review-${s.review_id}`}
              className="ml-4 inline-block text-primary underline"
            >
              View published review
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

const statusLabels: Record<string, string> = {
  pending: "Pending",
  approved: "Published",
  rejected: "Rejected",
};
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/London",
});

function MyReviews({ suggestions }: { suggestions: UseQueryResult<Suggestion[]> }) {
  const { user } = useAuth();
  // Mounted only after authentication is ready; identity changes remount this
  // component. No placeholder data can carry another account's history over.
  const reviews = useQuery(myReviewsQuery(supabase, user!.id));
  const entries: (Omit<MyReview, "markets"> & {
    markets: MyReview["markets"] | null;
    suggestedMarketName?: string;
  })[] = [...(reviews.data ?? []), ...suggestionReviewRows(suggestions.data ?? [])].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
  );
  return (
    <div>
      <h2 className="sr-only">My Reviews</h2>
      <p className="mt-2 text-muted-foreground">Your submissions and their moderation status.</p>
      {reviews.isPending || suggestions.isPending ? (
        <p className="mt-6" role="status">
          Loading your reviews…
        </p>
      ) : reviews.isError || suggestions.isError ? (
        <div className="eki-panel mt-6 p-6">
          <p role="alert">We couldn’t load your reviews. Please try again.</p>
          <Button
            className="mt-4"
            onClick={() => {
              void reviews.refetch();
              void suggestions.refetch();
            }}
            disabled={reviews.isFetching || suggestions.isFetching}
          >
            {reviews.isFetching ? "Trying again…" : "Try again"}
          </Button>
        </div>
      ) : entries.length === 0 ? (
        <div className="eki-panel mt-6 p-6">
          <p>You haven’t submitted any reviews yet.</p>
          <Link to="/markets" className="mt-3 inline-block text-primary underline">
            Browse markets
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-5" aria-label="Your submitted reviews">
          {entries.map((review) => {
            const rating =
              DIMENSIONS.reduce((sum, dimension) => sum + review[dimension.key], 0) /
              DIMENSIONS.length;
            return (
              <li key={review.id} className="eki-panel min-w-0 p-5 sm:p-6">
                <article>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="break-words text-xl font-bold">
                      {review.markets ? (
                        <Link
                          to="/markets/$slug"
                          params={{ slug: review.markets.slug }}
                          className="text-primary underline"
                        >
                          {review.markets.name}
                        </Link>
                      ) : (
                        (review.suggestedMarketName ?? "Market unavailable")
                      )}
                    </h2>
                    <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">
                      {statusLabels[review.status] ?? "Status unavailable"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Submitted{" "}
                    <time dateTime={review.created_at}>
                      {dateFormat.format(new Date(review.created_at))}
                    </time>
                  </p>
                  <p className="mt-3 font-semibold">Overall rating: {rating.toFixed(1)} out of 5</p>
                  <p className="mt-3 whitespace-pre-wrap break-words">
                    {review.comment || "No written review provided."}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
