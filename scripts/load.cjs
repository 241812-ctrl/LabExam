const { login, request } = require("./rehearsal.cjs"),
  fs = require("fs"),
  os = require("os"),
  { execFileSync } = require("child_process");
(async () => {
  const token = await login("director"),
    base = process.env.BASE_URL || "http://127.0.0.1:3000",
    prefix = "load-" + Date.now() + "-",
    rows = [],
    mix = Array.from({ length: 1000 }, (_, i) => i),
    site = (await request("api/search", token)).sites;
  let seed = 241812;
  for (let i = 999; i > 0; i--) {
    let j = (seed = (seed * 16807) % 2147483647) % (i + 1);
    [mix[i], mix[j]] = [mix[j], mix[i]];
  }
  const path = (i) => "api/night/" + prefix + (i % 100);
  for (let i = 0; i < 100; i++) await request(path(i), token);
  let index = 0,
    lost,
    restored;
  const start = Date.now();
  async function client() {
    while (index < 1000) {
      const i = mix[index++],
        write = i < 100,
        t = performance.now(),
        r = { i, write, at: Date.now() };
      try {
        const res = await fetch(base + "/" + path(i), {
          signal: AbortSignal.timeout(8000),
          method: write ? "POST" : "GET",
          headers: {
            authorization: "Bearer " + token,
            "content-type": "application/json",
          },
          body: write
            ? JSON.stringify({
                action: "plan",
                version: 0,
                key: "k" + i,
                sites: site,
              })
            : undefined,
        });
        await res.arrayBuffer();
        Object.assign(r, {
          status: res.status,
          node: res.headers.get("x-node"),
          request: res.headers.get("x-request-id"),
          ok: res.ok,
        });
      } catch (e) {
        r.error = e.name;
      }
      r.ms = performance.now() - t;
      rows.push(r);
      if (rows.length === 100 && process.argv.includes("--interrupt")) {
        execFileSync("docker", ["compose", "kill", "-s", "SIGKILL", "west"]);
        lost = Date.now();
      }
    }
  }
  await Promise.all(Array.from({ length: 20 }, client));
  const elapsed = Date.now() - start;
  if (lost) {
    await new Promise((r) => setTimeout(r, 23000));
    fs.writeFileSync(
      "alert.json",
      await (await fetch("http://127.0.0.1:9090/api/v1/alerts")).text(),
    );
    execFileSync("docker", ["compose", "up", "-d", "--wait", "west"]);
    restored = Date.now();
  }
  const journal = [];
  for (let i = 0; i < 100; i++) {
    const events = await request(path(i) + "/events", token);
    journal.push({
      i,
      keys: events.map((e) => e.key),
      ack: rows.find((r) => r.i === i).ok || false,
    });
  }
  const reads = rows
      .filter((r) => r.ok && !r.write)
      .map((r) => r.ms)
      .sort((a, b) => a - b),
    rank = (p) => reads[Math.ceil(reads.length * p) - 1];
  const summary = {
    prefix,
    cpu: os.cpus()[0].model,
    cores: os.cpus().length,
    ram: os.totalmem(),
    start,
    elapsed,
    lost,
    restored,
    ops: 1e6 / elapsed,
    p50: rank(0.5),
    p95: rank(0.95),
    errors: rows.filter((r) => !r.ok).length,
    timeouts: rows.filter((r) => r.error === "TimeoutError").length,
    conflicts: rows.filter((r) => r.status === 409).length,
    accepted: journal.filter((r) => r.keys[0] === "k" + r.i).length,
    nodes: Object.fromEntries(
      [...new Set(rows.map((r) => r.node))].map((n) => [
        n,
        rows.filter((r) => r.node === n).length,
      ]),
    ),
  };
  console.log(summary);
  fs.writeFileSync(
    prefix + "results.json",
    JSON.stringify({ summary, rows, journal }),
  );
  if (
    !lost &&
    (summary.errors >= 10 || summary.p95 >= 500 || summary.accepted !== 100)
  )
    process.exitCode = 1;
})();
