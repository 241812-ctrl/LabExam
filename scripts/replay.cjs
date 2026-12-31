const assert = require("node:assert/strict"),
  { decide, view, opening, validatePayload } = require("../dist/night");
const data = JSON.parse(require("fs").readFileSync(process.argv[2])),
  events = data.events || data,
  n = Number(process.argv[3] ?? events.length);
assert(Number.isInteger(n) && n >= 0 && n <= events.length);
const { world, model, release } = events[0]?.snapshot || data.publication;
let state = { ...opening(), world, model, release };
const plain = (x) => JSON.parse(JSON.stringify(x));
for (let i = 0; i < n; i++) {
  const e = events[i];
  try {
    assert.equal(e.version, i + 1);
    assert.equal(e.key, e.command.key);
    validatePayload(e.command, e.actor);
    state = decide(state, e.command, e.actor);
    assert.deepEqual(plain(state), e.snapshot);
  } catch (err) {
    throw Error(
      "First divergence at v" + (i + 1) + " " + err.message.slice(0, 200),
    );
  }
}
const result = view(state);
if (n === events.length && data.publication)
  assert.deepEqual(plain(result), data.publication);
console.log(
  result.phase,
  n,
  result.verdict,
  result.posterior.map((h) => [h.id, h.p]),
);
