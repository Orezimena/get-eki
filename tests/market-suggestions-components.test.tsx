import assert from "node:assert/strict";
import test from "node:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { AuthContext, type AuthValue } from "../src/lib/auth";
import { Route as SuggestRoute } from "../src/routes/suggest-market";
import { SuggestedMarkets } from "../src/routes/my-reviews";
import { PendingMarkets, SuggestionDecisionCard } from "../src/components/PendingMarkets";
import { SuggestedReviewSummary } from "../src/components/SuggestedReviewSummary";

const user: AuthValue = {
  user: { id: "11111111-1111-4111-8111-111111111111" } as AuthValue["user"],
  session: null,
  profile: {
    id: "11111111-1111-4111-8111-111111111111",
    email: null,
    created_at: "",
    onboarded: true,
    product_category: "Other",
    trading_region: "London",
  },
  isAdmin: false,
  loading: false,
  error: null,
  refreshProfile: async () => {},
  retry: async () => {},
  saveProfile: async () => {},
  signOut: async () => {},
};
const review = {
  trading_date: "2026-01-01",
  product_category: "Other",
  would_return: "Yes",
  comment: "An attached review",
  footfall_quality: 4,
  crowd_spend_power: 4,
  organiser_communication: 4,
  stall_fee_vs_return: 4,
  setup_logistics: 4,
};
const suggestion = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Private market",
  organiser: "Events",
  city: "Town",
  location: null,
  region: null,
  postcode: null,
  type: null,
  recurrence: "one_off",
  event_date: "2026-01-01",
  status: "pending",
  review,
  review_status: "pending",
  review_id: null,
  market_id: null,
  markets: null,
  reviews: null,
  created_at: "2026-01-01",
};
async function render(children: ReactNode, auth = user, prepare?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false } } });
  client.setQueryData(["markets"], []);
  prepare?.(client);
  const root = createRootRoute({
    component: () => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    ),
  });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const html = renderToStaticMarkup(<RouterProvider router={router} />);
  client.clear();
  return html;
}
test("suggestion page waits for auth/onboarding and never exposes submission forms to signed-out or incomplete users", async () => {
  const Page = SuggestRoute.options.component!;
  for (const auth of [
    { ...user, user: null },
    { ...user, profile: null },
    { ...user, loading: true },
    { ...user, error: "Profile unavailable" },
  ]) {
    const html = await render(<Page />, auth);
    assert.doesNotMatch(html, /Continue to review|Suggest market only/);
  }
  const html = await render(<Page />);
  assert.match(html, /Continue to review/);
  assert.match(html, /Suggest market only/);
  for (const key of ["name", "organiser", "city"])
    assert.match(html, new RegExp(`id="suggestion-${key}"[^>]*required`));
  assert.match(html, /About recurring and one-off markets/);
  assert.doesNotMatch(html, /id="suggestion-event-date"/);
  assert.match(html, /Back to market details/);
  assert.match(html, /Footfall quality/);
});
test("suggested market statuses, friendly messages and published links are rendered without owner identifiers", async () => {
  const statuses = ["pending", "approved", "rejected", "linked"];
  const query = {
    data: statuses.map((status, i) => ({
      ...suggestion,
      id: String(i),
      status,
      ...(["approved", "linked"].includes(status)
        ? { market_id: 5, markets: { name: "Published market", slug: "published-market" } }
        : {}),
    })),
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: async () => {},
  };
  const html = await render(<SuggestedMarkets suggestions={query as never} />);
  for (const label of ["Pending", "Published", "Rejected", "Already listed"])
    assert.ok(html.includes(label));
  assert.match(html, /href="\/markets\/published-market"/);
  assert.doesNotMatch(html, /user_id|submission_hash|request_id/);
});
test("suggested history errors never masquerade as empty, and loading and empty states are explicit", async () => {
  for (const [isPending, isError, pattern] of [
    [true, false, /Loading your suggested markets/],
    [false, true, /Could not load your suggested markets/],
    [false, false, /haven’t suggested any markets/],
  ] as const) {
    const html = await render(
      <SuggestedMarkets
        suggestions={
          { data: [], isPending, isError, isFetching: false, refetch: async () => {} } as never
        }
      />,
    );
    assert.match(html, pattern);
  }
});
test("admin queue shows errors independently of the existing review queue and displays submission/review details", async () => {
  const auth = { ...user, isAdmin: true };
  const html = await render(<SuggestionDecisionCard suggestion={suggestion as never} />, auth);
  for (const text of [
    "Private market",
    "Events",
    "Associated review",
    "An attached review",
    "Leave review pending",
    "Publish review",
    "Reject review",
    "Reject market",
    "Link suggestion",
  ])
    assert.ok(html.includes(text));
  const failed = await render(<PendingMarkets />, auth, (client) => {
    client
      .getQueryCache()
      .build(client, { queryKey: ["market_suggestions", "pending", user.user!.id] })
      .setState({ status: "error", error: new Error("fixture"), fetchStatus: "idle", data: [] });
  });
  assert.match(failed, /Could not load pending markets/);
  assert.doesNotMatch(failed, /No pending market suggestions/);
});
test("malformed review previews fail visibly rather than silently moderating missing details", async () => {
  assert.match(
    await render(<SuggestedReviewSummary value={{ comment: "invalid" }} />),
    /could not be displayed/,
  );
});
