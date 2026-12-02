# Cloud saves — load & chaos simulation plan

Goal: drive the cloud save server the way a real day would (quiet, ramp, peak, trickle) **plus**
deliberate abuse (spam uploads, junk, brute force, floods, slow bodies, upstream failures, restarts),
record every event as machine-readable logs, and turn the result into a report that separates
**bugs** from **expected prototype behaviour**.

Read with: [`CLOUD_SAVES.md`](../app/docs/CLOUD_SAVES.md) (what exists), [`README.md`](./README.md)
(server runbook).

## 0. Safety first (non-negotiable)

A simulation that hits production would pollute the real vault, burn the real Telegram bot's rate
limit, and could delete real saves. So:

| Rule | Why |
|---|---|
| The harness **starts its own server** (`startServer({ store: new MemoryStore() })`) on a loopback port and drives it over real HTTP. | No production process is touched, no Telegram token needed. |
| Refuse to run if `process.env.TELEGRAM_BOT_TOKEN` is set, unless `--allow-telegram` **and** `--vault-test-channel` are both passed. | An exported token would otherwise make `logEvent()` post into the live vault. |
| Refuse remote targets: the first request is `GET /v1/health`; abort unless the host is `127.0.0.1`/`localhost` or listed in `--allow-host`. | Stops "I pasted the tunnel URL by accident" from becoming an incident. |
| If `/v1/health` answers `mode: "telegram"`, abort even with `--allow-telegram`, unless the vault is a test channel. | Abuse traffic belongs in a throwaway vault. |
| `spam` / `storm` profiles refuse a remote host without `--allow-remote-abuse`. | Those profiles are the ones that look like an actual attack. |
| Hard caps always: `--max-requests`, `--max-seconds`, `--max-bytes`. First cap reached stops the run and **still** writes the report. | A run that cannot be stopped is not a test, it is an outage. |
| All artifacts land in `cloud/sim/runs/<stamp>/` (gitignored). The harness itself sends nothing to Telegram. | The vault stays a user data store. |
| `--fail-rate` / `--stall-ms` (fault injection) are refused together with a remote `--url`. | You cannot inject faults into a process you don't own — fail loudly instead of ignoring the flag. |

## 1. What already exists to build on

| Thing | How it gets reused |
|---|---|
| `startServer(overrides)` | The harness imports it and passes its own store, port and `concurrency` / `queueMax` / `queueWaitMs` / `retentionDays`. No server rewrite. |
| `ObjectStore` + `MemoryStore` | A `FaultyStore` decorator (stall, fail, corrupt-on-read) wraps `MemoryStore` for chaos; server code untouched. |
| `validateUpload` / `zip.ts` | Chaos payloads come from the same validators the API uses: real archives from `test_file/`, plus crafted bombs and truncated copies. |
| `GET /v1/health` | Polled every 2 s as the server-side load signal (`busy`, `queued`) and as the end-of-run drain check. |
| `logEvent()` (the vault `log` topic text) | Becomes the server-side JSONL source: one line per mutating request plus every error. One code path, two sinks. |
| `cloud/package.json` scripts (`start`, `test`, `verify`) | Add `"sim": "node sim/run.ts"` and extend `test` to include `sim/sim.test.ts`. |
| Real exports in `test_file/` (7 files, 0.16–0.60 MiB) | The honest-user payloads. No synthetic archives on the happy path. |

Small server changes the harness needs (minimal, and each one is also a documented drift fix):

1. `ServerOptions` gains `quotaPerIp` / `quotaGlobal` — today `new Quota(20, 300, …)` is hard-coded, so
   a compressed day would die at 429 after 20 uploads and measure nothing. ~3 lines.
2. Opt-in JSONL trace: `CLOUD_LOG_JSON=<path>` writes one line per request **plus** every `logEvent`
   text. Default off → production behaviour unchanged. ~15 lines in `server.ts`.
3. The harness sends `x-request-id` and the trace echoes it, so a slow client request matches its
   server line. Non-browser clients may send any header; if the app ever sends it too,
   `x-request-id` must join the CORS `access-control-allow-headers` list.

## 2. Shape of the harness

One process, no coordinator, no dependency:

