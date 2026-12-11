import { useState } from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export function MarketRecurrenceHelp() {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="About recurring and one-off markets"
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={(event) => {
            event.preventDefault();
            setOpen(true);
          }}
        >
          <Info size={16} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="max-w-[calc(100vw-2rem)] space-y-2 text-sm"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <p>Recurring: A market held regularly, e.g. every Saturday or once a month.</p>
        <p>
          One-off: A market held for a specific occasion, e.g. a university pop-up or one-day
          festival.
        </p>
      </PopoverContent>
    </Popover>
  );
}
