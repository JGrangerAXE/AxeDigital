import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

test("migration initializes the approved singleton and opts existing jobs out", () => {
  const sql = readFileSync("supabase/migrations/20261231000100_standard_benefits.sql", "utf8");
  assert.match(sql, /benefitted boolean not null default false/);
  assert.match(sql, /primary key default true check \(singleton\)/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /grant update \(items\) on public.standard_benefits to service_role/);
  const seed = sql.split("values (array[")[1].split("]);")[0];
  assert.deepEqual([...seed.matchAll(/'([^']+)'/g)].map(match => match[1]), [
    "Medical insurance", "Dental insurance", "Vision insurance", "Life insurance", "401(k)",
    "Vacation", "Paid holidays", "Short-term disability", "Long-term disability", "Paid time off",
  ]);
});

test("Careers API protects updates and reads saved eligibility and the current list", async t => {
  // Node runs outside Next's server-only module alias.
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "server-only") return { shortCircuit: true, url: "node:path" };
      return next(specifier, context);
    },
  });
  t.after(() => hook.deregister());
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: JobDetailPage } = await import("../src/app/careers/jobs/[id]/page");
  const { POST } = await import("../src/app/api/admin/careers/route");
  const { getOpenJobPosting, getStandardBenefits } = await import("../src/lib/careers/job-repository");
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:59998", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
    SUPABASE_SERVICE_ROLE_KEY: "local-service", CAREERS_ADMIN_EMAILS: "owner@example.com",
  });
  const id = "00000000-0000-4000-8000-000000000010";
  let items = ["Vacation"];
  let row = { id, benefitted: false, status: "open" };
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.hostname, "127.0.0.1");
    const headers = new Headers(init.headers);
    if (url.pathname === "/auth/v1/user") {
      return Response.json({ id, email: headers.get("authorization") === "Bearer admin" ? "owner@example.com" : "other@example.com" });
    }
    if (init.body) {
      assert.equal(headers.get("apikey"), "local-service");
      const body = JSON.parse(String(init.body));
      if (url.pathname.endsWith("/standard_benefits")) items = body.items;
      else row = { ...row, ...body };
    }
    if (url.pathname.endsWith("/standard_benefits")) return Response.json({ items });
    if (url.pathname.endsWith("/job_templates")) return Response.json([]);
    return Response.json(headers.get("accept")?.includes("object") ? row : [row]);
  });
  const save = (body: object, token = "admin") => POST(new Request("http://localhost/api/admin/careers", {
    method: "POST", body: JSON.stringify(body), headers: token ? { Authorization: "Bearer " + token } : {},
  }));
  const renderJob = async () => renderToStaticMarkup(await JobDetailPage({ params: Promise.resolve({ id }) }));
  const update = { action: "saveBenefits", items: ["Paid time off"] };
  for (const token of ["", "other"]) assert.equal((await save(update, token)).status, 401);
  assert.deepEqual(items, ["Vacation"]);
  const content = { jobTitle: "Welder", jobDescription: "Description", jobDuties: "Duties", experienceRequired: "Experience", schedule: "Days", location: "Colorado", payRange: null };
  const create = await save({ action: "savePosting", content, status: "open", benefitted: true });
  assert.equal((await create.json()).postings[0].benefitted, true);
  assert.equal((await getOpenJobPosting(id))?.benefitted, true);
  assert.deepEqual(await getStandardBenefits(), ["Vacation"]);
  assert.match(await renderJob(), /Benefits<\/h2>.*<li>Vacation<\/li>/);
  assert.equal((await save(update)).status, 200);
  const updated = await renderJob();
  assert.match(updated, /<li>Paid time off<\/li>/);
  assert.doesNotMatch(updated, /Vacation/);
  assert.deepEqual(await getStandardBenefits(), ["Paid time off"]);
  const edit = await save({ action: "savePosting", id, content, status: "open", benefitted: false });
  assert.equal((await edit.json()).postings[0].benefitted, false);
  assert.equal((await getOpenJobPosting(id))?.benefitted, false);
  assert.doesNotMatch(await renderJob(), /Benefits|Paid time off/);
});
