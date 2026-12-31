const fs = require("fs"),
  path = require("path"),
  os = require("os"),
  { spawn } = require("child_process"),
  assert = require("assert/strict");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "umbra-"));
fs.mkdirSync(path.join(dir, "data"));
const sky = require("../tests/reference.json");
for (const f of ["model", "nights"])
  fs.copyFileSync("data/" + f + ".json", path.join(dir, "data", f + ".json"));
const base = "http://127.0.0.1:31812";
process.env.BASE_URL = base;
const { request, login } = require("./rehearsal.cjs");
async function check(budget) {
  fs.writeFileSync(
    path.join(dir, "data", "sky.json"),
    JSON.stringify({ ...sky, budget }),
  );
  const proc = spawn(process.execPath, [path.resolve("dist/main.js")], {
    cwd: dir,
    env: {
      ...process.env,
      DATABASE_URL: "",
      REDIS_URL: "",
      PORT: "31812",
      DB_FILE: "lab.sqlite",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error("Startup timeout")), 15000);
      proc.stdout.on("data", (d) => {
        if (String(d).includes("successfully started")) {
          clearTimeout(t);
          resolve();
        }
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 800));
    const token = await login("director"),
      plan = await request("api/search", token);
    if (budget === 14)
      await request("api/night/original", token, {
        action: "plan",
        key: "one",
        sites: plan.sites,
        version: 0,
      });
    const old = await request("api/night/original", token);
    assert.equal(old.world.budget, 14);
    assert.equal(plan.examined, budget === 14 ? 996 : 1173);
    console.log({
      budget,
      examined: plan.examined,
      sites: plan.sites,
      frozen: old.world.budget,
    });
  } finally {
    if (proc.exitCode === null) {
      proc.kill();
      await new Promise((r) => proc.once("exit", r));
    }
  }
}
check(14).then(() => check(15));
