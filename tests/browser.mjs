// Isolated UI integration. Route only synthetic localhost requests to the actual SQL in PGlite.
// This is not a hosted Supabase test; it never sends a request to the deployed project.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium: pw } = require("playwright");
const bundled = process.env.COMMERCE_CHROMIUM ? null : (await import("@sparticuz/chromium")).default;
const root = new URL("../", import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), "utf8");
const origin = "http://127.0.0.1:38149";
const db = new PGlite();
await db.exec("create role anon; create role authenticated;");
await db.exec(read("backend/schema.sql"));
await db.exec(read("backend/public_catalog.sql"));
await db.exec(
  "insert into commerce_lab.templates select n,'Synthetic product '||n,case when n%2=0 then 'lab' else 'other' end,500+n,10,4,0,'','Fake fixture',n,1 from generate_series(1,500)n",
);
await db.exec("set role anon");
const names = {
  lab_open: ["p_admin", "p_buyer"],
  lab_snapshot: ["p_token"],
  lab_action: ["p_token", "p_action", "p_data", "p_key"],
  lab_public_catalog: [],
};
async function rpc(name, args) {
  assert(Object.hasOwn(names, name));
  const values = names[name].map((k) =>
    k === "p_data" ? JSON.stringify(args[k]) : args[k],
  );
  return (
    await db.query(
      "select public." +
        name +
        "(" +
        values.map((_, i) => "$" + (i + 1)).join(",") +
        ") as v",
      values,
    )
  ).rows[0].v;
}
const candidateConfig = read("web/modules/config.js")
  .replace(
    /export const BASE = '[^']+';/,
    "export const BASE = '" + origin + "';",
  )
  .replace(
    /export const KEY = '[^']+';/,
    "export const KEY = 'synthetic-local-fixture';",
  );