```
run.ts
 ├─ parses flags (profile, seed, duration, target, chaos set)
 ├─ when the target is local: owns the server via startServer() on a loopback port
 ├─ builds a timeline: compressed day → per-tick actor budget (seeded PRNG)
 ├─ schedules chaos events on the same timeline
 ├─ runs actors as async loops issuing real fetch() calls
 ├─ polls /v1/health every 2 s (busy, queued, projects)
 ├─ collects client JSONL + server JSONL + chaos JSONL
 ├─ checks invariants end of run
 └─ writes report.md + summary.json into runs/<stamp>/
```

- **Seeded**: the same `--seed` and `--profile` produce the same *schedule* (which actor acts on which
  tick, when chaos fires). Payloads, timings and errors still differ — that is the real system.
- **Compressed day**: `--compress 24h=4m` (default). A day is a curve, not a flat rate.
- **Actor loops, not a request generator**: each actor keeps state (its `cloudId`, its version count),
  so traffic looks like usage — create, update twice, list versions, restore, download, maybe delete —
  instead of random endpoint poking.
- **One run = one directory**, so runs can be compared later.

## 3. Actors

Every actor declares its **expected status set**. A response outside that set is a *finding*, not a log
line, and the report lists it as a bug unless an explanation is registered (see §6).

| Actor | What it does | Expected |
|---|---|---|
| `visitor` | `GET /v1/health`; `GET /v1/projects/:id` for a known id, sometimes a random 26-char id | `200`, `404` |
| `saver` | `POST` a real archive, 0–3 `PUT` updates, `PUT` thumbnail after the first save, `GET /file` to verify bytes + checksum | `201`, `200` |
| `browser` | `POST /v1/projects/lookup` with its own ids, then `GET /versions` (dashboard-shaped traffic) | `200` |
| `restorer` | `GET /versions`, `POST /restore` to a random older version, re-download to verify | `200` |
| `cleaner` | create → update → `DELETE` (short-lived saves) | `201`, `200` |
| `spammer` | junk at high rate: 16 MiB of zeros, `.zip` filename, empty body, truncated real archive, no `x-meta`, 5 KiB `x-meta`, wrong `content-type` | `413`, `415`, `422`, `400` — **never 5xx, never `201`** |
| `bruteforcer` | `POST` create with wrong/missing invite; `GET`/`DELETE`/`POST restore` on guessed ids | `403`, `404` |
| `flooder` | repeated `GET /versions` + `GET /file` on **one** hot `cloudId` (hot-key contention) | `200`, `503` |
| `flaky` | real requests aborted after 5–50 ms (`AbortSignal.timeout`), then retry once | any status, but the server must drain |
| `oversizer` | `PUT` abuses: 1 MiB PNG thumbnail, non-PNG bytes, a body one byte over the size cap | `413`, `415` |

Profiles (mix + timeline shape):

| Profile | Shape | Question it answers |
|---|---|---|
| `day` (default) | 24 h → 4 min; dead 00–06, ramp 07–09, plateau 10–17, evening trickle; mostly honest + a sprinkle of `spammer` | "does a normal day stay healthy?" |
| `peak` | 90 s plateau at 4× concurrency, then back to baseline | gate/queue behaviour, 503 rate, p99 |
| `spam` | honest baseline + `spammer` × N | validation and quota under junk |
| `storm` | abuse mix only (`bruteforcer` + `flooder` + `flaky` + `oversizer`) for 60 s | worst case from one source |
| `mixed` | `day` + the chaos scheduler (§4) | the full thing |

## 4. Chaos events

Scheduled on the same timeline as the load, each writing a `chaos` line to the log before it fires.
Injection happens through the harness (its own process, its own store), never by adding test hooks to
production code.

| Event | How it is injected | What it should prove |
|---|---|---|
| `spike` | ×3 the actor budget for 15 s | queue depth rises in `/v1/health`, `503 upstream` appears only once `queueMax` is passed, zero `500` |
| `restart` | stop and start the harness-owned server mid-run (ids lost) | client surfaces the outage instead of hanging; after restart, known ids answer `404` (documented gap 1) — **expected finding** |
| `stall` | `FaultyStore` adds `--stall-ms` latency to `put`/`get` | gate saturation, queue-wait timeouts, p99 blow-up, and that `busy` returns to 0 afterwards |
| `fail` | `FaultyStore` fails 30 % of writes | `503 upstream` path, error text reaches the client, no half-written version rows |
| `quota` | uploads only from one fabricated `x-forwarded-for` | exactly 20 accepted, then `429`, and other addresses keep working |
| `bigbody` | 16 MiB of zeros with a `.riverify` name | `413` before any parsing, memory stays flat |
| `bomb` | the crafted deflate bomb from `cloud.test.ts` | `422 zip_bomb` before inflating |
| `slowbody` | body sent in 1-byte chunks with 20 ms gaps | `readBody` loop survives; no crash, no leaked gate slot |
| `junkmeta` | 5 KiB `x-meta`, invalid JSON, wrong types, non-string `projectId` | `201` with `—` rows (a caption must never fail an upload) |
| `hotkey` | 100 concurrent `GET /versions` + `GET /file` on one id | the read path is not gated today: measure whether it should be |
| `vault` (Telegram only) | 60 uploads in a burst against the **test** channel | Telegram's ~30 msg/s limit → `503 upstream`; the save either fully exists or was refused, never half-stored |

