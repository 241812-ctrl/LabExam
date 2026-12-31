const rows = require("../data/nights.json");
const x = (s) => [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
const w = [0, 0, 0, 0];
const predict = (s) =>
  1 / (1 + Math.exp(-x(s).reduce((a, b, i) => a + b * w[i], 0)));
const train = rows.filter((r) => r.night <= 75);
for (let epoch = 0; epoch < 160; epoch++)
  for (const s of train) {
    let delta = s.usable - predict(s);
    x(s).forEach((v, i) => (w[i] += 0.025 * v * delta));
  }

const mean = (a, f) =>
  a.length ? a.reduce((n, r) => n + f(r), 0) / a.length : null;
const constant = mean(train, (s) => s.usable),
  bin = (s) => Math.min(4, Math.floor(s.cloud / 20));
const table = Array.from(
  { length: 5 },
  (_, i) =>
    mean(
      train.filter((s) => bin(s) == i),
      (s) => s.usable,
    ) ?? constant,
);
const methods = {
  logit: predict,
  constant: () => constant,
  table: (s) => table[bin(s)],
};
const measure = (a) =>
  Object.entries(methods).map(([name, f]) => {
    function stats(b) {
      return {
        count: b.length,
        forecast: mean(b, f),
        observed: mean(b, (s) => s.usable),
      };
    }
    return {
      name,
      ...stats(a),
      brier: mean(a, (s) => (f(s) - s.usable) ** 2),
      bands: Array.from({ length: 5 }, (_, i) =>
        stats(a.filter((s) => Math.min(4, Math.floor(f(s) * 5)) === i)),
      ),
    };
  });
const development = measure(
  rows.filter((s) => s.night > 75 && s.night <= 90),
).sort((a, b) => a.brier - b.brier);
const selected = development[0].name,
  test = rows.filter((s) => s.night > 90),
  evaluation = measure(test);
const model = {
  version: selected + "-2",
  selected,
  w,
  constant,
  table,
  features: ["1", "cloud/100", "humidity/100", "wind/25"],
  split: "1-75 fit 76-90 select 91-120 test",
  seed: "fixed file order",
  command: "npm run train",
  development,
  evaluation,
  brier: evaluation.find((m) => m.name === selected).brier,
};
require("fs").writeFileSync("data/model.json", JSON.stringify(model, null, 2));
console.log(selected, model.brier);
