const { login } = require("./rehearsal.cjs"),
  assert = require("node:assert/strict");
(async () => {
  const d = await login("director"),
    a = await login("analyst"),
    o = await login("observer"),
    url =
      (process.env.BASE_URL || "http://127.0.0.1:3000") +
      "/api/night/race-" +
      Date.now();
  async function send(token, status, body, path = "") {
    const r = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const v = await r.json();
    assert(
      [status].flat().includes(r.status),
      r.status + " " + JSON.stringify(v).slice(0, 100),
    );
    console.log(
      r.status,
      r.headers.get("x-node"),
      r.headers.get("x-request-id"),
      v.version ?? "-",
      body?.key || path,
    );
    return { status: r.status, v, body };
  }
  const plan = { action: "plan", key: "a", version: 0, sites: ["Dadu", "Gul"] };
  await send("", 401);
  await send(a, 403, plan);
  await send(d, 400, { ...plan, kind: "MISS" });
  const race = await Promise.all(
    ["a", "b"].map((key) => send(d, [201, 409], { ...plan, key })),
  );
  assert.equal(race.filter((x) => x.status === 201).length, 1);
  const win = race.find((x) => x.status === 201);
  for (let i = 0; i < 2; i++) assert.equal((await send(a, 200)).v.version, 1);
  await send(d, 201, { action: "lock", key: "l", version: 1 });
  assert.equal((await send(a, 200)).v.version, 2);
  assert.deepEqual(
    (await send(d, 201, { ...win.body, sites: ["Gul", "Dadu"] })).v,
    win.v,
  );
  await send(d, 409, { ...win.body, sites: ["Dadu"] });
  const report = {
    action: "report",
    key: "r",
    version: 2,
    station: "Dadu",
    revision: 1,
    kind: "MISS",
  };
  await send(o, 400, { ...report, start: 1 });
  await send(o, 409, { ...report, revision: 2 });
  await send(o, 201, report);
  await send(d, 409, { action: "seal", key: "s", version: 3 });
  for (let i = 0; i < 2; i++)
    assert.deepEqual((await send(a, 200, null, "?at=1")).v, win.v);
  await send(a, 400, null, "?at=4");
  assert.equal((await send(a, 200, null, "?at=0")).v.version, 0);
  assert.equal((await send(a, 200, null, "/events")).v.length, 3);
})();