assert(
  candidateConfig.includes(origin) && !candidateConfig.includes(".supabase.co"),
);
const browser = await pw.launch({
  executablePath: process.env.COMMERCE_CHROMIUM || await bundled.executablePath(),
  args: [...(bundled?.args || ["--no-sandbox"]), "--no-proxy-server"],
  headless: true,
});
let unexpected = [],
  errors = [],
  modulePaths = new Set();
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await context.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) {
      unexpected.push(url.origin);
      await route.abort();
      return;
    }
    const pathname = url.pathname;
    if (pathname.startsWith("/rest/v1/rpc/")) {
      assert.equal(req.headers().apikey, "synthetic-local-fixture");
      try {
        await route.fulfill({
          status: 200,
          json: await rpc(pathname.split("/").at(-1), req.postDataJSON()),
        });
      } catch (e) {
        await route.fulfill({
          status: e.code === "42501" ? 403 : 400,
          json: { message: e.message, code: e.code || "P0001" },
        });
      }
      return;
    }
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (
      !/^(?:index\.html|style\.css|app\.js|modules\/[a-z-]+\.js)$/.test(file)
    ) {
      await route.fulfill({ status: 404, body: "not found" });
      return;
    }
    if (file.startsWith("modules/")) modulePaths.add(file);
    const contentType = file.endsWith(".js")
      ? "application/javascript"
      : file.endsWith(".css")
        ? "text/css"
        : "text/html";
    await route.fulfill({
      status: 200,
      contentType,
      headers: {
        "Content-Security-Policy":
          "default-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:",
      },
      body:
        file === "modules/config.js" ? candidateConfig : read("web/" + file),
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const idle = () =>
    page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));
  const click = async (selector) => {
    await page.locator(selector).filter({ visible: true }).first().click();
    await idle();
  };
  const fill = async (selector, value) => page.locator(selector).fill(value);
  await page.goto(origin + "/");
  await page.locator("[data-product]").first().waitFor();
  assert.equal(await page.locator("[data-add]").first().isDisabled(), true);
  await fill("#search", "Synthetic product 42");
  await click("#searchForm button");
  assert((await page.locator("#products").innerText()).includes("42"));
  await click("[data-clear]");
  await page.selectOption("#categoryFilter", "lab");
  assert((await page.locator("#products").innerText()).includes("250"));
  await click("[data-clear]");
  await page.selectOption("#sort", "price-high");
  await click("[data-more]");
  await click("[data-product]");
  await page.getByText("Related products", { exact: true }).waitFor();
  await click("[data-close]");
  await click("[data-nav=login]");
  await page.locator("details summary").click();
  await fill("[data-role=admin] input[name=code]", "bad");
  await click("[data-role=admin] button.primary");
  assert(
    (await page.locator("#toast").innerText()).includes("Invalid demo session"),
  );
  await click("[data-create]");
  await page.locator("#modal .code").first().waitFor();
  const admin = await page.locator("#modal .code").nth(0).innerText(),
    buyer = await page.locator("#modal .code").nth(1).innerText();
  assert.equal(admin.length, 64);
  assert.equal(buyer.length, 64);
  assert.notEqual(admin, buyer);
  const snap = () => rpc("lab_snapshot", { p_token: admin });
  assert.equal((await snap()).products.length, 500);
  await page.locator("#modal [data-close]").last().click();
  await click("[data-nav=admin]");
  await page.getByText("Admin login required").waitFor();
  await click("[data-nav=store]");
  await page.locator('[data-add="1"]').first().waitFor();
  await click('[data-add="1"]');
  await click('[data-add="2"]');
  await click("[data-nav=cart]");
  await page.locator('[data-qty="1"]').fill("2");
  await page.locator('[data-qty="1"]').press("Tab");
  assert.equal(await page.locator('[data-qty="1"]').inputValue(), "2");
  await click('[data-remove="2"]');
  await click("[data-checkout]");
  await page.getByText("My test orders").waitFor();
  let s = await snap();
  assert.equal(s.orders.length, 1);
  const oid = s.orders[0].id;
  assert.equal(s.orders[0].total, 1002);
  assert.equal(s.products.find((p) => p.id === 1).stock, 8);
  await click("[data-switch=admin]");
  await click("[data-admin=orders]");
  await click('[data-order="' + oid + '"][data-action=confirm]');
  await click('[data-order="' + oid + '"][data-action=pay]');
  assert.equal((await snap()).orders[0].paid, true);
  await click('[data-order="' + oid + '"][data-action=cancel]');
  s = await snap();
  assert.equal(s.orders[0].status, "cancelled");
  assert.equal(s.products.find((p) => p.id === 1).stock, 10);
  await click("[data-admin=products]");
  await click("[data-new-product]");
  await fill("[name=title]", "Synthetic upload");
  await fill("[name=category]", "lab");
  await fill("[name=price]", "1200");
  await fill("[name=stock]", "3");
  await fill("textarea[name=description]", "Image test");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAZElEQVR4nO3PQQ3AIADAQEADEvEfJEwEj8uSnoJ23rPHny0d8KoBrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0B7QMc/AHoN54uvAAAAABJRU5ErkJggg==",
    "base64",
  );
  await page
    .locator("[name=photo]")
    .setInputFiles({ name: "tiny.png", mimeType: "image/png", buffer: png });
  await click("[data-form=product] button.primary");
  s = await snap();
  const item = s.products.find((p) => p.title === "Synthetic upload");
  assert(item, await page.locator("#toast").innerText());
  assert(item.image.startsWith("data:image/jpeg;base64,"));
  await fill("[data-form=adminsearch] input", "Synthetic upload");
  await click("[data-form=adminsearch] button");
  await click('[data-edit="' + item.id + '"]');
  await fill("[name=price]", "1300");
  await click("[data-form=product] button.primary");
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).price,
    1300,
  );
  await click('[data-visibility="' + item.id + '"]');
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).active,
    false,
  );
  await click('[data-visibility="' + item.id + '"]');
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).active,
    true,
  );
  await click('[data-delete="' + item.id + '"]');
  assert(!(await snap()).products.some((p) => p.id === item.id));
  await click("[data-admin=agent]");
  await click("[data-ask=sales]");
  await page.getByText("Mock paid sales:", { exact: false }).last().waitFor();
  await fill("[data-form=agent] input", "price #1 1500");
  await click("[data-form=agent] button");
  await click("[data-reject]");
  assert.equal((await snap()).products.find((p) => p.id === 1).price, 501);
  await fill("[data-form=agent] input", "দাম #1 1500");
  await click("[data-form=agent] button");
  await click("[data-approve]");
  assert.equal((await snap()).products.find((p) => p.id === 1).price, 1500);
  await click("[data-admin=maintenance]");
  await fill("[name=hero_title]", "Example banner");
  await page.locator("[name=maintenance]").check();
  await click("[data-form=site-settings] button.primary");
  assert.equal((await snap()).settings.maintenance, true);
  await click("[data-switch=buyer]");
  await page.getByText("Maintenance mode:", { exact: false }).first().waitFor();
  await click('[data-add="1"]');
  await click("[data-nav=cart]");
  assert.equal(await page.locator("[data-checkout]").isDisabled(), true);
  await click("[data-nav=account]");
  await click("[data-switch=admin]");
  await click("[data-admin=agent]");
  await fill("[data-form=agent] input", "maintenance off");
  await click("[data-form=agent] button");
  await click("[data-approve]");
  assert.equal((await snap()).settings.maintenance, false);
  assert.equal((await snap()).settings.hero_title, "Example banner");
  await click("[data-switch=buyer]");
  await page.reload();
  await page.getByText("Example banner", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await click("[data-nav=account]");
  await click("[data-logout]");
  await page.getByRole("heading",{name:"Welcome to SalesSathi Market"}).waitFor();
  await page.locator("details summary").click();
  await fill("[data-role=admin] input[name=code]", buyer);
  await click("[data-role=admin] button.primary");
  assert((await page.locator("#toast").innerText()).includes("not a admin"));
  await fill("[data-role=buyer] input[name=code]", buyer);
  await click("[data-role=buyer] button.primary");
  await page.getByText("Example banner", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  assert.equal(modulePaths.size, 16);
  console.log(
    "PASS: all 13 feature modules and main router, public browse/search/filter/sort/details, isolated login and role checks, cart/checkout, order confirmation/payment/cancellation, product CRUD/photo/hide/delete, Agent approve/cancel, maintenance, session reload and 390px mobile. No hosted traffic.",
  );
} finally {
  await browser.close();
  await db.close();
}
