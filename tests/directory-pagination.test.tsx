import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  paginateMarkets,
  pageForCriteria,
  pageNumbers,
  scrollToMarketResults,
} from "../src/lib/directory-pagination";
import { directoryResults } from "../src/lib/market-directory";
import { computeStats, type Market } from "../src/lib/eki";
import { MarketPagination } from "../src/components/MarketPagination";

const items = Array.from({ length: 109 }, (_, i) => i + 1);
test("109 markets split into 20-item pages with correct result ranges and no gaps or duplicates", () => {
  const pages = Array.from({ length: 6 }, (_, i) => paginateMarkets(items, i + 1));
  assert.deepEqual(
    pages.map((p) => [p.start, p.end]),
    [
      [1, 20],
      [21, 40],
      [41, 60],
      [61, 80],
      [81, 100],
      [101, 109],
    ],
  );
  assert.deepEqual(
    pages.flatMap((p) => p.items),
    items,
  );
  assert.ok(pages.every((p) => p.items.length <= 20 && p.total === 109 && p.pageCount === 6));
});
test("empty, one-page, exact boundary and overflow totals are handled safely", () => {
  for (const total of [0, 1, 19, 20, 21, 40, 41]) {
    const p = paginateMarkets(items.slice(0, total), 1);
    assert.equal(p.pageCount, Math.max(1, Math.ceil(total / 20)));
    assert.equal(p.items.length, Math.min(20, total));
    assert.equal(p.start, total === 0 ? 0 : 1);
  }
  for (const page of [-5, 0, NaN, Infinity]) assert.equal(paginateMarkets(items, page).page, 1);
  assert.equal(paginateMarkets(items, 999).page, 6);
  assert.equal(paginateMarkets(items, 2.5).page, 2);
});
test("search/filter criteria and incoming sorted order changes reset page before slicing", () => {
  const key = JSON.stringify(["", [], "any", 100, "any", false, [1, 2, 3]]);
  const state = { key, page: 4 };
  assert.equal(pageForCriteria(state, key), state);
  for (const changed of [
    ["Leeds", [], "any", 100, "any", false, [1, 2, 3]],
    ["", ["Craft"], "any", 100, "any", false, [1, 2, 3]],
    ["", [], "London", 100, "any", false, [1, 2, 3]],
    ["", [], "any", 25, "any", false, [1, 2, 3]],
    ["", [], "any", 100, "4", false, [1, 2, 3]],
    ["", [], "any", 100, "any", true, [1, 2, 3]],
    ["", [], "any", 100, "any", false, [3, 2, 1]],
  ])
    assert.deepEqual(pageForCriteria(state, JSON.stringify(changed)), {
      key: JSON.stringify(changed),
      page: 1,
    });
});
test("search and filters run before pagination and the incoming sort order is preserved", () => {
  const rows = items.map((id) => ({
    market: {
      id,
      name: String(id).padStart(3, "0"),
      city: id > 80 ? "Leeds" : "London",
      type: "Craft",
      region: "Yorkshire",
      stall_fee_min: 10,
    } as Market,
    stats: computeStats([]),
  }));
  const filters = {
    search: "Leeds",
    types: ["Craft"],
    region: "Yorkshire",
    feeLimit: 25,
    minScore: null,
    ratedOnly: false,
  };
  const { filtered } = directoryResults(rows, filters);
  assert.equal(filtered.length, 29);
  assert.deepEqual(
    paginateMarkets(filtered, 1).items.map((r) => r.market.id),
    items.slice(80, 100),
  );
  assert.deepEqual(
    paginateMarkets(filtered, 2).items.map((r) => r.market.id),
    items.slice(100),
  );
  assert.deepEqual(
    paginateMarkets([...filtered].reverse(), 1).items.map((r) => r.market.id),
    items.slice(89).reverse(),
  );
});
test("numbered controls show current page and bound the visible page list for large directories", () => {
  assert.deepEqual(pageNumbers(1, 6), [1, 2, 3, 4, 5, 6]);
  for (const page of [1, 2, 5, 25, 49, 50]) {
    const numbers = pageNumbers(page, 50);
    assert.ok(numbers.includes(1) && numbers.includes(50) && numbers.includes(page));
    assert.ok(numbers.length <= 9);
    const actual = numbers.filter((n) => typeof n === "number");
    assert.equal(new Set(actual).size, actual.length);
  }
});
test("controls hide for one page and expose accessible, wrapping buttons with correct boundaries", () => {
  const render = (page: number, pageCount: number) =>
    renderToStaticMarkup(
      <MarketPagination page={page} pageCount={pageCount} onPageChange={() => {}} />,
    );
  assert.equal(render(1, 1), "");
  const first = render(1, 6);
  assert.match(first, /aria-label="Market pages"/);
  assert.match(first, /aria-label="Page 1" aria-current="page"/);
  assert.match(first, /disabled=""[^>]*>Previous/);
  assert.doesNotMatch(first, /disabled=""[^>]*>Next/);
  assert.match(first, /flex-wrap/);
  assert.match(first, /min-h-11/);
  const last = render(6, 6);
  assert.match(last, /disabled=""[^>]*>Next/);
  assert.doesNotMatch(last, /disabled=""[^>]*>Previous/);
});
test("page changes can move keyboard focus and scroll to results without a double scroll", () => {
  const calls: unknown[] = [];
  scrollToMarketResults({
    focus: (options) => calls.push(["focus", options]),
    scrollIntoView: (options) => calls.push(["scroll", options]),
  });
  assert.deepEqual(calls, [
    ["focus", { preventScroll: true }],
    ["scroll", { block: "start", behavior: "auto" }],
  ]);
  assert.doesNotThrow(() => scrollToMarketResults(null));
});
