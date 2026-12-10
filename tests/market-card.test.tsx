import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { MarketCard } from "../src/components/MarketCard";
import { computeStats, type Market, type MarketStats } from "../src/lib/eki";

const market: Market = {
  id: 1,
  name: "Example Market",
  slug: "example-market",
  city: "Leeds",
  region: "Yorkshire",
  location: "Town Hall",
  type: "Craft",
  organiser: "Example Events",
  stall_fee_min: 25,
  stall_fee_max: 50,
  categories_accepted: [],
  created_at: "2026-12-10",
  description: null,
  frequency: null,
  hours: null,
  postcode: null,
  typical_days: null,
};
async function render(organiser: string | null | undefined, stats: MarketStats = computeStats([])) {
  // Undefined models older/cached payloads without the nullable organiser field.
  const value = { ...market, organiser } as Market;
  const root = createRootRoute({ component: () => <MarketCard market={value} stats={stats} /> });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

test("organiser appears below city/region, before fees, with a decorative Store icon", async () => {
  const html = await render("  Example Events  ");
  assert.match(html, /Organiser: /);
  assert.match(html, /lucide-store[^>]*aria-hidden="true"/);
  assert.ok(html.indexOf("Yorkshire") < html.indexOf("Example Events"));
  assert.ok(html.indexOf("Example Events") < html.indexOf("£25"));
  assert.equal(html.includes("  Example Events  "), false);
  assert.match(html, /href="\/markets\/example-market"/);
  assert.equal(
    (html.match(/<a\b/g) ?? []).length,
    1,
    "Do not nest organiser links inside the card link",
  );
});
test("null, undefined, empty and whitespace-only organisers omit the entire row", async () => {
  for (const organiser of [null, undefined, "", "   ", "\t\n"]) {
    const html = await render(organiser);
    assert.doesNotMatch(html, /Organiser:|lucide-store|overflow-wrap:anywhere/);
    assert.match(html, /Example Market/);
    assert.match(html, /Yorkshire/);
    assert.match(html, /£25–£50/);
    assert.match(html, /No reviews yet/);
  }
});
test("long and unbroken organiser names retain full text and wrapping safeguards", async () => {
  for (const organiser of [
    "An unusually long organiser name ".repeat(10).trim(),
    "Organiser".repeat(60),
  ]) {
    const html = await render(organiser);
    assert.ok(html.includes(organiser));
    assert.match(html, /overflow-wrap:anywhere/);
    assert.match(html, /min-w-0/);
    assert.match(html, /shrink-0/);
    assert.doesNotMatch(html, /truncate|line-clamp|whitespace-nowrap/);
  }
});
test("rated cards retain market type, fees, rating, singular/plural review counts and navigation", async () => {
  for (const reviewCount of [1, 2]) {
    const html = await render("Example Events", {
      ...computeStats([]),
      rated: true,
      overall: 4.5,
      reviewCount,
    });
    assert.match(html, /Craft/);
    assert.match(html, /£25–£50/);
    assert.match(html, /4.5/);
    assert.ok(html.includes(`(${reviewCount} ${reviewCount === 1 ? "review" : "reviews"})`));
    assert.match(html, /href="\/markets\/example-market"/);
    assert.doesNotMatch(html, /No reviews yet/);
  }
});
test("unrated cards show organiser and preserve the no-review state", async () => {
  const html = await render("Example Events");
  assert.match(html, /Example Events/);
  assert.match(html, /No reviews yet/);
});
test("organiser text is escaped and never interpreted as HTML", async () => {
  const html = await render('<script>alert("organiser")</script>');
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});
