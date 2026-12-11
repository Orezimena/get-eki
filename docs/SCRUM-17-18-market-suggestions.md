# SCRUM-17 / SCRUM-18: suggested markets and reviews

## Data and user journey

The directory now links to `/suggest-market`. Authentication and completed trader onboarding are required in the UI and checked again by the submission RPC. Name, organiser and city are required. The other suggestion fields are optional. A one-off event can carry a date. The help popup supports pointer hover, keyboard focus, Escape/outside dismissal and touch.

The two-step wizard reuses the existing review editor. Both steps remain mounted to preserve entered details when going back. Drafts are kept in memory, cleared on account change, and are not saved across a full page reload. Submitting creates one private `market_suggestions` row containing the details and optional validated review JSON in one transaction. It never creates an unfinished public market. Attached review drafts appear in My Reviews immediately; they become ordinary review rows only when the suggestion is published or linked. Rejected suggestions retain their rejected review draft privately.

`/my-contributions` provides My Reviews and Suggested Markets tabs. `/my-reviews` remains compatible. Both queries are scoped to the authenticated user; RLS enforces ownership independently. Logout/account switching cancels and removes contribution caches. Public browsing is unchanged.

## Additive migration

`supabase/migrations/20261210010000_market_suggestions_and_reviews.sql` runs as one transaction and requires the existing application schema and SCRUM-27 migration.

- Adds nullable `markets.event_date`, with no data backfill. Replaces the existing normalized market identity index with an equivalent index including event date, allowing distinct dated events at the same venue. Existing IDs, slugs, records, reviews and accounts are preserved.
- Adds the private suggestion table, owner/admin SELECT RLS, indexes and constraints. Ordinary roles receive SELECT only, with no direct write permission.
- Adds validated security-definer submission/moderation RPCs with empty search paths, qualified application objects and explicit authenticated execution grants. The helper cannot be executed directly by ordinary roles.
- Submission requires a complete profile. A per-user transaction lock, stable request ID/payload hash and pending-identity unique index prevent simultaneous duplicates and retry duplication. Limits are one submission per 60 seconds, five per 24 hours and five pending per account. These are basic account-based spam limits, not CAPTCHA or abuse detection across multiple accounts.
- Moderation requires `has_role(auth.uid(),'admin')` in the database. A row lock serializes competing decisions. Identical decisions can be retried; conflicting decisions fail visibly. Publication/linking and review insertion are atomic. A failed insert rolls back the market and resolution too.
- Admins complete mandatory public listing fields using the shared market form. Unknown fees remain NULL; confirmed free remains zero; fees use whole pounds. Duplicate linking retains the review with the chosen pending/published/rejected status. Rejecting the entire suggestion retains both private drafts without creating public records.
- Adds an approved-only `public_reviews` view with a fixed safe column list. It excludes `user_id`, `legacy_id` and `created_at`. The view is explicitly postgres-owned, non-invoker and security-barrier; its definition contains no caller-supplied SQL or functions. It intentionally bypasses the private table read policy only for the listed approved content.
- Revokes anonymous base-review SELECT (including column grants), restricts authenticated base reads to owners/admins and removes dangerous non-RLS privileges. Public cards, stats and ratings read the view. Restrictive review write policies also require pending owner submissions and admin-only updates, regardless of older permissive policies. Helpful votes/flags additionally require an approved review through restrictive INSERT policies. Existing security-definer helpful-count updates and admin review decisions are preserved.

The public review ID, trading date, category, trading region and review content remain public to support cards, helpful votes and flags. This protects account identifiers; it cannot prevent a person identifying themselves in their own free-text review or distinctive trading details.

## Release and compatibility checks

Do not apply this migration automatically against a live backend. First apply it in an isolated Supabase project containing the current application schema. Check the real policies, grants, helpful-count function/trigger, relationships and deployed `has_role` definition match the repository assumptions. Confirm postgres can own the safe view and that no conflicting `public_reviews` object/policy/RPC already exists. Confirm migrations have not diverged and the existing normalized identity index is an index with the expected definition. Inspect effective privileges, including inherited/PUBLIC/column grants, using actual anon/authenticated API requests.

