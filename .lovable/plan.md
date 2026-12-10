# SCRUM-29: bulk market import, validation report and scripts (nothing executed)

Sources checked live on 10 Dec 2026: The Makers Market locations page, 11 Makers Market venue pages, both Crafty Vintage market pages and the Independent Street Bents page (which only returned its cookie wall). No other source was fetched. Nothing was written to the database.

## 1. Totals (they add up)

| Bucket | Count |
|---|---|
| Candidate records | **107** |
| Duplicates of existing markets | 9 |
| Pilot (validated) | 10 |
| Other eligible (second script) | 1 |
| Needs manual review | 87 |
| Total | 9 + 10 + 1 + 87 = **107** |

Markets in the database: **15 now → 25 after the pilot → 26 after the second script.**

## 2. Duplicates of existing markets (excluded)

| CSV row | Candidate | Existing id | Note |
|---|---|---|---|
| 1 | TMM Ancoats | 1 | |
| 4 | TMM Cheadle | 2 | |
| 11 | TMM Knutsford | 7 | Address differs (Princess St vs Canute Place) |
| 13 | TMM Northern Quarter | 3 | Address differs (Oak St vs Stevenson Sq) |
| 18 | TMM Royal Albert Dock | 6 | |
| 19 | TMM Sale | 8 | Address differs |
| 26 | TMM West Didsbury | 4 | Postcode M20 2LR vs M20 2LN |
| 27 | Independent Street Ashton | 13 | |
| 76 | Craft & Flea Left Bank, Leeds | 9 | |

The existing records are left untouched, as you asked.

## 3. Possible duplicates and conflicts within the candidates
- Rows 29 and 30 (Little Bird Made, Acomb and Acomb Flourish & Feast) share one address. They may be the same market. Review.
- Rows 14 and 15 (Preston Flag Market and Preston Friargate): the Flag Market venue page lists a "Preston Friargate Christmas" date, so these may be one market. Review.
- Row 96 (Market Co Wilmslow Artisan Market) is in the same town as existing id 12 (Wilmslow Makers Market) but has a different organiser and address. It is likely a separate market, but needs review.

## 4. Records needing review (87), with reasons
- **The Makers Market (10):** Crewe, Lymm and Tarporley show "No upcoming Markets", so they may be inactive. Bolton, Sandbach, Warrington and Trentham have no postcode or name I could confirm. Preston Flag Market and Preston Friargate are the possible duplicate above. Quayside Media City only lists a Christmas edition.
- **Independent Street Bents (1):** the source page returned only a cookie wall.
- **Little Bird Made (15):** source not fetched. Six rows have no city (Harewood, Knaresborough, Malton, Ripon, Sutton Bank, Thirsk, Wetherby is seven, counting Wetherby). Acomb is the possible duplicate above. The market names are venue labels only.
- **London Farmers' Markets (18):** farmers' markets don't fit any existing type (Makers, Craft Market, Artisan, Pop-up, Christmas Market). These are flagged rather than forced into one.
- **Support The Makers (6):** all six reuse one FAQ page, so the event names and schedules are not confirmed.
- **Craft & Flea (19):** all reuse one calendar page. Addresses are venue names only, with no street or postcode. Final names are not confirmed.
- **Little Hummingbird Events (3):** two come from MRKT MAP, a secondary source, and are date-specific. For Markets on the Pods (row 93) the source was not fetched and there is no postcode.
- **The Market Co (5):** all reuse the homepage. Haigh has no city. Wilmslow is the conflict above.
- **Pop Up Market Co (6):** rows 99–101 have no postcode and reuse one page. Rows 102–104 come from MRKT MAP, a secondary source.
- **Artisan Market Group (3):** MRKT MAP secondary source only.
- **LSD Promotions (1):** the venue is just "University of Birmingham", which is not an exact location.

None were excluded for having no location at all. Every row has at least a venue label.

## 5. Eligible for import (11)
These have an official source, an address, a postcode, an upcoming date and no clash with existing names or slugs.
- **Pilot (10):** rows 3, 6, 7, 9, 10, 16, 21, 24 (The Makers Market) and 62, 63 (Crafty Vintage).
- **Second script (1):** row 5, Chester Makers Market. Its next date is 6 Feb 2027 and the source gives no postcode.

