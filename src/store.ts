import {
  DataSource,
  Entity,
  Column,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Index,
} from "typeorm";
import {
  Injectable,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { createClient } from "redis";
import {
  validatePayload,
  Command,
  State,
  decide,
  opening,
  view,
} from "./night";
import { isDeepStrictEqual } from "node:util";
import { Counter } from "prom-client";
@Entity()
export class Campaign {
  @PrimaryColumn() id!: string;
  @Column("simple-json") state!: State;
}
@Entity()
@Index(["campaign", "version"], { unique: true })
@Index(["campaign", "key"], { unique: true })
export class Decision {
  @PrimaryGeneratedColumn() seq!: number;
  @Column() campaign!: string;
  @Column() version!: number;
  @Column() actor!: string;
  @Column() key!: string;
  @Column("simple-json") command!: Command;
  @Column("simple-json") snapshot!: State;
  @Column() at!: string;
}
const url = process.env.DATABASE_URL;
const common = { entities: [Campaign, Decision], synchronize: !url };
export const db = new DataSource(
  url
    ? { type: "postgres", url, ...common }
    : {
        type: "sqljs",
        location: process.env.DB_FILE || "umbra.sqlite",
        autoSave: true,
        ...common,
      },
);
const hits = new Counter({
  name: "umbra_cache_reads_total",
  help: "Read paths",
  labelNames: ["result"],
});
const commits = new Counter({
  name: "umbra_decisions_total",
  help: "Decisions",
  labelNames: ["action"],
});
const cache = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
  : null;
cache?.on("error", () => console.warn("Cache offline"));
export async function init() {
  await db.initialize();
  if (cache)
    void cache.connect().catch(() => console.warn("Cache unavailable"));
}
@Injectable()
export class Ledger {
  private tail = Promise.resolve();
  async events(id: string) {
    return db
      .getRepository(Decision)
      .find({ where: { campaign: id }, order: { version: "ASC" } });
  }
  async read(id: string, cut?: number) {
    const latest = await db.getRepository(Decision).findOne({
      where: { campaign: id },
      order: { version: "DESC" },
      select: { version: true },
    });
    const version = cut ?? latest?.version ?? 0;
    if (
      !Number.isInteger(version) ||
      version < 0 ||
      version > (latest?.version ?? 0)
    )
      throw new BadRequestException("Unknown version");
    if (!latest) return view(opening());
    const k = "umbra:v2:" + id + ":" + version;
    const cached = cache?.isReady ? await cache.get(k).catch(() => null) : null;
    if (cached) {
      hits.inc({ result: "hit" });
      return JSON.parse(cached);
    }
    hits.inc({ result: "miss" });
    const { snapshot } = await db
      .getRepository(Decision)
      .findOneByOrFail({ campaign: id, version: version || 1 });
    const data = view(
      version
        ? snapshot
        : {
            ...snapshot,
            ...opening(),
            world: snapshot.world,
            model: snapshot.model,
            release: snapshot.release,
          },
    );
    if (cache?.isReady)
      await cache.set(k, JSON.stringify(data), { EX: 20 }).catch(() => null);
    return data;
  }
  async apply(id: string, c: Command, actor: string) {
    validatePayload(c, actor);
    let accepted = false;
    const run = () =>
      db.transaction(async (manager) => {
        const repo = manager.getRepository(Campaign);
        if (url) await manager.query("SET LOCAL lock_timeout='4s'");
        if (url)
          await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            id,
          ]);
        let night = await repo.findOne({
          where: { id },
          ...(url ? { lock: { mode: "pessimistic_write" as const } } : {}),
        });
        if (!night) night = repo.create({ id, state: opening() });
        const journal = manager.getRepository(Decision);
        const prev = await journal.findOneBy({ campaign: id, key: c.key });
        if (prev) {
          if (
            prev.actor !== actor ||
            !isDeepStrictEqual(prev.command, JSON.parse(JSON.stringify(c)))
          )
            throw new ConflictException("Key taken");
          return view(prev.snapshot);
        }
        night.state = decide(night.state, c, actor);
        accepted = true;
        await repo.save(night);
        await journal.insert({
          campaign: id,
          version: night.state.version,
          key: c.key,
          actor,
          command: c,
          snapshot: night.state,
          at: new Date().toISOString(),
        });
        return view(night.state);
      });
    const op = url ? run() : this.tail.then(run);
    if (!url)
      this.tail = op.then(
        () => {},
        () => {},
      );
    const state = await op;
    if (accepted) commits.inc({ action: c.action });
    return state;
  }
}