## 5. Logs (every event, machine-readable)

Three JSONL files per run, one line per event, UTC ISO timestamps, all in
`cloud/sim/runs/<stamp>/`. JSONL because it appends safely under concurrency, diffs cleanly, and needs
no parser.

**`client.jsonl`** — one line per HTTP request the harness made:

```json
{"t":"2026-10-26T13:05:00.123Z","kind":"client","actor":"saver-3","action":"update",
 "requestId":"r-8f21","method":"PUT","path":"/v1/projects/3D3S6N…","status":200,"ms":312,
 "bytesOut":176649,"ok":true,"code":null,"expected":true}
```

**`server.jsonl`** — `CLOUD_LOG_JSON` trace; one line per request plus every `logEvent` text (so the
report can show what the vault's `log` topic *would* have said):

```json
{"t":"2026-10-26T13:05:00.456Z","kind":"request","requestId":"r-8f21","method":"PUT",
 "path":"/v1/projects/3D3S6N…","status":200,"ms":141,"code":null,"ip":"127.0.0.1","mode":"memory"}
{"t":"2026-10-26T13:05:00.456Z","kind":"event","text":"save 3D3S6N… \"Fennec plush v2\" 173 KB v2"}
```

**`chaos.jsonl`** — every injected event and every health sample:

```json
{"t":"2026-10-26T13:06:12.000Z","kind":"chaos","event":"spike","detail":{"factor":3,"ms":15000}}
{"t":"2026-10-26T13:06:14.000Z","kind":"health","projects":42,"busy":3,"queued":7}
```

Rules:

- Client lines are written by the harness, server lines by the server — one writer each, appended in
  the order they happen.
- A request that never got a response (`flaky` aborts, server stopped) still gets a client line with
  `status:null`, `ok:false`, `code:"aborted"|"offline"` — silence is a data point, not a gap.
- Log volume: a `day` run is roughly 10–60 k requests → a few MB of JSONL. `runs/` is disposable and
  gitignored; the report is the artifact worth keeping.
- Security invariant: no log line ever contains a full `cloudId` unless `--log-ids` is passed. The id is a
  credential; reports redact it to 6 characters like the server's own `logEvent` does.

## 6. Report and invariants

The report is generated by the same process, so a run's cost is one command. Two files:
`report.md` (for a human) and `summary.json` (for diffing two runs later).

**Invariants checked at the end of every run** — these are the actual test assertions:

| Invariant | Verdict if broken |
|---|---|
| no `500 internal` response | BUG (unhandled case in the server) |
| no status outside the actor's expected set | BUG |
| `spammer` never got `201` | BUG (validation hole) |
| `bruteforcer` never got `200` on a guessed id | BUG (id guessable / auth hole) |
| final `/v1/health`: `busy == 0` and `queued == 0` | BUG (gate leak after aborts/stalls) |
| every `201` save is still downloadable and byte-identical, unless a `cleaner` deleted it | BUG (data or checksum integrity) |
| a save created before the chaos still verifies after it | BUG |
| after `restart`, previously known ids answer `404` | EXPECTED (documented gap 1: metadata is `Map`s) |
| `429` appears under `quota`, nowhere else | BUG if it leaks into honest actors |
| a locked archive is stored and downloadable unchanged, metadata ignored | BUG if it differs |

`report.md` layout:

```
run 2026-10-26T13-05-day  seed 4242  profile day  target 127.0.0.1:8791  server memory
dur 4m01s  requests 18 431  bytes 2.1 GB  actors 62  chaos 9 events

status  200:16 902  201:214  404:1 288  413:11  422:6  429:20  503:0  500:0
latency ms  p50 12  p95 88  p99 412  max 3 190   (per action: create/update/restore/delete/get)
throughput  per 10 s  ▁▂▃▅██▇▆▅▃▂▁  (chaos markers: S=spike R=restart F=fail Q=quota)
findings
  EXPECTED  restart → 214 × 404 after restart (gap 1, Map metadata)
  BUG       none
slowest 10  (requestId, actor, action, ms, status)
artifacts   client.jsonl  server.jsonl  chaos.jsonl  summary.json
```

Findings are classified, never guessed: **BUG** (invariant broken), **EXPECTED** (a registered
prototype gap, listed in `expected-findings.ts` with the doc reference), **NOISE** (a chaos event that
did exactly what it was told to, e.g. the `429`s from `quota`).

## 7. Where it runs

| Mode | Command | What it buys | What it costs |
|---|---|---|---|
| **A. Local (default, P0)** | `node sim/run.ts --profile day` | Full harness: own server, fault injection, restarts. Fast, free, safe. | Loopback network only — no real RTT, no TLS, no tunnel, one source IP. |
| **B. Multi-IP locally (P2)** | `node sim/run.ts --profile quota --spoof-ips 40` | Exercises the per-IP quota and global cap for real: the server trusts `x-forwarded-for`. | Tests the *logic*, not network diversity. |
| **C. Second VPS (P3, optional)** | `riverify-sim.service` on the spare port, memory store, own tunnel | Real Linux scheduling/disk, real internet RTT, real concurrency across two boxes, can be hit from your machine as a remote `--url`. | Another unit to keep alive; a second tunnel URL that rotates. |
| **D. Colab / any cloud shell (P3, optional)** | ~40-line Python worker (`aiohttp`) against the C case | A genuinely different source IP → proves per-IP quota and global caps are not bypassable. | Duplicated actor logic (Python ≠ the TS harness) → keep it to two behaviours: honest read/write mix and 413 spam. Only the C target, never production. |
| **E. Telegram vault saturation (P3, optional)** | `--allow-telegram --vault-test-channel` on a **test** bot + channel | The one thing no local run can show: upstream rate limits, `sendDocument`/`sendPhoto` behaviour, `file_id` round trip, `deleteMessage`. | Needs a throwaway bot/channel; pollutes that channel with test data. |

Recommendation: A + B cover ~90 % of the value and cost nothing. C/D/E only if a specific number
(real-world p95 through the tunnel, multi-IP abuse) is actually needed — do not build them speculatively.

## 8. Phases

| Phase | Deliverable | Files | Acceptance |
|---|---|---|---|
| **P0 — honest load** | `day` and `peak` profiles against a harness-owned memory server; client JSONL; report with latency percentiles and the invariants; safety refusals; seeded schedule | `cloud/sim/run.ts`, `cloud/sim/actors.ts`, `cloud/sim/sim.test.ts`, `cloud/server.ts` (`quotaPerIp`/`quotaGlobal` options), `cloud/package.json` (`sim` script), `.gitignore` (`cloud/sim/runs/`) | one command produces `report.md`; zero `500`s; gate drains; `sim.test.ts` green; `TELEGRAM_BOT_TOKEN` set in the shell makes it refuse to start |
| **P1 — server-side truth** | `CLOUD_LOG_JSON` trace + `x-request-id` correlation; report merges client and server lines and prints the "what the vault log would say" section | `cloud/server.ts` (~15 lines), `run.ts` | every client line joins ≥1 server line; the report shows server-measured latency next to client-measured |
| **P2 — chaos** | chaos scheduler, `FaultyStore` (stall/fail/corrupt), `spam`/`storm`/`mixed` profiles, `expected-findings.ts`, ASCII timeline with markers, `summary.json` | `cloud/sim/chaos.ts` (new), `run.ts`, `actors.ts`, `sim.test.ts` | a `mixed` run produces ≥1 EXPECTED finding and 0 BUG; killing the server mid-run still yields a complete report |
| **P3 — remote (optional)** | `riverify-sim.service` + env file on the VPS, Colab worker, optional vault-saturation run | `cloud/deploy/riverify-sim.service`, `cloud/deploy/riverify-sim.env.example`, `cloud/sim/colab-worker.py` | a remote run reproduces the local invariants; multi-IP run shows the quota capped per address |

P0 is the whole test loop: honest day, real logs, real assertions. Everything after it is more
adversarial, not more fundamental.

## 9. Deliberate non-goals

| Not building | Why | Add only if |
|---|---|---|
| k6 / artillery / vegeta / autocannon | A new dependency for traffic this zero-dep harness generates in ~150 lines. | An external team needs standard tooling or a load generator with a protocol we don't speak. |
| Prometheus + Grafana | Two files of JSONL and one report answer the question. | Runs become continuous and someone wants live dashboards. |
| Distributed coordinator / worker fleet | One process saturates a prototype server; the box, not the client, is the limit. | Mode C (second VPS) proves client-side saturation. |
| Playwright / real browser runs | `client.ts` is unit-tested; a browser adds minutes per run for the same HTTP. | The question becomes UI latency or React error boundaries under load. |
| SQLite / restart-durability work | Real gap, separate job ([`CLOUD_SAVES.md`](../app/docs/CLOUD_SAVES.md) §14). The sim *demonstrates* it, does not fix it. | Someone picks up the persistence work. |
| Fuzzing the app's importer | Different trust boundary; `cloud/validate.ts` + `zip.ts` are what the internet can reach. | An importer-side crash is suspected. |
| CI gate on sim results | Findings need a stable baseline first; flaky failure thresholds burn trust. | Two runs agree on the invariants. |

## 10. Open questions (answer before P0 lands)

1. **Where should P0 run** — your machine only, or on the VPS as a `riverify-sim.service` from the start?
   (Recommendation: local first; the VPS adds a unit to maintain before there is anything worth running
   remotely.)
2. **Is a throwaway Telegram channel + test bot acceptable** for mode E? Without it, vault behaviour
   (`sendDocument` rate limits, `file_id` round trip) stays unmeasured.
3. **Realism vs speed**: compressed day (4 min, recommended) or accelerated wall-clock (e.g. 1 h real
   time for a 24 h curve)? Compressed hides nothing that matters at this size.
4. **Report format**: `report.md` only, or also `summary.json` for diffing runs? (Recommendation: both —
   `summary.json` is 20 lines and makes "did this regression change p99?" a diff.)
5. **Should the harness ever be allowed to touch the deployed tunnel** (read-only `GET`s only), or never?
   (Recommendation: never; a second instance exists for that.)

## 11. Commands (once P0/P1 land)

```powershell
cd cloud
npm run sim -- --profile day                       # 24 h → 4 min, default seed
npm run sim -- --profile peak --seed 7             # reproducible peak run
npm run sim -- --profile spam --actor-factor 3     # 3× spammer
npm run sim -- --profile mixed --chaos spike,fail,restart --max-seconds 300
node --test cloud.test.ts sim/sim.test.ts          # unit checks, no network
```

Flags: `--profile`, `--seed`, `--compress`, `--duration`, `--actor-factor`, `--chaos`, `--spoof-ips`,
`--url` (remote target), `--port`, `--stall-ms`, `--fail-rate`, `--quota-per-ip`, `--quota-global`,
`--log-ids`, `--max-requests`, `--max-seconds`, `--max-bytes`, `--out`, `--allow-telegram`,
`--vault-test-channel`, `--allow-host`, `--allow-remote-abuse`.

## 12. Test plan for the harness itself

`cloud/sim/sim.test.ts` (pure, no network, fast) asserts:

1. the seeded scheduler is deterministic — same seed ⇒ same tick/actor/chaos schedule, different seed ⇒ different;
2. the compressed-day curve sums to the requested actor budget and is never negative;
3. percentile maths: `p50/p95/p99` on a known array, plus the empty-array case;
4. expected-status verdicts: a `201` from the `spammer` is a bug, a `429` under `quota` is success,
   an aborted request is neither;
5. the safety gate: telegram-mode target and remote `--url` refuse to start without their flags.

That is the same "one runnable check" rule the rest of `cloud/` follows: `node --test`.

## 13. What this plan deliberately leaves open

- The exact percentage split of the day profile (start at 60 % `saver`, 20 % `visitor`, 10 % `browser`,
  10 % `cleaner`/`restorer` — tune after the first real run, not before).
- Whether the `flooder`'s read path *should* be gated (measurement first, decision after).
- Whether the report ever becomes a CI gate (§9).
- Whether the harness grows a "replay a real client session" mode (record the production request shapes,
  replay them) — only worth it if the app's traffic turns out to differ from the actor model.

