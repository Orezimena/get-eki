// Explicit opt-in test command. Uses only a disposable Docker PostgreSQL server,
// with no published ports and no production credentials, export or connection URL.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const name = `eki-suggestions-test-${randomUUID().slice(0, 8)}`;
const docker = (args, options = {}) =>
  execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...options });
const sql = (input) =>
  docker(
    ["exec", "-i", name, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
    { input },
  );
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
try {
  docker([
    "run",
    "--rm",
    "-d",
    "--network",
    "none",
    "--name",
    name,
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:17-alpine",
  ]);
  for (let attempt = 0; ; attempt++) {
    try {
      docker(["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]);
      break;
    } catch (error) {
      if (attempt >= 60) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  sql(read("tests/sql/suggestions-baseline.sql"));
  sql(read("supabase/migrations/20261121010000_admin_add_market.sql"));
  sql(
    "CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();",
  );
  sql(`INSERT INTO auth.users(id,email) VALUES ('99999999-9999-4999-8999-999999999999','existing@example.invalid');
    INSERT INTO public.markets(id,name,slug,city,location,region,type,stall_fee_min,stall_fee_max) VALUES (999,'Existing fixture','existing-fixture','Town','Hall','London','Craft',37,49);
    INSERT INTO public.reviews(market_id,user_id,trading_date,product_category,would_return,footfall_quality,crowd_spend_power,organiser_communication,stall_fee_vs_return,setup_logistics) VALUES (999,'99999999-9999-4999-8999-999999999999','2026-01-01','Other','Yes',4,4,4,4,4);`);
  const snapshotSql = `SELECT jsonb_build_object(
    'markets',(SELECT jsonb_agg(to_jsonb(m)-'event_date' ORDER BY id) FROM public.markets m),
    'reviews',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.reviews r),
    'profiles',(SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM public.profiles p),
    'users',(SELECT jsonb_agg(to_jsonb(u) ORDER BY id) FROM auth.users u),
    'roles',(SELECT jsonb_agg(to_jsonb(u) ORDER BY id) FROM public.user_roles u));`;
  const before = sql(snapshotSql);
  sql(read("supabase/migrations/20261210010000_market_suggestions_and_reviews.sql"));
  if (sql(snapshotSql) !== before)
    throw new Error("Migration changed pre-existing fixture records");
  sql(`DELETE FROM public.reviews WHERE market_id=999;
    DELETE FROM public.markets WHERE id=999;
    DELETE FROM public.user_roles WHERE user_id='99999999-9999-4999-8999-999999999999';
    DELETE FROM public.profiles WHERE id='99999999-9999-4999-8999-999999999999';
    DELETE FROM auth.users WHERE id='99999999-9999-4999-8999-999999999999';`);
  process.stdout.write("Existing synthetic records preserved by migration.\n");
  sql(read("tests/sql/suggestions-acceptance.sql"));
  process.stdout.write("Database acceptance checks passed.\n");
  // Simultaneous identical moderation retries must create only one listing.
  const concurrentSql = `BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
    SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Concurrent market'),'publish','pending',
    '{"name":"Concurrent market","slug":"concurrent-market","city":"Town","location":"Hall","region":"London","type":"Craft"}');
    SELECT pg_sleep(0.2); COMMIT;`;
  const runConcurrent = () =>
    new Promise((resolve, reject) => {
      const child = spawn("docker", [
        "exec",
        "-i",
        name,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "postgres",
      ]);
      let error = "";
      child.stderr.on("data", (value) => (error += value));
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(error))));
      child.stdin.end(concurrentSql);
    });
  await Promise.all([runConcurrent(), runConcurrent()]);
  sql(
    "SELECT public.test_assert((SELECT count(*)=1 FROM public.markets WHERE slug='concurrent-market'),'concurrent publication created duplicate markets');",
  );
  process.stdout.write(
    "Database acceptance and concurrent retry tests passed. Disposable database only.\n",
  );
} catch (error) {
  process.stderr.write(String(error.stderr ?? error.message) + "\n");
  process.exitCode = 1;
} finally {
  try {
    docker(["rm", "-f", name]);
  } catch {
    /* run may have failed before creation */
  }
}
