export const MARKETS_PER_PAGE = 20;

export function paginateMarkets<T>(items: T[], requestedPage: number) {
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / MARKETS_PER_PAGE));
  const page = Math.min(
    pageCount,
    Math.max(1, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1),
  );
  const offset = (page - 1) * MARKETS_PER_PAGE;
  return {
    items: items.slice(offset, offset + MARKETS_PER_PAGE),
    page,
    pageCount,
    total,
    start: total === 0 ? 0 : offset + 1,
    end: Math.min(offset + MARKETS_PER_PAGE, total),
  };
}

export type DirectoryPageState = { key: string; page: number };
export function pageForCriteria(state: DirectoryPageState, key: string): DirectoryPageState {
  return state.key === key ? state : { key, page: 1 };
}

export function pageNumbers(page: number, pageCount: number): (number | "ellipsis")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const visible = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 2) {
    visible.add(2);
    visible.add(3);
  }
  if (page >= pageCount - 1) {
    visible.add(pageCount - 1);
    visible.add(pageCount - 2);
  }
  const pages = [...visible]
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((a, b) => a - b);
  const result: (number | "ellipsis")[] = [];
  pages.forEach((value, i) => {
    if (i && value - pages[i - 1] === 2) result.push(value - 1);
    else if (i && value - pages[i - 1] > 2) result.push("ellipsis");
    result.push(value);
  });
  return result;
}

export function scrollToMarketResults(
  element: Pick<HTMLElement, "focus" | "scrollIntoView"> | null,
) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "start", behavior: "auto" });
}
