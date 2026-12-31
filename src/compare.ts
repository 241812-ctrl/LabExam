import { BadRequestException } from "@nestjs/common";
import { evaluate, probability, search, sky, infer, model } from "./sky";
import { State } from "./night";
export function compare(
  exclude: string[],
  extra: number,
  skyData = sky,
  m = model,
) {
  if (![0, 1].includes(extra))
    throw new BadRequestException("Invalid budget adjustment");
  const world = { ...skyData, budget: skyData.budget + extra };
  let left = world.budget;
  const ids: string[] = [];
  for (const s of [...world.stations].sort(
    (a, b) => probability(b, m) - probability(a, m) || (a.id < b.id ? -1 : 1),
  )) {
    if (ids.length === world.limit) break;
    if (exclude.includes(s.id) || s.cost > left) continue;
    ids.push(s.id);
    left -= s.cost;
  }
  const optimum = search(world, exclude, m);
  const greedy = evaluate(world, ids, m);
  return {
    budget: world.budget,
    constant: search(world, exclude, { ...m, selected: "constant" }),
    threshold: (() => {
      const sites = ids.filter(
        (id) =>
          probability(
            world.stations.find((s) => s.id === id)!,
            m,
          ) > 0.7,
      );
      return sites.length ? evaluate(world, sites, m) : null;
    })(),
    optimum,
    greedy,
    difference: optimum.score - greedy.score,
  };
}
export function review(s: State, omit?: string) {
  const reports = s.reports.filter((r) => r.station !== omit);
  const ranking = infer(s.world, omit === "*" ? [] : reports);
  const clear =
    omit === "*" ? 0 : reports.filter((r) => r.kind !== "CLOUD").length;
  return {
    ranking,
    clear,
    verdict: clear >= 2 && ranking[0].p >= 0.8 ? ranking[0].id : "Inconclusive",
  };
}
