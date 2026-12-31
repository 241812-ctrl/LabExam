# Umbra
## 241812 · CS 301 L · Section 5A · 241812-v2
The local implementation and two-replica lab were exercised with synthetic data. The supplied opening snapshot is tagged starter. The submission includes source, lockfile, model, CLI clients, browser, tests, deployment and measured evidence. See README.md for complete setup and the final page for review status.

## Run from a clean folder
Use Node 22.12+ on the 22 line or Node 24, npm and PowerShell. The workstation also ran the local path with Node 26.3. In the extracted folder run these commands.
    npm.cmd ci
    npm.cmd run train
    npm.cmd run build
    npm.cmd run check
    npm.cmd test
    npm.cmd start
Open http://127.0.0.1:3000 in three independent browser sessions. Local accounts are director, observer and analyst. For this offline profile append -local to the role for its password. Keep the lab on loopback. Use a fresh campaign ID in each run. For the scripted rehearsal run in another terminal.
    node scripts/field.cjs data/meridian.json meridian
    node scripts/replay.cjs exports/meridian.json 4
    node scripts/replay.cjs exports/meridian.json
    node scripts/api.cjs
    node scripts/browser.cjs
    node scripts/science.cjs
## Defence walkthrough
Open the same unused campaign across roles. In Plan inspect a station, choose a candidate and move the cursor. Optimise, compare, exclude Bannu and optimise again. The original stays visible. For Meridian manually select Bannu, Dadu, Gul, Jhelum and Kaghan. Save and lock. In Observe submit the next page’s radio sequence. Refresh midway through a HIT to verify recovery. Seal after Gul r2. Reconstruct, select v4, share its URL, return to Live and export. For the printed official record choose Print official publication.
For an examiner change, keep a copy of sky.json, edit its budget to 15, restart and open a fresh campaign. Expect 1173 feasible plans. Restore the file and restart. Existing saved campaigns use stored inputs. Repeat with different measurements or a new station ID. An invalid input stops startup.
---
# Meridian publication
## Supported within the candidate family
The strongest explanation of the simulated event is H4, a disk of radius 10 km centred at y = 0 km. Its probability is 99.8215% among the seven supplied candidates under the stipulated timing and error assumptions. This result does not directly measure the asteroid’s physical radius. Alternative shapes and unmodelled systematics remain possible.
## Decision ledger · local → network milliseconds
    0   Draft opening            1   Plan saved      2   Locked
    3   Bannu MISS               4   Dadu HIT  −1490…10 → −1490…10
    5   Gul CLOUD                6   Jhelum HIT −140…1340 → −240…1240
    7   Kaghan MISS              8   Gul r2 −1325…1175 → −1375…1125
    9   Sealed                   All earlier readings are revision 1.
## Posterior probability
    Disk       v4             v9
    H1         .32723227      .00022677266
    H2         .00079533      .00000226026
    H3         .05264706      .00002619801
    H4         .60142752      .99821546919
    H5         .00783030      .00152659342
    H6         .00391515      .00000000001915
    H7         .00615238      .00000270643
At v4 two clear readings leave H4 below 0.80. Under H4, Dadu predicts −1500…0, Jhelum −250…1250 and Gul −1375…1125. Bannu and Kaghan predict MISS. Removing Dadu lowers H4 to .92990, Gul to .97617 and Jhelum to .98592. Either MISS adds a smaller positive change. No individual omission reverses the final verdict.
The simulator subtracts the signed clock, checks strict intersection before rounding and sums log likelihoods. Subtracting the maximum log weight before exponentiation prevents total underflow. The unrounded distribution normalises to 1 within 1e−6. A CLOUD has unit likelihood. All CLOUD restores the priors, led by H4 at .22 with zero clear readings. A clear Gul transit would separate H4’s central chord from H1’s MISS. Disks with identical predictions keep their prior odds after any available reading. A station where their predictions differ would be needed.
---
# Forecast and deployment
## Synthetic archive · 12 sites, 120 nights
Fit on 900 rows from nights 1–75. Choose by Brier on 180 rows from 76–90. Compare once on 360 rows from 91–120. Test observed usability is .45. Deterministic 160 passes in file order, zero initial weights, step .025. Logistic inputs are intercept, cloud and humidity divided by 100 and wind by 25. The alternative averages labels by 20-point cloud bins, with fitting mean fallback. No site ID enters inference. Reject missing, negative or invalid weather at startup.
    Method           Development    Test
    Logistic         .17469247      .17563697
    Cloud table      .18543827      .19056049
    Fitting mean     .24928889      .25240000