**Naming:** The Makers Market venue pages show only the place name, e.g. "Chorlton". The organiser itself uses the "<Place> Makers Market" pattern: the Crewe page says "Crewe Makers Market", and the Prestwich page says "Prestwich Makers Market". This matches the existing records (ids 1–8, 11, 12). I applied that pattern; please confirm it.

**Type and region:** The Makers Market rows map to type **Makers** and Crafty Vintage rows to **Artisan**. Every pilot row is North West except Uttoxeter, which is **Midlands**.

## 6. Pilot markets

Unlisted fields stay empty: stall fees both null, categories `{}`, description null.

| # | Name | Slug | Location | City | Postcode | Region | Type | Frequency / days / hours | Organiser | Source |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Bombed Out Church Makers Market | bombed-out-church-makers-market | St Luke's Bombed Out Church, Leece Street | Liverpool | L1 2TR | North West | Makers | – | The Makers Market | themakersmarket.co.uk/venue/bombed-out-church/ |
| 2 | Chorlton Makers Market | chorlton-makers-market | Manchester Road, Chorlton-cum-Hardy | Manchester | M21 9PN | North West | Makers | – | The Makers Market | …/venue/chorlton/ |
| 3 | Congleton Makers Market | congleton-makers-market | Bridge Street | Congleton | CW12 1AY | North West | Makers | – | The Makers Market | …/venue/congleton/ |
| 4 | Croxteth Hall Makers Market | croxteth-hall-makers-market | Croxteth Hall, Croxteth Hall Lane | Liverpool | L12 0HB | North West | Makers | – | The Makers Market | …/venue/croxteth-hall/ |
| 5 | First Street Makers Market | first-street-makers-market | First Street | Manchester | M15 4FN | North West | Makers | – | The Makers Market | …/venue/first-street/ |
| 6 | Prestwich Makers Market | prestwich-makers-market | Longfield Centre, Prestwich | Manchester | M25 1AY | North West | Makers | – | The Makers Market | …/venue/prestwich/ |
| 7 | Stockport Makers Market | stockport-makers-market | Market Place | Stockport | SK1 1ES | North West | Makers | – | The Makers Market | …/venue/stockport/ |
| 8 | Uttoxeter Makers Market | uttoxeter-makers-market | High Street | Uttoxeter | ST14 7HP | Midlands | Makers | – | The Makers Market | …/venue/uttoxeter/ |
| 9 | Whalley Artisan Market | whalley-artisan-market | Swan Pub & Hotel car park, 62 King Street | Whalley | BB7 9SN | North West | Artisan | Monthly / – / 11:00am – 4:00pm | Crafty Vintage | craftyvintage.com/whalley-artisan-market |
| 10 | St Annes Monthly Artisan Market | st-annes-monthly-artisan-market | St Anne's Square, Saint Anne's Road West | Lytham St Annes | FY8 1LW | North West | Artisan | Monthly / Second Saturday of the month / – | Crafty Vintage | craftyvintage.com/stannes-artisan-market |

## 7. Pilot SQL (do not run until approved)

The script stops and saves nothing if the market count isn't 15, or if any slug or name + city + location already exists.

