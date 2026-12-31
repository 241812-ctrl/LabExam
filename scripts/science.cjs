const {
    sky,
    model,
    search,
    evaluate,
    validate,
    infer,
    probability,
  } = require("../dist/sky"),
  { compare } = require("../dist/compare"),
  fs = require("fs");
const small = validate({
  ...sky,
  limit: 2,
  budget: 4,
  stations: sky.stations.slice(0, 6).map((s, i) => ({
    ...s,
    zone: "W",
    cost: i < 2 ? 2 : 5,
    y: i === 0 ? -7 : -5,
  })),
  hypotheses: [-6, 0, 8].map((centre, i) => ({
    id: "ABC"[i],
    centre,
    radius: 5,
    weight: [4, 3, 3][i],
  })),
});
const debate = ["W", "N"].map((zone) => {
  const world = structuredClone(small);
  world.stations[1].zone = zone;
  return {
    world,
    plans: [["Astore"], ["Bannu"], ["Astore", "Bannu"]].map((a) =>
      evaluate(world, a),
    ),
    winner: search(world),
  };
});
const large = validate({
  ...sky,
  limit: 6,
  budget: 50,
  stations: Array.from({ length: 18 }, (_, i) => ({
    ...sky.stations[i % 12],
    id: "s" + i,
  })),
  hypotheses: Array.from({ length: 10 }, (_, i) => ({
    ...sky.hypotheses[i % 7],
    id: "h" + i,
  })),
});
const t = performance.now(),
  max = search(large),
  ms = performance.now() - t;
const ref = compare([], 0),
  extra = compare([], 1),
  exclude = compare([ref.optimum.sites[0]], 0);
const reports = require("../data/meridian.json").filter(
  (x) => x.action === "report" && !(x.station === "Gul" && x.revision === 1),
);
const cloud = infer(
  sky,
  reports.map((r) => ({ ...r, kind: "CLOUD" })),
);
const effects = reports.map((r) => [
  r.station,
  infer(
    sky,
    reports.filter((x) => x !== r),
  ).find((h) => h.id === "H4").p,
]);
const summary = (p) => p && [p.sites.join(" "), p.cost, p.score, p.examined];
console.log({
  ms,
  count: max.examined,
  debate: debate.map((d) => summary(d.winner)),
  optimum: summary(ref.optimum),
  greedy: summary(ref.greedy),
  constant: summary(ref.constant),
  threshold: summary(ref.threshold),
  extra: summary(extra.optimum),
  exclude: summary(exclude.optimum),
  effects,
  dev: model.development.map((m) => [m.name, m.brier]),
  test: model.evaluation.map((m) => [m.name, m.brier]),
});
fs.writeFileSync(
  "evidence/science.json",
  JSON.stringify(
    { debate, large: { ms, max }, ref, extra, exclude, effects, cloud },
    null,
    2,
  ),
);