The local regression harness uses synthetic data and a stub for `auth.uid()`, not real Supabase JWTs or PostgREST. It verifies PostgreSQL transaction/RLS behavior but does not establish deployed JWT, view embedding, schema-cache or HTTP behavior.

Coordinate the approved migration and application release: the new client requires the new table/RPC/view, while old clients using direct public `reviews` reads will stop receiving public reviews after the privacy migration. A short controlled maintenance window or coordinated release is needed. Refresh PostgREST's schema cache if the managed service has not done so. There is no production data import, external resource or email operation in this work.

If migration execution fails, its transaction rolls back. If post-release checks fail, keep submission disabled/roll back the application during diagnosis; do not casually regrant anonymous base-review SELECT, because that reopens the identity exposure. Retain newly submitted rows and take a backup before any separately reviewed corrective migration.

## Automated validation

- `npm test`: component, validation, ownership-query, cache, submission, moderation-receipt and existing directory/review/auth regressions.
- `npx tsc --noEmit`, targeted ESLint and `npm run build`.
- `npm run test:database`: explicitly starts a disposable PostgreSQL 17 Docker container with no published ports or network, synthetic tables/users and no production connection. Tests migration preservation, signup user-only behavior, permissions, atomic rollback, cooldown/daily/duplicate limits, one-off dates, approved-only reads, anonymity, helpful votes/flags and concurrent moderation retries. Always removes the container. Requires Docker and `postgres:17-alpine`.

Validation on this branch: 157/157 tests passed, TypeScript passed, targeted ESLint passed, production build passed, and the disposable database acceptance/concurrency run passed. Repository-wide lint remains blocked by existing formatting issues: latest-main baseline has 373 errors and 8 warnings; this branch has 370 errors and 8 warnings. New executable source/test files pass targeted lint. Generated Supabase types retain the repository’s existing formatting rather than reformatting the entire file.

## Manual acceptance in isolated Supabase / browser

1. Signed out, follow both directory entry points; sign in/onboard and return. Confirm public search/filter/pagination still works and only one suggestion link appears in an empty search.
2. Check required/optional fields, keyboard labels and focus, narrow mobile layout and long text. Open the info popup by hover, Tab focus and mobile tap; dismiss with Escape/outside tap. Selecting one-off reveals optional date; changing recurrence clears it.
3. Enter market details, continue to the existing review editor, enter review, go back and forward; both drafts remain. Submit market-only and with-review once each. Double-click and simulate a lost response/retry: one suggestion, no orphan review or public listing. Check clear failure states and server limits.
4. As two ordinary traders and anonymously, query the table/RPC endpoints directly: only the owner can retrieve a private suggestion or pending/rejected review; neither trader can publish, change status, assign roles or moderate. Sign out/switch accounts and verify no prior contribution is displayed or cached.
5. As admin, complete a suggestion and publish without review; publish with review; publish while leaving review pending; publish with rejected review; reject whole suggestion; link a duplicate to an existing market. Check all corresponding statuses/links and that pending/rejected content is absent publicly. Approve a previously pending attached review through the existing review queue.
6. Two admins decide the same suggestion concurrently. Only one resolution/market/review exists; a conflicting decision shows an error. Retry the same decision safely. Simulate a database/network failure and verify no false success and no partial records.
7. Through actual anon/authenticated API requests, confirm the safe view includes only approved rows and no account/legacy identifiers/private timestamps, and the base table rejects anonymous reads. Confirm ordinary users cannot read another trader's private history. Exercise helpful votes/removal, flags, ratings, market detail/public cards and existing review submission/moderation.
8. Create two otherwise identical one-off markets with different dates. Confirm distinct slugs/records and preserved links. Verify all pre-existing records and accounts remain unchanged. No live migration, deployment or merge is authorized by this document.
