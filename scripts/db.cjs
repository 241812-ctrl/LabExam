const { execFileSync, spawn } = require("node:child_process"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const docker = (...args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    maxBuffer: 64000000,
  }).trim();
const cmd = [
  "compose",
  "exec",
  "-T",
  "db",
  "psql",
  "-U",
  "sky",
  "-At",
  "-v",
  "ON_ERROR_STOP=1",
  "-c",
];
const sql = (q) => docker(...cmd, q);
(async () => {
  const proc = spawn("docker", [
    ...cmd,
    "BEGIN;SELECT pg_advisory_xact_lock(hashtext('proof'));SELECT pg_sleep(4);COMMIT",
  ]);
  await new Promise((r) => setTimeout(r, 1200));
  console.log(
    "unrelated lock",
    sql("SELECT pg_try_advisory_xact_lock(hashtext('other'))"),
  );
  assert.throws(
    () =>
      sql(
        "SET lock_timeout='300ms';SELECT pg_advisory_xact_lock(hashtext('proof'))",
      ),
    /lock timeout/,
  );
  console.log("same campaign timed out as expected");
  await new Promise((r) => setTimeout(r, 3300));
  console.log(
    sql(
      "BEGIN;CREATE TEMP TABLE sample (LIKE decision INCLUDING INDEXES);INSERT INTO sample SELECT i,'c'||(i/100),i%100+1,'director','k'||i,'{}','{}','now' FROM generate_series(1,100000) i;ANALYZE sample;EXPLAIN ANALYZE SELECT snapshot FROM sample WHERE campaign='c500' AND version=42;ROLLBACK",
    ),
  );
  const name = "review-" + Date.now();
  docker(
    "run",
    "--rm",
    "-d",
    "--network",
    "none",
    "--name",
    name,
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "-e",
    "POSTGRES_USER=sky",
    "postgres:17-alpine",
  );
  try {
    const dump = docker(
      "compose",
      "exec",
      "-T",
      "db",
      "pg_dump",
      "-U",
      "sky",
      "--no-owner",
      "sky",
    );
    await new Promise((r) => setTimeout(r, 6000));
    execFileSync(
      "docker",
      ["exec", "-i", name, "psql", "-q", "-v", "ON_ERROR_STOP=1", "-U", "sky"],
      { input: dump, maxBuffer: 64000000 },
    );
    const data = require("../exports/network-241812.json");
    const q =
      "SELECT json_agg(json_build_object('version',version,'key',key,'actor',actor,'command',command::json,'snapshot',snapshot::json) ORDER BY version) FROM decision WHERE campaign='network-241812'";
    data.events = JSON.parse(
      docker("exec", name, "psql", "-U", "sky", "-Atc", q),
    );
    fs.writeFileSync("exports/restore.json", JSON.stringify(data));
    console.log(
      docker(
        "exec",
        name,
        "psql",
        "-U",
        "sky",
        "-Atc",
        "SELECT count(*) FROM decision",
      ),
    );
    console.log(
      execFileSync(
        process.execPath,
        ["scripts/replay.cjs", "exports/restore.json"],
        { encoding: "utf8" },
      ),
    );
  } finally {
    docker("stop", name);
  }
})();
