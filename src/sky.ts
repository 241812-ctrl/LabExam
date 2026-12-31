import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
export type Station = {
  id: string;
  x: number;
  y: number;
  zone: string;
  cost: number;
  clock: number;
  cloud: number;
  humidity: number;
  wind: number;
};
export type Body = {
  id: string;
  centre: number;
  radius: number;
  weight: number;
};
export type Sky = {
  speed: number;
  budget: number;
  limit: number;
  stations: Station[];
  hypotheses: Body[];
};
export type Report = {
  station: string;
  kind: "HIT" | "MISS" | "CLOUD";
  start?: number;
  end?: number;
  revision: number;
};
export const read = (name: string) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
export function validate(w: Sky) {
  function check(ok: any, msg: string) {
    if (!ok) throw new Error("Invalid " + msg);
  }
  check(Number.isFinite(w.speed) && w.speed > 0, "speed");
  check(Number.isFinite(w.budget) && w.budget > 0, "budget");
  check(Number.isInteger(w.limit) && w.limit >= 1 && w.limit <= 6, "limit");
  for (const [list, min, max, name] of [
    [w.stations, 6, 18, "stations"],
    [w.hypotheses, 3, 10, "disks"],
  ] as const) {
    check(
      Array.isArray(list) && list.length >= min && list.length <= max,
      name,
    );
    const ids = new Set();
    for (const s of list) {
      check(
        typeof s?.id === "string" &&
          s.id.trim() &&
          !s.id.includes(",") &&
          !ids.has(s.id),
        name + " identifier " + s?.id,
      );
      ids.add(s.id);
    }
  }
  for (const s of w.stations) {
    for (const k of [
      "x",
      "y",
      "clock",
      "cost",
      "cloud",
      "humidity",
      "wind",
    ] as const)
      check(Number.isFinite(s[k]), s.id + " " + k);
    check(s.cost > 0, s.id + " cost");
    check(typeof s.zone === "string" && s.zone.trim(), s.id + " zone");
    check(
      s.wind >= 0 &&
        s.cloud >= 0 &&
        s.cloud <= 100 &&
        s.humidity >= 0 &&
        s.humidity <= 100,
      s.id + " weather",
    );
  }
  check(
    w.stations.some((s) => s.cost <= w.budget),
    "budget affordability",
  );
  for (const h of w.hypotheses)
    check(
      [h.centre, h.radius, h.weight].every(Number.isFinite) &&
        h.radius > 0 &&
        h.weight > 0,
      h.id + " disk parameters",
    );
  return w;
}
export const sky = validate(read("sky"));
export const model = read("model");
export function probability(s: Station, m = model, method = m.selected) {
  if (method === "constant") return Number(m.constant);
  if (method === "table")
    return Number(m.table[Math.min(4, Math.floor(s.cloud / 20))]);
  const x = [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
  const z = x.reduce((a, b, i) => a + b * m.w[i], 0);
  return 1 / (1 + Math.exp(-z));
}
export function chord(s: Station, h: Body, v: number) {
  const square = h.radius ** 2 - (s.y - h.centre) ** 2;
  if (square <= 0) return null;
  const half = Math.sqrt(square);
  return {
    duration: (2000 * half) / v,
    start: Math.round((1000 * (s.x - half)) / v),
    end: Math.round((1000 * (s.x + half)) / v),
  };
}
export function evaluate(world: Sky, ids: string[], m = model) {
  const sites = world.stations.filter((s) => ids.includes(s.id));
  const cost = sites.reduce((n, s) => n + s.cost, 0);
  if (
    !sites.length ||
    sites.length !== ids.length ||
    cost > world.budget ||
    sites.length > world.limit
  )
    throw new BadRequestException("Invalid deployment");
  const total = world.hypotheses.reduce((n, h) => n + h.weight, 0);
  let score = 0;
  const pairs = [];
  for (const a of world.hypotheses)
    for (const b of world.hypotheses) {
      if (a.id >= b.id) continue;
      const distinguishing = sites.filter(
        (s) => !!chord(s, a, world.speed) !== !!chord(s, b, world.speed),
      );
      const zones: Record<string, number> = Object.create(null);
      for (const s of distinguishing)
        zones[s.zone] = Math.max(zones[s.zone] || 0, probability(s, m));
      const p = 1 - Object.values(zones).reduce((v, q) => v * (1 - q), 1);
      const gain = (p * a.weight * b.weight) / (total * total);
      pairs.push({
        zones,
        p,
        left: a.id,
        right: b.id,
        sites: distinguishing.map((s) => s.id),
        gain,
      });
      score += gain;
    }
  return { sites: sites.map((s) => s.id).sort(), cost, score, pairs };
}
export function search(world: Sky, excluded: string[] = [], m = model) {
  const pool = world.stations.filter((s) => !excluded.includes(s.id));
  const plans: { sites: string[]; score: number; cost: number }[] = [];
  let max = -Infinity;
  let examined = 0;
  function visit(from: number, ids: string[], cost: number) {
    if (ids.length) {
      const { sites, score, cost: price } = evaluate(world, ids, m);
      examined++;
      max = Math.max(max, score);
      plans.push({ sites, score, cost: price });
    }
    if (ids.length === world.limit) return;
    for (let i = from; i < pool.length; i++) {
      const s = pool[i];
      if (s.cost + cost <= world.budget)
        visit(i + 1, [...ids, s.id], s.cost + cost);
    }
  }
  visit(0, [], 0);
  const best = plans
    .filter((p) => max - p.score <= 1e-9)
    .sort(
      (a, b) =>
        a.cost - b.cost ||
        a.sites.length - b.sites.length ||
        (a.sites.join("\0") < b.sites.join("\0") ? -1 : 1),
    )[0];
  if (!best) throw new BadRequestException("No deployment");
  return { ...evaluate(world, best.sites, m), examined };
}
export function infer(world: Sky, reports: Report[]) {
  const rows = world.hypotheses.map((h) => {
    let value = Math.log(h.weight);
    const factors = reports.map((r) => {
      const station = world.stations.find((s) => s.id === r.station)!;
      const prediction = chord(station, h, world.speed);
      let log = 0;
      if (r.kind === "HIT" && prediction) {
        const a = r.start! - station.clock - prediction.start,
          b = r.end! - station.clock - prediction.end;
        log = Math.log(0.98) + -(a * a + b * b) / (2 * 200 ** 2);
      } else if (r.kind === "HIT") log = Math.log(0.02);
      else if (r.kind === "MISS") log = Math.log(prediction ? 0.02 : 0.98);
      value += log;
      const likelihood = Math.exp(log);
      return { station: r.station, prediction, log, likelihood };
    });
    return { ...h, value, factors };
  });
  const peak = Math.max(...rows.map((r) => r.value));
  for (const r of rows) r.value = Math.exp(r.value - peak);
  const sum = rows.reduce((a, h) => a + h.value, 0);
  return rows
    .map((h) => ({ ...h, p: h.value / sum }))
    .sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
}