Use logit-2. npm run evaluate prints counts, means and observed fractions in five bands including empty groups. Target reproducibility within 1e−10. In Plan use Calibration filters. A single station has only 30 test observations, so one event in a five-row band shifts the fraction by .20. Zone filtering uses the campaign mapping. This synthetic archive cannot establish accuracy at a real telescope.
## Decision at 14 credits
Bannu, Chitral, Dadu, Jhelum and Kaghan use all 14 credits, scoring .367525344 over 996 feasible plans. The constant model instead selects Bannu, Dadu, Gul, Indus and Jhelum for 13 credits, scoring .305821272 under that forecast. Brier measures usability accuracy. The optimiser values pair separation. A small forecast improvement can leave the same feasible set on top.
Both greedy and above-70% choose Astore, Bannu, Eagle and Kaghan for 13 credits, scoring .240717447. They fail to separate H1 from H3. Chitral separates them, while Astore misses both. Removing Bannu brings in Gul for a 13-credit optimum of .364075444. The largest absolute pair shift is a gain of .005598237 on H6/H7. Other losses outweigh it. Credit 15 leaves the optimum unchanged.
## Search proof and weather experiment
Depth-first increasing indices visit each subset once. Positive costs and the count cap permit pruning. Compare against the global maximum within 1e−9, then cost, count and ASCII sequence. The 18-site, 10-disk stress case examined 31,179 plans in 1.39 s. Seed 241812 bitmask tests check independent geometry and scoring. See evidence/science.json for every small plan. Astore and Bannu both distinguish A from B and C. In W only the maximum visibility counts, so Astore alone wins at .223135. Moving Bannu to N makes independent coverage worth .238178 together. The threshold model cannot establish actual weather dependence.
---
# From browser to durable evidence
## Decision trace
React Router separates Plan, Observe and Reconstruct. Redux stores the unsaved site selection. Context shares campaign, user and commands. The custom useNight hook polls every five seconds. This bounds normal local delay while trading extra reads for simple recovery. Forms keep transient values in React. The tab’s session storage retains login, campaign, draft and pending key across refresh. A new tab or closed browser may lose them. Sign-out clears user work. History links carry campaign and at before the hash. After login a historical view stays pinned.
Submit sends one key, displayed version and action to Nest. After a timeout use Retry identical command. Trace X-Request-Id through structured logs to the action key and /events. The guard verifies JWT. DTO validation rejects unknown fields. Role and payload checks precede the transaction. 400 indicates malformed fields, 401 login failure, 403 wrong role and 409 competing state. Refresh after conflicts. A database error is a failed request, never evidence of an empty campaign.
## Ordering and recovery
TypeORM takes a PostgreSQL transaction advisory lock on the campaign hash, then the existing campaign row for update. A four-second lock timeout bounds waiting. The advisory lock also orders two first writers. A hash collision can delay unrelated work. Unique campaign/version and campaign/key indexes protect both identities. Canonically sorted sites make reordering harmless. A matching retry returns the recorded snapshot. A changed payload conflicts. State, actor, time, version, validated input and frozen snapshot commit together. PostgreSQL rejects ordinary updates and deletes to decision rows after migration.
A reviewer needs opening inputs and only the first n accepted commands, including actors and keys. Replay applies decisions, compares every snapshot and checks the publication at the final version. The campaign and journal tables support restart and retries. Plans and rankings can be regenerated. The isolated restore in evidence/db.txt read 128 rows at backup time and reproduced v9. The 100,000-row test used a campaign/version index scan in .046 ms. Each insert must maintain both unique indexes. The lab login owns the database, so application protections cannot prevent administrator tampering.
## Cache decision
Read the latest committed version from PostgreSQL first. Redis caches immutable views by umbra:v2:campaign:version for 20 seconds. A commit changes the lookup key immediately. Redis loss increases database work and calculation time. A mutable campaign-only key risked stale historical results. Revisit if version probes dominate latency. See rollback.txt for two nodes, TTL, offline write and restoration.
---
# Operations and incident record
## Reproduce in an isolated Docker lab
    node scripts/setup.cjs
    docker compose config --quiet
    docker compose up -d --build --wait
    docker compose ps
