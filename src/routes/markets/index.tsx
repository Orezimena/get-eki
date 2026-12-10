import { createFileRoute } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { MarketPagination } from "@/components/MarketPagination";
import {
  paginateMarkets,
  pageForCriteria,
  scrollToMarketResults,
} from "@/lib/directory-pagination";
import { MarketCard } from "@/components/MarketCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { computeStats, gbp, REGIONS } from "@/lib/eki";
import { directoryResults } from "@/lib/market-directory";
import { useApprovedReviews, useMarkets } from "@/lib/queries";

export const Route = createFileRoute("/markets/")({
  head: () => ({
    meta: [
      { title: "UK market directory — Eki" },
      {
        name: "description",
        content:
          "Browse UK popup markets with trader-sourced ratings for footfall, spend power, organiser comms and stall fees.",
      },
      { property: "og:title", content: "UK market directory — Eki" },
      {
        property: "og:description",
        content: "Browse UK popup markets rated by the traders who work them.",
      },
    ],
  }),
  component: MarketsPage,
});

const FEE_MAX = 100;
const ANY = "any";

function MarketsPage() {
  const { data: markets, isLoading } = useMarkets();
  const { data: reviews } = useApprovedReviews();

  const [search, setSearch] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [region, setRegion] = useState(ANY);
  const [fee, setFee] = useState<number[]>([FEE_MAX]);
  const [minScore, setMinScore] = useState(ANY);
  const [ratedOnly, setRatedOnly] = useState(false);

  const marketTypes = useMemo(
    () => Array.from(new Set((markets ?? []).map((m) => m.type))).sort(),
    [markets],
  );

  const rows = useMemo(() => {
    if (!markets || !reviews) return [];
    return markets.map((m) => ({
      market: m,
      stats: computeStats(reviews.filter((r) => r.market_id === m.id)),
    }));
  }, [markets, reviews]);

  const { searched, filtered } = directoryResults(rows, {
    search,
    types,
    region: region === ANY ? null : region,
    feeLimit: fee[0] >= FEE_MAX ? null : fee[0],
    minScore: minScore === ANY ? null : Number(minScore),
    ratedOnly,
  });
  // The query supplies alphabetical order. Include incoming IDs so any
  // change to that order also resets pagination, without changing sorting.
  const criteriaKey = JSON.stringify([
    search,
    types,
    region,
    fee[0],
    minScore,
    ratedOnly,
    markets?.map((market) => market.id),
  ]);
  const [pageState, setPageState] = useState({ key: criteriaKey, page: 1 });
  const currentPage = pageForCriteria(pageState, criteriaKey);
  // Adjust during render so a changed filter never briefly renders an old page.
  if (currentPage !== pageState) setPageState(currentPage);
  const pagination = paginateMarkets(filtered, currentPage.page);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  function changePage(requestedPage: number) {
    const next = paginateMarkets(filtered, requestedPage).page;
    if (next === pagination.page) return;
    setPageState({ key: criteriaKey, page: next });
    scrollToMarketResults(resultsRef.current);
  }
  const showSearchEmpty = !isLoading && searched.length === 0;

  const filtersActive =
    types.length > 0 || region !== ANY || fee[0] < FEE_MAX || minScore !== ANY || ratedOnly;

  function clearFilters() {
    setTypes([]);
    setRegion(ANY);
    setFee([FEE_MAX]);
    setMinScore(ANY);
    setRatedOnly(false);
  }

  const pills: { label: string; clear: () => void }[] = [
    ...types.map((t) => ({ label: t, clear: () => setTypes((p) => p.filter((x) => x !== t)) })),
    ...(region !== ANY ? [{ label: region, clear: () => setRegion(ANY) }] : []),
    ...(fee[0] < FEE_MAX
      ? [{ label: `Up to ${gbp(fee[0])}`, clear: () => setFee([FEE_MAX]) }]
      : []),
    ...(minScore !== ANY ? [{ label: `${minScore}+ score`, clear: () => setMinScore(ANY) }] : []),
    ...(ratedOnly ? [{ label: "Rated only", clear: () => setRatedOnly(false) }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-extrabold text-foreground sm:text-4xl">Market directory</h1>
      <p className="mt-1 text-muted-foreground">
        {markets?.length ?? 0} UK popup markets to explore.
      </p>

      <div className="relative mt-6">
        <Search
          className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          size={18}
        />
        <Input
          className="h-12 pl-10"
          placeholder="Search by market name or city…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search markets"
        />
      </div>

      {!showSearchEmpty && <SuggestMarketLink />}

      <div className="eki-panel mt-4 grid gap-5 p-5 lg:grid-cols-4">
        <div className="space-y-2">
          <Label>Market type</Label>
          <div className="flex flex-wrap gap-1.5">
            {marketTypes.map((t) => {
              const on = types.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTypes((p) => (on ? p.filter((x) => x !== t) : [...p, t]))}
                  className={
                    on
                      ? "rounded-full bg-mint px-3 py-1 text-xs font-medium text-mint-foreground"
                      : "rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground hover:border-mint hover:text-foreground"
                  }
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Region</Label>
          <Select value={region} onValueChange={setRegion}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>All regions</SelectItem>
              {REGIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Max stall fee: {fee[0] >= FEE_MAX ? "Any" : gbp(fee[0])}</Label>
          <Slider min={10} max={FEE_MAX} step={5} value={fee} onValueChange={setFee} />
        </div>

        <div className="space-y-2">
          <Label>Minimum score</Label>
          <Select value={minScore} onValueChange={setMinScore}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any score</SelectItem>
              {["3", "3.5", "4", "4.5"].map((s) => (
                <SelectItem key={s} value={s}>
                  {s}+
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 pt-1">
            <Switch id="rated" checked={ratedOnly} onCheckedChange={setRatedOnly} />
            <Label htmlFor="rated" className="text-sm font-normal">
              Only show rated markets
            </Label>
          </div>
        </div>
      </div>

      {pills.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {pills.map((p) => (
            <Badge
              key={p.label}
              className="gap-1 border-transparent bg-mint py-1 pr-1 pl-3 text-mint-foreground"
            >
              {p.label}
              <button
                type="button"
                onClick={p.clear}
                aria-label={`Remove ${p.label} filter`}
                className="rounded-full p-0.5 hover:bg-background"
              >
                <X size={13} />
              </button>
            </Badge>
          ))}
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear all
          </Button>
        </div>
      )}

      <section className="mt-6" aria-labelledby="market-results-heading">
        <h2
          id="market-results-heading"
          ref={resultsRef}
          tabIndex={-1}
          className="scroll-mt-24 text-xl font-bold focus:outline-none"
        >
          Market results
        </h2>
        {!isLoading && (
          <p role="status" aria-atomic="true" className="mt-2 text-sm text-muted-foreground">
            {pagination.total === 0
              ? "Showing 0 of 0 markets"
              : `Showing ${pagination.start}–${pagination.end} of ${pagination.total} markets`}
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-40 rounded-xl" />
              ))
            : pagination.items.map(({ market, stats }) => (
                <MarketCard key={market.id} market={market} stats={stats} />
              ))}
        </div>

        {!isLoading && (
          <MarketPagination
            page={pagination.page}
            pageCount={pagination.pageCount}
            onPageChange={changePage}
          />
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="eki-panel mt-6 p-10 text-center">
            {searched.length === 0 ? (
              <>
                <p className="font-medium">
                  No markets found. Try a different search or clear your filters
                </p>
                <SuggestMarketLink />
              </>
            ) : (
              <>
                <p className="font-medium">No markets match your filters</p>
                <Button className="mt-4" onClick={clearFilters} variant="outline">
                  Clear filters
                </Button>
              </>
            )}
            {searched.length === 0 && filtersActive && (
              <Button className="mt-4" onClick={clearFilters} variant="outline">
                Clear filters
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function SuggestMarketLink() {
  return (
    <a
      href="https://forms.gle/JDL6aSWgUGZHm5L56"
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      Can't find your market? Suggest a market
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