```sql
BEGIN;
LOCK TABLE public.markets IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE new_markets ON COMMIT DROP AS
SELECT * FROM (VALUES
 ('Bombed Out Church Makers Market','bombed-out-church-makers-market','St Luke''s Bombed Out Church, Leece Street','Liverpool','L1 2TR','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Chorlton Makers Market','chorlton-makers-market','Manchester Road, Chorlton-cum-Hardy','Manchester','M21 9PN','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Congleton Makers Market','congleton-makers-market','Bridge Street','Congleton','CW12 1AY','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Croxteth Hall Makers Market','croxteth-hall-makers-market','Croxteth Hall, Croxteth Hall Lane','Liverpool','L12 0HB','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('First Street Makers Market','first-street-makers-market','First Street','Manchester','M15 4FN','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Prestwich Makers Market','prestwich-makers-market','Longfield Centre, Prestwich','Manchester','M25 1AY','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Stockport Makers Market','stockport-makers-market','Market Place','Stockport','SK1 1ES','North West','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Uttoxeter Makers Market','uttoxeter-makers-market','High Street','Uttoxeter','ST14 7HP','Midlands','Makers',NULL,NULL,NULL,'The Makers Market'),
 ('Whalley Artisan Market','whalley-artisan-market','Swan Pub & Hotel car park, 62 King Street','Whalley','BB7 9SN','North West','Artisan','Monthly',NULL,'11:00am – 4:00pm','Crafty Vintage'),
 ('St Annes Monthly Artisan Market','st-annes-monthly-artisan-market','St Anne''s Square, Saint Anne''s Road West','Lytham St Annes','FY8 1LW','North West','Artisan','Monthly','Second Saturday of the month',NULL,'Crafty Vintage')
) v(name,slug,location,city,postcode,region,type,frequency,typical_days,hours,organiser);

DO $$
DECLARE norm text := '[[:space:]]+';
BEGIN
  IF (SELECT count(*) FROM public.markets) <> 15 THEN
    RAISE EXCEPTION 'Abort: expected 15 existing markets'; END IF;
  IF EXISTS (SELECT 1 FROM public.markets m JOIN new_markets n
       ON lower(btrim(m.slug)) = lower(btrim(n.slug))
       OR (lower(btrim(regexp_replace(m.name,norm,' ','g'))) = lower(btrim(regexp_replace(n.name,norm,' ','g')))
       AND lower(btrim(regexp_replace(m.city,norm,' ','g'))) = lower(btrim(regexp_replace(n.city,norm,' ','g')))
       AND lower(btrim(regexp_replace(m.location,norm,' ','g'))) = lower(btrim(regexp_replace(n.location,norm,' ','g'))))) THEN
    RAISE EXCEPTION 'Abort: slug or market identity conflict'; END IF;
END $$;

INSERT INTO public.markets (name,slug,location,city,postcode,region,type,frequency,typical_days,hours,organiser,stall_fee_min,stall_fee_max,description,categories_accepted)
SELECT name,slug,location,city,postcode,region,type,frequency,typical_days,hours,organiser,NULL,NULL,NULL,'{}'::text[] FROM new_markets;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.markets) <> 25 THEN RAISE EXCEPTION 'Abort: expected 25 after insert'; END IF;
END $$;
COMMIT;
```

## 8. Second script: remaining eligible markets (run only after the pilot is confirmed)

```sql
BEGIN;
LOCK TABLE public.markets IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.markets) <> 25 THEN RAISE EXCEPTION 'Abort: expected 25 markets (pilot done)'; END IF;
  IF EXISTS (SELECT 1 FROM public.markets WHERE lower(btrim(slug))='chester-makers-market'
     OR (lower(name)='chester makers market' AND lower(city)='chester')) THEN
    RAISE EXCEPTION 'Abort: Chester conflict'; END IF;
END $$;
INSERT INTO public.markets (name,slug,location,city,postcode,region,type,organiser,categories_accepted)
VALUES ('Chester Makers Market','chester-makers-market','Exchange Square, Hunter Street','Chester',NULL,'North West','Makers','The Makers Market','{}');
DO $$ BEGIN
  IF (SELECT count(*) FROM public.markets) <> 26 THEN RAISE EXCEPTION 'Abort: expected 26'; END IF;
END $$;
COMMIT;
```

The second script grows as review rows are confirmed. Each confirmed row gets the same checks, and the expected count changes to match.

## Cannot verify
- Sources I didn't fetch: Little Bird Made, London Farmers' Markets, Support The Makers, Craft & Flea, The Market Co, Pop Up Market Co, LSD, the Ridings and MRKT MAP.
- The Bents page (cookie wall).
- Whether the Makers Market naming pattern is acceptable.
- Saved-market relationships: the database has no saved-markets table, so the import cannot affect any.

## Execution (after your approval, in build mode)
1. Re-run the count and conflict checks.
2. Run the pilot script as one transaction.
3. Confirm 25 markets and spot-check that the new pages show up in the directory.
4. Run the second script only after you approve it separately.
