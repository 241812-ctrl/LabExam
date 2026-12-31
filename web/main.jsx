import React, {
  useState,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route, NavLink } from "react-router-dom";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
const api = async (path, body) => {
  if (/^api\/(sky|score|search|compare)\b/.test(path))
    path +=
      (path.includes("?") ? "&" : "?") +
      "campaign=" +
      (sessionStorage.campaign || "eclipse");
  const r = await fetch("/" + path, {
    signal: AbortSignal.timeout(8000),
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (r.status === 401 && path !== "login") {
    sessionStorage.expired = "1";
    delete sessionStorage.token;
    delete sessionStorage.role;
    location.reload();
  }
  if (!r.ok)
    throw Object.assign(
      Error(
        r.status === 401
          ? "Invalid or expired login. Sign in again."
          : data.message || r.statusText,
      ),
      { status: r.status },
    );
  return data;
};
const selection = createSlice({
  name: "selection",
  initialState: [],
  reducers: {
    toggle: (list, { payload: s }) =>
      list.includes(s) ? list.filter((i) => i !== s) : [...list, s],
    set: (_, a) => a.payload,
  },
});
const store = configureStore({ reducer: selection.reducer });
const Night = createContext(null);
const pct = (n) => (100 * n).toFixed(1) + "%";
function useNight(id) {
  const [night, set] = useState(null),
    [error, fail] = useState("");
  const refresh = () =>
    api(
      "api/night/" + id + (at === null ? "" : "?at=" + encodeURIComponent(at)),
    )
      .then((s) => {
        set((old) => (old?.version > s.version ? old : s));
        fail("");
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    set(null);
    refresh();
    if (at !== null) return;
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [id]);
  return { night, error, refresh, set };
}
function Login({ enter }) {
  const [name, user] = useState("director"),
    [password, pass] = useState(""),
    [error, msg] = useState("");
  async function login(e) {
    e.preventDefault();
    try {
      const info = await api("login", { name, password });
      sessionStorage.token = info.token;
      sessionStorage.role = info.role;
      delete sessionStorage.expired;
      enter(info.role);
    } catch (x) {
      msg(x.message);
    }
  }
  return (
    <main className="container auth">
      <small>OBSERVATION NETWORK / 01</small>
      <h1>Umbra</h1>
      {sessionStorage.expired && (
        <p role="alert">
          Session expired. Sign in again to recover pending work.
        </p>
      )}
      <p>Occultation planning and field operations</p>
      <form onSubmit={login}>
        <label>
          Console
          <select value={name} onChange={(e) => user(e.target.value)}>
            {["director", "observer", "analyst"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => pass(e.target.value)}
          />
        </label>
        <button>Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
function SkyMap({ world, ids, h }) {
  const [time, move] = useState(0),
    [play, toggle] = useState(false),
    [site, pick] = useState(world.stations[0].id);
  const { night } = useContext(Night);
  const a = world.stations.find((s) => s.id === site),
    r = night.reports.find((x) => x.station === site),
    c = a.predictions[world.hypotheses.findIndex((x) => x.id === h.id)];
  const scale = Math.min(
    245 / Math.max(1, ...world.stations.map((s) => Math.abs(s.x)), h.radius),
    155 /
      Math.max(
        Math.abs(h.centre) + h.radius,
        ...world.stations.map((s) => Math.abs(s.y)),
      ),
  );
  const bound = Math.ceil(330000 / scale / world.speed);
  useEffect(() => {
    if (play) {
      const timer = setInterval(
        () => move((t) => (t >= bound ? -bound : t + Math.ceil(bound / 120))),
        40,
      );
      return () => clearInterval(timer);
    }
  }, [play, bound]);

  return (
    <>
      <label>
        Network time {time} ms{" "}
        <input
          type="range"
          min={-bound}
          max={bound}
          step="any"
          value={time}
          onChange={(e) => move(+e.target.value)}
        />
      </label>
      <button onClick={() => toggle(!play)}>{play ? "Pause" : "Play"}</button>
      <label>
        Inspect site{" "}
        <select value={site} onChange={(e) => pick(e.target.value)}>
          {world.stations.map((s) => (
            <option key={s.id}>{s.id}</option>
          ))}
        </select>
      </label>
      <div className="panel">
        {site} ({a.x}, {a.y}) km · {a.cost} credits · {pct(a.p)} usable · cloud{" "}
        {a.cloud}% · RH {a.humidity}% · wind {a.wind} m/s
        <br />
        {h.id}{" "}
        {c
          ? "HIT " +
            c.start +
            " to " +
            c.end +
            " network ms · duration " +
            c.duration +
            " ms"
          : "MISS"}{" "}
        ·{" "}
        {r
          ? r.kind +
            " r" +
            r.revision +
            (r.kind === "HIT"
              ? " " + r.start + " to " + r.end + " local ms"
              : "")
          : night.sites.includes(site)
            ? "Pending"
            : "Undeployed"}
      </div>
      <svg
        viewBox="0 0 660 390"
        aria-label="Station transect and candidate shadow"
        role="img"
      >
        <rect width="660" height="390" rx="10" fill="#111f33" />
        <rect
          x="10"
          width="640"
          y={195 - (h.centre + h.radius) * scale}
          height={2 * scale * h.radius}
          fill="#233f54"
        />
        {[-135, -90, -45, 0, 45, 90, 135]
          .map((y) => y / scale)
          .map((n) => (
            <g key={n}>
              <path
                d={"M35 " + (195 - scale * n) + "h605"}
                stroke="#526578"
                strokeDasharray="3,5"
              />
              <text x={4} y={199 - scale * n}>
                {+n.toFixed(2)}
              </text>
            </g>
          ))}
        <circle
          cx={330 + (scale * world.speed * time) / 1000}
          cy={195 - scale * h.centre}
          r={scale * h.radius}
          fill="#8fcfc31a"
          stroke="#7bd8c4"
        />
        {world.stations.map((s) => (
          <g
            key={s.id}
            onClick={() => pick(s.id)}
            style={{ cursor: "pointer" }}
            transform={
              "translate(" +
              (330 + scale * s.x) +
              "," +
              (195 - scale * s.y) +
              ")"
            }
          >
            <circle
              r={ids.includes(s.id) ? 6 : 4}
              fill={ids.includes(s.id) ? "#f9ba65" : "white"}
            />
            <text
              x={s.x < 0 ? -10 : 10}
              textAnchor={s.x < 0 ? "end" : "start"}
              y={4}
            >
              {s.id}
            </text>
          </g>
        ))}
        <text x={18} y={376}>
          y (km) / {h.id} at t = {time} ms
        </text>
        <text x={490} y={376}>
          x (km) →
        </text>
      </svg>
    </>
  );
}
function Planner() {
  const { world, night, command, role, run } = useContext(Night);
  const ids = useSelector((x) => x),
    dispatch = useDispatch();
  const [which, pick] = useState(0),
    [result, show] = useState(null),
    [excluded, omit] = useState([]);
  const [comparison, compare] = useState(null);
  const [best, saveBest] = useState(null);
  useEffect(() => {
    run(async () => saveBest(await api("api/search")));
  }, []);
  useEffect(() => {
    show(null);
    if (!ids.length || ids.length > world.limit) return;
    let ok = true;
    api("api/score?sites=" + encodeURIComponent(ids.join(",")))
      .then((x) => ok && show(x))
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, [ids]);
  const cost = useMemo(
    () =>
      world.stations
        .filter((s) => ids.includes(s.id))
        .reduce((v, s) => v + s.cost, 0),
    [world, ids],
  );
  const choose = (sites) => dispatch(selection.actions.set(sites));
  return (
    <div className="row g-4">
      <section className="col-lg-7">
        <h2>Shadow track · Preview</h2>
        <div className="row">
          <div className="col-sm-6">
            <Plan
              title={night.phase === "Draft" ? "Saved" : "Locked"}
              p={night.plan}
            />
          </div>
          <div className="col-sm-6">
            <Plan title="Unsaved" p={result} base={night.plan} />
          </div>
        </div>
        <Plan title="Original optimum" p={best} />
        <Plan title="Preview vs optimum" p={result} base={best} />
        <div>
          {world.hypotheses.map((h, i) => (
            <button
              key={h.id}
              aria-pressed={i === which}
              onClick={() => pick(i)}
            >
              {h.id}
            </button>
          ))}
        </div>
        <SkyMap world={world} ids={ids} h={world.hypotheses[which]} />
        <p>
          Amber stations are selected. The band shows the path of the candidate
          disk.
        </p>
        <div className="panel">
          <h3>
            {ids.length} / {world.limit} stations · {cost} / {world.budget}{" "}
            credits
          </h3>
          <button
            onClick={() =>
              run(async () => {
                const r = await api("api/search?exclude=" + excluded.join(","));
                choose(r.sites);
                show(r);
              })
            }
          >
            Optimise
          </button>
          <button
            onClick={() =>
              run(async () =>
                show(await api("api/score?sites=" + ids.join(","))),
              )
            }
          >
            Score
          </button>
          <button onClick={() => choose(night.sites)}>Use saved</button>
          {[0, 1].map((n) => (
            <button
              key={n}
              onClick={() =>
                run(async () =>
                  compare(
                    await api(
                      "api/compare?extra=" +
                        n +
                        "&exclude=" +
                        excluded.join(","),
                    ),
                  ),
                )
              }
            >
              Compare at {world.budget + n} credits
            </button>
          ))}
          {comparison && (
            <div>
              <b>Budget {comparison.budget}</b>
              {["optimum", "greedy", "threshold", "constant"].map((k) => (
                <Plan
                  key={k}
                  title={k}
                  budget={comparison.budget}
                  p={comparison[k]}
                  base={best}
                />
              ))}
            </div>
          )}
          {role === "director" && night.phase === "Draft" && (
            <>
              <button onClick={() => command({ action: "plan", sites: ids })}>
                Save plan
              </button>
              <button
                disabled={!night.sites.length}
                onClick={() => command({ action: "lock" })}
              >
                Lock saved plan
              </button>
            </>
          )}
          {result && (
            <>
              <p>
                {result.sites.join(" · ")} / {result.score.toFixed(6)}
              </p>
              <details>
                <summary>Pair contributions</summary>
                {result.pairs.map((p) => (
                  <div key={p.left + p.right}>
                    {p.left} / {p.right} · {p.gain.toFixed(5)} ·{" "}
                    {p.sites.join(", ")} {JSON.stringify(p.zones)}
                  </div>
                ))}
              </details>
            </>
          )}
        </div>
      </section>
      <section className="col-lg-5">
        <h2>Station selection</h2>
        <p>Exclude a station to rerun the search without it.</p>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Use</th>
                <th>Site</th>
                <th>Zone</th>
                <th>Cost</th>
                <th>Clear</th>
                <th>Exclude</th>
              </tr>
            </thead>
            <tbody>
              {world.stations.map((s) => (
                <tr key={s.id}>
                  <td>
                    <input
                      aria-label={"Select " + s.id}
                      type="checkbox"
                      checked={ids.includes(s.id)}
                      onChange={() => dispatch(selection.actions.toggle(s.id))}
                    />
                  </td>
                  <td>{s.id}</td>
                  <td>{s.zone}</td>
                  <td>{s.cost}</td>
                  <td>{pct(s.p)}</td>
                  <td>
                    <input
                      aria-label={"Exclude " + s.id}
                      type="checkbox"
                      checked={excluded.includes(s.id)}
                      onChange={() =>
                        omit(
                          excluded.includes(s.id)
                            ? excluded.filter((x) => x !== s.id)
                            : [...excluded, s.id],
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {world.model.version} · Brier {world.model.brier.toFixed(4)}
        </p>
        <Calibration world={world} />
      </section>
    </div>
  );
}
function Plan({ title, p, base, budget }) {
  const { world } = useContext(Night);
  if (!p) return <p>{title} · No deployment</p>;
  return (
    <div className="panel">
      <b>{title}</b>
      <br />
      {p.sites.join(", ")} · {p.cost} credits ·{" "}
      {(budget ?? world.budget) - p.cost} left · score {p.score.toFixed(9)}{" "}
      {p.examined && " · " + p.examined + " feasible"}
      {base && (
        <>
          <p>
            Δ {(p.score - base.score).toFixed(9)} · {p.cost - base.cost} credits
            · added{" "}
            {p.sites.filter((x) => !base.sites.includes(x)).join(", ") ||
              "none"}{" "}
            · removed{" "}
            {base.sites.filter((x) => !p.sites.includes(x)).join(", ") ||
              "none"}
          </p>
          <details>
            <summary>Pairs by absolute change</summary>
            {p.pairs
              .map((q, i) => ({ ...q, d: q.gain - base.pairs[i].gain }))
              .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
              .map((q) => (
                <div key={q.left + q.right}>
                  {q.left}/{q.right} Δ {q.d.toFixed(8)} ·{" "}
                  {q.sites.join(", ") || "indistinguishable"}{" "}
                  {JSON.stringify(q.zones)}
                </div>
              ))}
          </details>
        </>
      )}
    </div>
  );
}
function Calibration({ world }) {
  const [rows, set] = useState([]),
    [filter, choose] = useState("");
  useEffect(() => {
    api("api/archive").then(set);
  }, []);
  const m = world.model,
    a = rows.filter(
      (r) =>
        !filter ||
        filter === "Site " + r.id ||
        filter === "Zone " + world.stations.find((s) => s.id === r.id)?.zone,
    );
  return (
    <details>
      <summary>Calibration · nights 91–120</summary>
      <select
        aria-label="Archive filter"
        value={filter}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">All</option>
        {[
          ...new Set(
            world.stations.flatMap((s) => ["Site " + s.id, "Zone " + s.zone]),
          ),
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {["logit", "constant", "table"].map((k) => {
        const b = a.map((s) => ({
          ...s,
          q:
            k === "constant"
              ? m.constant
              : k === "table"
                ? m.table[Math.min(4, Math.floor(s.cloud / 20))]
                : 1 /
                  (1 +
                    Math.exp(
                      -[1, s.cloud / 100, s.humidity / 100, s.wind / 25].reduce(
                        (t, x, i) => t + x * m.w[i],
                        0,
                      ),
                    )),
        }));
        const stats = (r) =>
          r.length
            ? "n=" +
              r.length +
              " predicted " +
              pct(r.reduce((t, s) => t + s.q, 0) / r.length) +
              " observed " +
              pct(r.reduce((t, s) => t + s.usable, 0) / r.length)
            : "empty";
        return (
          <div key={k}>
            <b>
              {k} · Brier{" "}
              {b.length
                ? (
                    b.reduce((t, s) => t + (s.q - s.usable) ** 2, 0) / b.length
                  ).toFixed(5)
                : "—"}
            </b>
            <div>{stats(b)}</div>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i}>
                {20 * i}–{20 * i + 20}%{" "}
                {stats(b.filter((s) => Math.min(4, Math.floor(s.q * 5)) === i))}
              </div>
            ))}
          </div>
        );
      })}
    </details>
  );
}
function Capture() {
  const { night, role, command, world } = useContext(Night);
  const key = "draft:" + role + ":" + sessionStorage.campaign,
    [draft, edit] = useState(() => JSON.parse(sessionStorage[key] || "{}"));
  const { site = "", kind = "MISS" } = draft;
  function change(k, v) {
    const d = { ...draft, [k]: v };
    edit(d);
    sessionStorage[key] = JSON.stringify(d);
  }
  const current = night.sites.includes(site) ? site : night.sites[0];
  const rev =
    (night.reports.find((r) => r.station === current)?.revision || 0) + 1;
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    command({
      action: "report",
      station: current,
      kind,
      revision: rev,
      ...(kind === "HIT"
        ? { start: +form.get("start"), end: +form.get("end") }
        : {}),
    });
  }
  return (
    <>
      <h2>Observation console</h2>
      {night.phase === "Live" && role === "observer" && (
        <form className="panel" onSubmit={submit}>
          <label>
            Station
            <select
              value={current}
              onChange={(e) => change("site", e.target.value)}
            >
              {night.sites.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Signal
            <select
              value={kind}
              onChange={(e) => change("kind", e.target.value)}
            >
              {["HIT", "MISS", "CLOUD"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {kind === "HIT" &&
            ["start", "end"].map((x) => (
              <label key={x}>
                {x} (local ms)
                <input
                  name={x}
                  value={draft[x] ?? ""}
                  onChange={(e) => change(x, e.target.value)}
                  required
                  type="number"
                  min="-60000"
                  max="60000"
                />
              </label>
            ))}
          <button>Submit revision {rev}</button>
        </form>
      )}
      {night.sites.map((s) => {
        const r = night.reports.find((x) => x.station === s);
        return (
          <p key={s}>
            {s} / clock {world.stations.find((x) => x.id === s).clock} ms /{" "}
            {r ? r.kind + " v" + r.revision : "Pending"} {r?.start} {r?.end}
          </p>
        );
      })}
      {role === "director" && night.phase === "Live" && (
        <button
          disabled={night.sites.length !== night.reports.length}
          onClick={() => command({ action: "seal" })}
        >
          Seal campaign
        </button>
      )}
    </>
  );
}
function Track({ s }) {
  const hits = s.reports
    .filter((r) => r.kind === "HIT")
    .map((r) => {
      const a = s.world.stations.find((t) => t.id === r.station);
      return {
        id: a.id,
        y: a.y,
        x1: a.x - ((r.end - a.clock) * s.world.speed) / 1000,
        x2: a.x - ((r.start - a.clock) * s.world.speed) / 1000,
      };
    });
  if (!hits.length) return <p>No measured chords yet.</p>;
  const h = s.posterior[0],
    k =
      135 /
      Math.max(
        h.radius,
        ...hits.flatMap((a) => [
          Math.abs(a.y - h.centre),
          Math.abs(a.x1),
          Math.abs(a.x2),
        ]),
      );
  return (
    <figure>
      <svg
        role="img"
        aria-label="Corrected observed chords over leading disk in kilometres"
        viewBox="0 0 500 310"
      >
        <rect width="500" height="310" fill="#112033" />
        <circle
          cx="250"
          cy="155"
          r={k * h.radius}
          stroke="#7de3d1"
          fill="#233f54"
        />
        {hits.map((a) => (
          <g
            key={a.id}
            transform={"translate(250 " + (155 - k * (a.y - h.centre)) + ")"}
          >
            <line
              x1={a.x1 * k}
              x2={a.x2 * k}
              stroke="#f9ba65"
              strokeWidth="3"
            />
            <text x={a.x2 * k + 6} y="4">
              {a.id}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        Measured segments in the moving frame of {h.id}. Horizontal position
        equals site x minus speed × network seconds.
      </figcaption>
    </figure>
  );
}
function Evidence() {
  const { night, id, run } = useContext(Night);
  const [events, list] = useState([]);
  useEffect(() => {
    run(async () => list(await api("api/night/" + id + "/events")));
  }, [id, night.version]);
  const s = night;
  const [omit, select] = useState(""),
    [review, showReview] = useState(null);
  useEffect(() => {
    let current = true;
    showReview(null);
    run(async () => {
      const result = await api(
        "api/night/" +
          id +
          "/review?at=" +
          s.version +
          "&omit=" +
          encodeURIComponent(omit),
      );
      if (current) showReview(result);
    });
    return () => {
      current = false;
    };
  }, [id, s.version, omit]);
  return (
    <div className="row">
      <section className="col-md-7">
        <h2>
          {id} · {s.phase} · v{s.version}
        </h2>
        <p>
          {s.release} / {s.model.version} · Official verdict{" "}
          <strong>{s.verdict}</strong> · {s.clear} clear. Radii describe
          candidate disks, conditional on this catalogue.
        </p>
        <p>
          Leading track y = {s.posterior[0].centre} km, speed {s.world.speed}{" "}
          km/s. Network times below in ms.
        </p>
        <Track s={s} />
        {s.sites.map((site) => {
          const r = s.reports.find((x) => x.station === site),
            clock = s.world.stations.find((x) => x.id === site).clock;
          return (
            <div key={site}>
              {site} · {r ? r.kind + " r" + r.revision : "Pending"}{" "}
              {r?.kind === "HIT" &&
                r.start +
                  "…" +
                  r.end +
                  " local → " +
                  (r.start - clock) +
                  "…" +
                  (r.end - clock)}
            </div>
          );
        })}
        <button onClick={() => window.print()}>
          Print official publication
        </button>
        <label>
          Evidence set
          <select value={omit} onChange={(e) => select(e.target.value)}>
            <option value="">All readings</option>
            <option value="*">All CLOUD</option>
            {s.reports.map((r) => (
              <option key={r.station} value={r.station}>
                Without {r.station}
              </option>
            ))}
          </select>
        </label>
        {review && (
          <p className="preview">
            {omit ? "Preview" : "Assessment"} · {review.verdict} ·{" "}
            {review.clear} clear
          </p>
        )}
        {s.posterior.map((h) => (
          <details open key={h.id}>
            <summary>
              {h.id} · {h.p.toPrecision(6)}{" "}
              {omit && review && (
                <b className="preview">
                  {" "}
                  · preview{" "}
                  {review.ranking.find((x) => x.id === h.id).p.toPrecision(6)}
                </b>
              )}{" "}
              · centre {h.centre} km · radius {h.radius} km
            </summary>
            <progress value={h.p} max="1" />
            {h.factors.map((f) => (
              <p key={f.station}>
                {f.station} predicted{" "}
                {f.prediction
                  ? f.prediction.start + "…" + f.prediction.end
                  : "MISS"}{" "}
                · likelihood {f.likelihood.toPrecision(4)}
              </p>
            ))}
          </details>
        ))}
      </section>
      <section className="col-md-5 journal">
        <h2>Decision history</h2>
        <a href={"?campaign=" + id + "#/evidence"}>Live</a> ·{" "}
        <a href={"?campaign=" + id + "&at=0#/evidence"}>v0</a> ·
        <a
          onClick={(e) => {
            if (events.length < s.version) e.preventDefault();
          }}
          download={id + ".json"}
          href={
            "data:application/json;charset=utf-8," +
            encodeURIComponent(
              JSON.stringify(
                {
                  id,
                  publication: s,
                  events: events.filter((e) => e.version <= s.version),
                },
                null,
                2,
              ),
            )
          }
        >
          {events.length >= s.version ? "Export journal" : "Loading journal…"}
        </a>
        {events
          .filter((e) => e.version <= s.version)
          .map((e) => (
            <div key={e.seq}>
              <button
                onClick={() =>
                  (location.href =
                    "?campaign=" + id + "&at=" + e.version + "#/evidence")
                }
              >
                v{e.version}
              </button>
              {e.actor} / {e.command.action} {e.command.station}{" "}
              {e.command.kind} {e.command.revision} {e.command.start}{" "}
              {e.command.end}
            </div>
          ))}
      </section>
    </div>
  );
}
const params = new URLSearchParams(location.search),
  at = params.get("at");
if (params.has("campaign") && /^[a-z0-9-]{1,40}$/.test(params.get("campaign")))
  sessionStorage.campaign = params.get("campaign");
sessionStorage.campaign ||= "eclipse";
function Desk({ role, logout }) {
  const [id, change] = useState(sessionStorage.campaign || "eclipse"),
    [world, set] = useState(null),
    [msg, tell] = useState("");
  const { night, error, refresh, set: update } = useNight(id);
  async function run(fn) {
    try {
      tell("");
      await fn();
    } catch (e) {
      tell(e.message);
    }
  }
  useEffect(() => {
    run(async () => set(await api("api/sky")));
  }, []);
  const key = "pending:" + role + ":" + id,
    [pending, save] = useState(() => JSON.parse(sessionStorage[key] || "null"));
  function remember(c) {
    save(c);
    sessionStorage[key] = JSON.stringify(c);
  }
  const command = (body) =>
    run(async () => {
      if (at !== null || (pending && body !== pending))
        throw Error("Resolve pending work first");
      const c = pending || {
        ...body,
        key: crypto.randomUUID(),
        version: night.version,
      };
      remember(c);
      try {
        const s = await api("api/night/" + id, c);
        remember(null);
        if (c.action === "report")
          sessionStorage.removeItem("draft:" + role + ":" + id);
        tell("Accepted v" + s.version + " · " + c.key);
        await refresh();
      } catch (e) {
        if ([400, 403, 409].includes(e.status)) remember(null);
        throw e;
      }
    });
  return (
    <main className="container py-4">
      <header>
        <b>UMBRA / {role}</b>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.campaign = e.target.campaign.value;
            location.href =
              "?campaign=" + sessionStorage.campaign + location.hash;
            store.dispatch(selection.actions.set([]));
          }}
        >
          <input
            aria-label="Campaign"
            name="campaign"
            defaultValue={id}
            pattern="[a-z0-9\-]{1,40}"
            required
          />
          <button>Open</button>
        </form>
        <button onClick={logout}>Sign out</button>
      </header>
      <nav>
        {[
          ["/", "Plan"],
          ["/capture", "Observe"],
          ["/evidence", "Reconstruct"],
        ].map(([path, title]) => (
          <NavLink key={path} to={path}>
            {title}
          </NavLink>
        ))}
      </nav>
      {pending && at === null && (
        <div>
          Pending {JSON.stringify(pending)}{" "}
          <button onClick={() => command(pending)}>
            Retry identical command
          </button>
        </div>
      )}
      {(msg || error) && (
        <p role="alert">
          {msg || error} <button onClick={refresh}>Refresh</button>
        </p>
      )}
      {world && night ? (
        <Night.Provider
          value={{
            world,
            night,
            role: at === null ? role : "reviewer",
            id,
            run,
            command,
          }}
        >
          <p>
            {at !== null ? "Historical · " : "Live view · "}
            {id} / {night.phase} / v{night.version} ·{" "}
            {night.sites.join(", ") || "No saved sites"}
          </p>
          <Routes key={id}>
            <Route path="/" element={<Planner />} />
            <Route path="/capture" element={<Capture />} />
            <Route path="/evidence" element={<Evidence />} />
          </Routes>
        </Night.Provider>
      ) : (
        <p>Reading the sky…</p>
      )}
    </main>
  );
}
function App() {
  const [role, enter] = useState(sessionStorage.role);
  return role ? (
    <Desk
      role={role}
      logout={() => {
        for (const k of Object.keys(sessionStorage))
          if (k.includes(":" + role + ":")) sessionStorage.removeItem(k);
        delete sessionStorage.token;
        delete sessionStorage.role;
        store.dispatch(selection.actions.set([]));
        enter("");
      }}
    />
  ) : (
    <Login enter={enter} />
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
