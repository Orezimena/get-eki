import assert from "node:assert/strict";
import test from "node:test";
import {
  suggestionSchema,
  reviewDraftSchema,
  emptySuggestion,
  createSuggestionSubmitter,
  createSuggestionModerator,
  suggestionStatus,
  suggestionReviewRows,
  suggestionsQuery,
} from "../src/lib/market-suggestions.ts";
import { clearPrivateQueries } from "../src/lib/private-cache.ts";
import { QueryClient } from "@tanstack/react-query";
import { safeReturnTo } from "../src/lib/auth-flow.ts";

const id = "11111111-1111-4111-8111-111111111111";
const draft = { ...emptySuggestion, name: " Test market ", organiser: "Test Events", city: "Town" };
const review = {
  trading_date: "2026-01-01",
  product_category: "Other",
  would_return: "Yes",
  comment: "A useful market",
  footfall_quality: 4,
  crowd_spend_power: 4,
  organiser_communication: 4,
  stall_fee_vs_return: 4,
  setup_logistics: 4,
};
test("three required market fields and optional details validate independently", () => {
  assert.equal(suggestionSchema.parse(draft).name, "Test market");
  for (const key of ["name", "organiser", "city"])
    assert.equal(suggestionSchema.safeParse({ ...draft, [key]: "  " }).success, false);
  for (const extra of [
    { region: "North East" },
    { region: "East of England" },
    { recurrence: "recurring" },
    { recurrence: "one_off" },
    { recurrence: "one_off", event_date: "2026-01-01" },
  ])
    assert.equal(suggestionSchema.safeParse({ ...draft, ...extra }).success, true);
  for (const extra of [
    { region: "Invalid" },
    { recurrence: "recurring", event_date: "2026-01-01" },
    { recurrence: "one_off", event_date: "2026-02-31" },
    { postcode: "x".repeat(31) },
  ])
    assert.equal(suggestionSchema.safeParse({ ...draft, ...extra }).success, false);
});
test("shared review validator preserves dimensions, dates, categories, text and return requirements", () => {
  assert.equal(reviewDraftSchema.safeParse(review).success, true);
  for (const extra of [
    { footfall_quality: 0 },
    { setup_logistics: 2.5 },
    { trading_date: "2999-01-01" },
    { product_category: "Invalid" },
    { would_return: "Invalid" },
    { comment: "x".repeat(501) },
    { user_id: "spoof" },
  ])
    assert.equal(reviewDraftSchema.safeParse({ ...review, ...extra }).success, false);
});
for (const attached of [null, review])
  test(`atomic ${attached ? "market and review" : "market-only"} uses a single supported RPC and stable retry key`, async () => {
    const calls = [];
    const client = {
      rpc: async (...args) => {
        calls.push(args);
        return { data: { id, status: "pending" }, error: null };
      },
    };
    const submit = createSuggestionSubmitter(client, id);
    await submit(draft, attached);
    await submit(draft, attached);
    assert.equal(calls.length, 2);
    for (const [name, args] of calls) {
      assert.equal(name, "submit_market_suggestion");
      assert.equal(args.p_request_id, id);
      assert.equal(args.p_market.name, "Test market");
      assert.deepEqual(args.p_review, attached);
      assert.equal("user_id" in args.p_market, false);
    }
  });
test("duplicates in flight, failed requests and invalid receipts never show false success", async () => {
  let resolve;
  let count = 0;
  const submit = createSuggestionSubmitter(
    {
      rpc: () => {
        count++;
        return new Promise((yes) => {
          resolve = yes;
        });
      },
    },
    id,
  );
  const pending = submit(draft, review);
  await assert.rejects(submit(draft, review), /in progress/);
  assert.equal(count, 1);
  resolve({ data: { id, status: "pending" }, error: null });
  await pending;
  for (const response of [
    { data: null, error: { code: "42501", message: "private details" } },
    { data: null, error: null },
    { data: { id: "wrong", status: "pending" }, error: null },
  ])
    await assert.rejects(createSuggestionSubmitter({ rpc: async () => response }, id)(draft, null));
  await assert.rejects(
    createSuggestionSubmitter(
      {
        rpc: async () => {
          throw new Error("offline");
        },
      },
      id,
    )(draft, null),
    /offline/,
  );
});
for (const [action, status, market_id] of [
  ["publish", "approved", 5],
  ["reject", "rejected", null],
  ["link", "linked", 5],
])
  test(`${action} moderation validates identity and resulting status`, async () => {
    const calls = [];
    const decide = createSuggestionModerator({
      rpc: async (...args) => {
        calls.push(args);
        return { data: { id, status, market_id, review_id: null }, error: null };
      },
    });
    assert.equal(
      (await decide(id, action, "pending", null, action === "link" ? 5 : null)).status,
      status,
    );
    assert.equal(calls[0][0], "moderate_market_suggestion");
    assert.equal(calls[0][1].p_id, id);
    for (const data of [
      null,
      { id, status: "pending", market_id, review_id: null },
      { id: "22222222-2222-4222-8222-222222222222", status, market_id, review_id: null },
    ])
      await assert.rejects(
        createSuggestionModerator({ rpc: async () => ({ data, error: null }) })(
          id,
          action,
          "pending",
        ),
      );
  });
test("contribution labels and unconverted draft reviews reflect moderation without duplicating published rows", () => {
  assert.deepEqual(["pending", "approved", "rejected", "linked"].map(suggestionStatus), [
    "Pending",
    "Published",
    "Rejected",
    "Already listed",
  ]);
  const s = {
    id,
    review,
    review_id: null,
    review_status: "rejected",
    name: "Private market",
    created_at: "2026-01-01",
  };
  const rows = suggestionReviewRows([s, { ...s, review_id: id }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].suggestedMarketName, s.name);
  assert.equal(rows[0].status, "rejected");
  assert.equal(rows[0].markets, null);
});
test("private queries scope owners, limit columns, support abort and clear caches on account changes", async () => {
  const calls = [];
  const chain = {
    select: (columns) => {
      calls.push(["select", columns]);
      return chain;
    },
    eq: (...args) => {
      calls.push(["eq", ...args]);
      return chain;
    },
    order: () => chain,
    abortSignal: async () => ({ data: [], error: null }),
  };
  const query = suggestionsQuery({ from: () => chain }, id);
  await query.queryFn({ signal: new AbortController().signal });
  assert.deepEqual(query.queryKey, ["market_suggestions", "mine", id]);
  assert.ok(calls.some((c) => c[0] === "eq" && c[1] === "user_id" && c[2] === id));
  assert.doesNotMatch(calls[0][1], /\*|submission_hash|request_id|moderated_by/);
  const client = new QueryClient();
  client.setQueryData(query.queryKey, ["private"]);
  clearPrivateQueries(client);
  assert.equal(client.getQueryData(query.queryKey), undefined);
  client.clear();
  for (const path of ["/suggest-market", "/my-contributions", "/my-reviews"])
    assert.equal(safeReturnTo(path), path);
});
