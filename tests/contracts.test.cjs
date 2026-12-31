// Keep the reference assertions stable when the examiner changes sky.json.
Object.assign(require("../dist/sky").sky, require("./reference.json"));
const test = require("node:test"),
  assert = require("node:assert/strict"),
  {
    validate,
    sky,
    chord,
    infer,
    evaluate,
    search,
    probability,
  } = require("../dist/sky"),
  { opening, decide, validatePayload } = require("../dist/night");
for (const [name, mutate] of Object.entries({
  speed: (w) => (w.speed = 0),
  weight: (w) => (w.hypotheses[0].weight = -1),
  radius: (w) => (w.hypotheses[1].radius = 0),
  duplicate: (w) => (w.stations[0] = w.stations[1]),
  wind: (w) => (w.stations[0].wind = -1),
  humidity: (w) => (w.stations[1].humidity = 101),
  cost: (w) => (w.stations[0].cost = 0),
  coordinate: (w) => (w.stations[0].x = Infinity),
  limit: (w) => (w.limit = 7),
  budget: (w) => (w.budget = 1),
}))
  test("reject " + name, () => {
    const w = structuredClone(sky);
    mutate(w);
    assert.throws(() => validate(w));
  });
test("tangent", () =>
  assert.equal(chord({ x: 0, y: 4 }, { centre: 0, radius: 4 }, 8), null));
test("negative half", () =>
  assert.equal(
    chord({ x: 0, y: 0 }, { centre: 0, radius: 3 }, 2000).start,
    -1,
  ));
test("tiny chord", () =>
  assert(
    chord({ x: 0, y: 0 }, { centre: 0, radius: 0.00001 }, 8).duration > 0,
  ));
test("no available sites", () =>
  assert.throws(() =>
    search(
      sky,
      sky.stations.map((s) => s.id),
    ),
  ));
const live = { ...opening(), phase: "Live", sites: ["Dadu", "Gul"] },
  r = {
    key: "r",
    version: 0,
    station: "Gul",
    action: "report",
    kind: "HIT",
    revision: 1,
    start: -1325,
    end: 1175,
  };
test("signed offset", () =>
  assert.equal(
    infer(sky, [r]).find((h) => h.id === "H4").factors[0].likelihood,
    0.98,
  ));
test("equal readings", () =>
  assert.throws(() => validatePayload({ ...r, end: r.start }, "observer")));
test("first revision", () =>
  assert.throws(() => decide(live, { ...r, revision: 2 }, "observer")));
test("partial seal", () =>
  assert.throws(() =>
    decide(
      decide(live, r, "observer"),
      { action: "seal", version: 1 },
      "director",
    ),
  ));
test("cloud neutral", () =>
  assert.deepEqual(
    infer(sky, [{ station: "Gul", kind: "CLOUD" }]).map((h) => h.p),
    infer(sky, []).map((h) => h.p),
  ));
test("extreme timings", () => {
  const p = infer(
    { ...sky, hypotheses: sky.hypotheses.map((h) => ({ ...h, radius: 30 })) },
    [{ ...r, start: -60000, end: 60000 }],
  );
  assert(Math.abs(1 - p.reduce((t, h) => t + h.p, 0)) < 1e-6);
});
test("identical disks retain odds", () => {
  const [a, b] = infer(
    {
      ...sky,
      hypotheses: [1, 2].map((weight) => ({
        weight,
        id: String(weight),
        centre: 0,
        radius: 10,
      })),
    },
    [r],
  );
  assert(Math.abs(a.p / b.p - 2) < 1e-9);
});
test("seed 241812 bitmask oracle", () => {
  let seed = 241812;
  for (let round = 0; round < 10; round++) {
    const w = {
      ...sky,
      limit: 3,
      budget: 7,
      stations: sky.stations.slice(0, 6).map((s) => ({
        ...s,
        y: ((seed = (seed * 16807) % 2147483647) % 31) - 15,
      })),
    };
    const plans = [];
    for (let mask = 1; mask < 64; mask++) {
      const a = w.stations.filter((_, i) => mask & (1 << i)),
        cost = a.reduce((n, s) => n + s.cost, 0);
      if (a.length > 3 || cost > 7) continue;
      let score = 0;
      for (const h of w.hypotheses)
        for (const k of w.hypotheses)
          if (h.id < k.id) {
            let miss = 1;
            for (const z of new Set(a.map((s) => s.zone))) {
              const hit = (s, d) => Math.abs(s.y - d.centre) < d.radius;
              miss *=
                1 -
                Math.max(
                  0,
                  ...a
                    .filter((s) => s.zone === z && hit(s, h) !== hit(s, k))
                    .map((s) => probability(s)),
                );
            }
            score += ((1 - miss) * h.weight * k.weight) / 10000;
          }
      plans.push({ score, cost, sites: a.map((s) => s.id).sort() });
    }
    const best = plans.sort((a, b) =>
        Math.abs(a.score - b.score) > 1e-9
          ? b.score - a.score
          : a.cost - b.cost ||
            a.sites.length - b.sites.length ||
            (a.sites.join() < b.sites.join() ? -1 : 1),
      )[0],
      actual = search(w);
    assert.deepEqual(actual.sites, best.sites);
    assert(Math.abs(actual.score - best.score) < 1e-10);
  }
});
