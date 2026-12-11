import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Market, Review, PublicReview } from "./eki";

export const marketsQuery = {
  queryKey: ["markets"],
  queryFn: async (): Promise<Market[]> => {
    const { data, error } = await supabase.from("markets").select("*").order("name");
    if (error) throw error;
    return data;
  },
};

export const approvedReviewsQuery = {
  queryKey: ["reviews", "approved"],
  queryFn: async (): Promise<PublicReview[]> => {
    const { data, error } = await supabase
      .from("public_reviews")
      .select(
        "id,market_id,trading_date,product_category,trading_region,footfall_quality,crowd_spend_power,organiser_communication,stall_fee_vs_return,setup_logistics,would_return,comment,helpful_count,status",
      );
    if (error) throw error;
    return data;
  },
};

export function useMarkets() {
  return useQuery(marketsQuery);
}

export function useApprovedReviews() {
  return useQuery(approvedReviewsQuery);
}

export function usePendingReviews(enabled: boolean) {
  return useQuery({
    queryKey: ["reviews", "pending"],
    enabled,
    queryFn: async (): Promise<Review[]> => {
      const { data, error } = await supabase
        .from("reviews")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useMyVotes(userId: string | undefined) {
  return useQuery({
    queryKey: ["review_votes", userId],
    enabled: !!userId,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("review_votes")
        .select("review_id")
        .eq("user_id", userId!);
      if (error) throw error;
      return data.map((v) => v.review_id);
    },
  });
}
