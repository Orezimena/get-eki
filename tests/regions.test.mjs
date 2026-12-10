import assert from "node:assert/strict";
import test from "node:test";
import { REGIONS, computeStats } from "../src/lib/eki.ts";
import { hasTraderDetails, isProfileComplete } from "../src/lib/auth-flow.ts";
import { marketDraftSchema } from "../src/lib/market-creation.ts";
import { directoryResults } from "../src/lib/market-directory.ts";

test("regions preserve every existing entry and add North East and East of England once", () => {
  const existing = [
    "North West",
    "Yorkshire",
    "Midlands",
    "London",
    "South East",
    "South West",
    "Scotland",
    "Wales",
    "Northern Ireland",
  ];
  assert.deepEqual(
    REGIONS.filter((region) => !["North East", "East of England"].includes(region)),
    existing,
  );
  assert.equal(REGIONS.length, 11);
  assert.equal(new Set(REGIONS).size, 11);
});

for (const region of ["North East", "East of England"]) {
  test(`${region} is accepted by trader onboarding and admin market validation and directory filtering`, () => {
    assert.ok(REGIONS.includes(region));
    assert.equal(hasTraderDetails("Other", region), true);
    assert.equal(
      isProfileComplete({ onboarded: true, product_category: "Other", trading_region: region }),
      true,
    );
    const draft = {
      name: "Test market",
      slug: "test-market",
      city: "Test town",
      location: "Town Hall",
      region,
      type: "Craft",
      description: "",
      stall_fee_min: "",
      stall_fee_max: "",
    };
    assert.equal(marketDraftSchema.parse(draft).region, region);
    const results = directoryResults(
      [
        { market: { ...draft, id: 1, stall_fee_min: null }, stats: computeStats([]) },
        {
          market: { ...draft, id: 2, region: "London", stall_fee_min: null },
          stats: computeStats([]),
        },
      ],
      { search: "", types: [], region, feeLimit: null, minScore: null, ratedOnly: false },
    );
    assert.deepEqual(
      results.filtered.map((row) => row.market.id),
      [1],
    );
  });
}
