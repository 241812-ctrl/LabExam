const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch(
    process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : process.platform === "win32"
        ? { channel: "msedge" }
        : {},
  );
  try {
    const id = "browser-" + Date.now(),
      base =
        (process.env.BASE_URL || "http://127.0.0.1:3000") + "/?campaign=" + id;
    async function session(role, route, width) {
      const p = await b.newPage({ viewport: { width, height: 900 } });
      p.setDefaultTimeout(16000);
      p.on("pageerror", (e) => console.error(e.message));
      await p.goto(base + "#/" + route);
      await p.locator("select").selectOption(role);
      await p
        .locator("input")
        .fill(process.env[role.toUpperCase() + "_PASSWORD"] || role + "-local");
      await p.getByText("Sign in").click();
      await p.getByText(/No saved sites/).waitFor();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      return p;
    }
    const d = await session("director", "", 1366),
      o = await session("observer", "capture", 390),
      a = await session("analyst", "evidence", 1366);
    await d.getByLabel("Select Bannu").check();
    await d.getByText("Save plan", { exact: true }).click();
    await d.getByText("Lock saved plan").click();
    await d.getByText(/Live \/ v2/).waitFor();
    console.log("Director saved and locked");
    await o.getByLabel("Signal").selectOption("HIT");
    await o.locator("[name=start]").fill("-500");
    await o.locator("[name=end]").fill("500");
    await o.reload();
    await o.locator("[name=start]").waitFor();
    assert.equal(await o.locator("[name=start]").inputValue(), "-500");
    await o.getByText("Submit revision 1").click();
    await o.getByText(/HIT v1/).waitFor();
    console.log("Observer recovered and submitted");
    await a.getByText(/HIT r1/).waitFor();
    await a.getByRole("button", { name: "v2", exact: true }).click();
    await a.getByText(/Historical/).waitFor();
    await d.getByRole("link", { name: "Observe" }).click();
    await d.getByText("Seal campaign").click();
    await d.getByText(/Sealed \/ v4/).waitFor();
    await a.getByText(/Historical .*v2/).waitFor();
    await a.getByText("Live", { exact: true }).click();
    await a
      .getByText(/Sealed .*v4/)
      .first()
      .waitFor();
    console.log("Analyst verified historical and sealed views", id);
  } finally {
    await b.close();
  }
})();
