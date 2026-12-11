import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ReviewForm as SharedReviewForm } from "@/components/ReviewForm";
import { useMarkets } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { TraderAccess } from "@/components/TraderAccess";
import { isProfileComplete } from "@/lib/auth-flow";

export const Route = createFileRoute("/markets/$slug/review")({
  head: () => ({
    meta: [
      { title: "Leave a review — Eki" },
      {
        name: "description",
        content: "Rate a UK popup market anonymously across five trading dimensions.",
      },
      { property: "og:title", content: "Leave a review — Eki" },
      { property: "og:description", content: "Rate a UK popup market anonymously." },
    ],
  }),
  component: ReviewPage,
});

function ReviewPage() {
  const { slug } = Route.useParams();
  return (
    <TraderAccess returnTo={`/markets/${slug}/review`}>
      <ReviewForm />
    </TraderAccess>
  );
}

function ReviewForm() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { data: markets, isPending, isError } = useMarkets();
  const market = markets?.find((m) => m.slug === slug);
  if (isPending)
    return (
      <p role="status" className="p-8">
        Loading market…
      </p>
    );
  if (isError || !market)
    return (
      <p role="alert" className="p-8">
        We couldn't load this market. Return to the directory and try again.
      </p>
    );
  return (
    <SharedReviewForm
      marketName={market.name}
      onSubmitReview={async (review) => {
        if (!user || !isProfileComplete(profile))
          throw new Error("Complete your profile before submitting.");
        const { error } = await supabase.from("reviews").insert({
          ...review,
          market_id: market.id,
          user_id: user.id,
          trading_region: profile.trading_region,
          status: "pending",
        });
        if (error)
          throw new Error(
            "Could not confirm submission. Check My Contributions before trying again.",
          );
        await navigate({ to: "/review-submitted" });
      }}
    />
  );
}