Open 127.0.0.1 port 18080 with role passwords from .env. Port 8080 was occupied. The first rehearsal contacted that service and failed to parse its HTML. Generated role passwords were rotated before further tests. Use Grafana on 3100 and Prometheus on 9090. README has the exact load, restore, Redis and rollback commands. Only run interruption commands on this disposable stack. Stop with docker compose down to retain PostgreSQL.
## 100 warm reads · 20 clients · 900 reads and 100 decisions
Intel i7-10700, 16 logical CPUs, 8.29 GB host memory. Seed 241812, 100 fresh campaigns per run, 12 sites and 7 disks. Times cover the complete response. Successful read ranks use ceiling(p × count). Errors exclude deliberate conflicts from the separate API suite. Raw rows, timestamps, instance counts, request IDs and reconciliation are in evidence/load-*.json. Match the prefixes below to filenames.
    Run suffix       ops/s    p50 ms   p95 ms    errors   accepted
    5568360 healthy  365.63    36.82   141.83       0        100
    5572307 outage    22.13    29.51    75.49     100         89
    5678910 healthy  598.09    22.31    77.72       0        100
    5681509 outage   424.45    25.55    57.13       0        100
    5721969 alert    412.88    26.03    69.63       0        100
West was killed after response 100. The initial 74.52 s outage had 89 timed-out reads and 11 timed-out writes with empty journals. Successful p95 hides those failures. Bounding upstream connection attempts to 250 ms reduced waiting. The repeat lost redundancy for 31.30 s and reconciled 100 keys. The alert run lasted 31.45 s without redundancy. East handled 941 measured responses and west 59. After recovery both served v4. These short runs do not estimate sustained capacity.
## On call
LostReplica fires below two reachable targets for 10 s, evaluated every 5 s. Check up, container logs and X-Node, restore the failed service, reload NGINX and confirm both nodes return the same publication. SlowConsole fires for one minute above .5 s p95 over two minutes. Inspect lock waits, cache misses and HTTP failures. Reduce load and verify p95 stays under threshold. Server histograms cannot see a client timeout before an API accepts a connection. Compare client records with logs and the journal.
---
# Work record and release limits
## Board · owner 241812 · technical self-check
U1 Director can budget an exact plan. Requires validated geometry and fitted model. Acceptance is agreement with the seeded oracle. Implemented and locally tested.
U2 Observer can recover and correct a reading. Depends on U1 and transaction ordering. Acceptance is one winner under contention and a stable retry. API and browser checks passed.
U3 Analyst can replay v4 and sealed v9. Depends on U2. Acceptance is matching snapshots, ranking and verdict after restore. Tested.
U4 Operator can lose a replica. Depends on U3 and Compose. Acceptance is a measured healthy run, triggered alert and reconciled repeat. Lab tested. Independent review and hosted promotion pending.
Done requires reviewed source, passing automated checks and scans, immutable artifact, authenticated staging rehearsal, approval, deployment and verified rollback. This is a local release candidate. The packaged Git history connects starter, the feature branch and release tag. See evidence/revision.txt for source identity. The lab image ID is recorded separately from the earlier rollback image. No hosted PR, registry digest, external approval or independent participant result is claimed.
## Engineering decisions and AI record
The supplied same-zone threshold replaces independent-site multiplication. The six-site comparison verifies the consequence. Revisit only if a different weather relationship is supported. Exhaustive search avoids greedy loss and is affordable at 18 sites. Revisit with branch and bound if runtime becomes limiting. Transaction advisory locking covers absent rows where row-only locking fails. Revisit partitioning if measured lock contention grows.
Codex assisted with reading the paper, implementing changes, generating tests, execution and drafting this report. Checks included the tangent case (starter reported a zero-length hit), signed calibration (starter added 50 ms at Gul), revision gaps, trained wind scale, immutable retries and real service tests. The initial alert configuration missed its volume mount. Inspecting the rules endpoint exposed the omission and a repeat produced a firing alert. The browser locator was narrowed to the Observe link after matching calibration text.
## Independent work remaining
Have a non-developer enter and recover a negative HIT at 390 px. Record the actual task, observed difficulty, resulting change and retest. Review each change personally and defend the calculations. Push privately through the approved course process, obtain a reviewed PR and link Actions, registry digest, staging and approved examination release. Add those references and real usability findings before final submission. The individual viva remains the student’s responsibility.
