import { Button } from "./ui/button";
import { Pagination, PaginationContent, PaginationItem, PaginationEllipsis } from "./ui/pagination";
import { pageNumbers } from "@/lib/directory-pagination";

export function MarketPagination({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <Pagination className="mt-6" aria-label="Market pages">
      <PaginationContent className="flex-wrap justify-center gap-2">
        <PaginationItem>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={page === 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
        </PaginationItem>
        {pageNumbers(page, pageCount).map((number, i) => (
          <PaginationItem key={number === "ellipsis" ? `ellipsis-${i}` : number}>
            {number === "ellipsis" ? (
              <PaginationEllipsis />
            ) : (
              <Button
                type="button"
                variant={number === page ? "default" : "outline"}
                className="min-h-11 min-w-11"
                aria-label={`Page ${number}`}
                aria-current={number === page ? "page" : undefined}
                onClick={() => onPageChange(number)}
              >
                {number}
              </Button>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={page === pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
