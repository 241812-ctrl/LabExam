const { execFileSync } = require("child_process"),
  { login, request } = require("./rehearsal.cjs"),
  assert = require("assert/strict");
const docker = (...args) =>
  execFileSync("docker", ["compose", ...args], { encoding: "utf8" }).trim();
(async () => {
  const base = process.env.BASE_URL,
    path = "api/night/network-241812",
    token = await login("analyst");
  const nodes = new Set();
  for (let i = 0; i < 12; i++) {
    const t = performance.now(),
      r = await fetch(base + "/" + path + "?at=4", {
        headers: { authorization: "Bearer " + token },
      });
    const data = await r.json();
    assert.equal(data.version, 4);
    nodes.add(r.headers.get("x-node"));
    console.log(
      r.headers.get("x-node"),
      data.version,
      (performance.now() - t).toFixed(2),
      "ms",
    );
  }
  console.log("nodes", nodes.size);
  console.log(
    "TTL",
    docker(
      "exec",
      "-T",
      "cache",
      "redis-cli",
      "ttl",
      "umbra:v2:network-241812:4",
    ),
  );
  const previous = await request(path, token);
  try {
    docker("stop", "cache");
    const director = await login("director");
    const next = await request("api/night/fallback-" + Date.now(), director, {
      action: "plan",
      key: "fallback",
      sites: ["Dadu"],
      version: 0,
    });
    assert.equal(next.version, 1);
    assert.deepEqual(await request(path, token), previous);
    console.log("Redis offline: write and sealed read verified");
  } finally {
    docker("start", "cache");
  }
  const image = execFileSync(
    "docker",
    ["image", "inspect", "umbra:local", "--format", "{{.Id}}"],
    { encoding: "utf8" },
  ).trim();
  console.log("known good", image);

  execFileSync("docker", ["build", "-t", "umbra:rejected-241812", "-"], {
    input: "FROM umbra:local\nENV RELEASE=bad-candidate\n",
  });
  try {
    docker(
      "-f",
      "compose.yaml",
      "-f",
      "ops/failure.yaml",
      "up",
      "--no-build",
      "--no-deps",
      "--wait",
      "-d",
      "east",
    );
    const health = JSON.parse(
      docker(
        "exec",
        "-T",
        "east",
        "node",
        "-e",
        "fetch('http://127.0.0.1:3000/health').then(r=>r.text()).then(console.log)",
      ),
    );
    assert.equal(health.release, "bad-candidate");
    console.log("Rejected unexpected release", health.release);
  } finally {
    docker(
      "up",
      "--no-build",
      "--force-recreate",
      "--no-deps",
      "--wait",
      "-d",
      "east",
    );
    docker("exec", "-T", "edge", "nginx", "-s", "reload");
  }
  await new Promise((r) => setTimeout(r, 3000));
  for (let i = 0; i < 6; i++) {
    const r = await fetch(base + "/" + path, {
      headers: { authorization: "Bearer " + token, connection: "close" },
    });
    assert.deepEqual(await r.json(), previous);
    console.log(
      "Known good image restored",
      r.headers.get("x-node"),
      previous.version,
      previous.verdict,
    );
  }
})();
