const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 1300 } });
    await p.goto("http://127.0.0.1:3100/login");
    await p.locator("input[name=user]").fill("admin");
    await p.locator("input[name=password]").fill(process.env.GRAFANA_PASSWORD);
    await p.locator("button[type=submit]").click();
    await p.waitForURL((u) => !u.pathname.includes("login"));
    await p.goto("http://127.0.0.1:3100/d/umbra/umbra?from=now-15m&to=now");
    await p.waitForTimeout(8000);
    console.log((await p.locator("body").innerText()).slice(-600));
    await p.screenshot({ path: "evidence/dashboard.png" });
  } finally {
    await b.close();
  }
})();
