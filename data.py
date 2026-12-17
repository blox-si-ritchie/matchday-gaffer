"""Matchday Gaffer data layer. Every number on every screen comes from here.

CH_HOST set   -> ClickHouse Cloud (CH_USER, CH_PASSWORD, CH_PORT).
CH_HOST unset -> the same SQL on an embedded ClickHouse (chdb) in ./local_ch. Tests only: one process at a time.

python data.py setup    create tables and generate all history inside ClickHouse (wipes the gaffer database)
python data.py check    run every screen's query and print timings
"""
import json, os, sys, threading, time

TONIGHT, YOU, KICKOFF, START = 109, 1, 1200, 1095      # minutes after midnight; 1095 = 18:15
HERE = os.path.dirname(os.path.abspath(__file__))
_lock, _db = threading.RLock(), None
LAST = []                                              # recent queries, for an "under the bonnet" panel


def _client():
    global _db
    if _db is None:
        if os.getenv("CH_HOST"):
            import clickhouse_connect
            _db = clickhouse_connect.get_client(host=os.environ["CH_HOST"], port=int(os.getenv("CH_PORT", "8443")), secure=os.getenv("CH_SECURE", "true") == "true",
                                                username=os.getenv("CH_USER", "default"), password=os.getenv("CH_PASSWORD", ""))
        else:
            from chdb import session
            _db = session.Session(os.path.join(HERE, "local_ch"))
    return _db


def run(sql: str) -> None:
    with _lock:
        c = _client()
        c.command(sql) if os.getenv("CH_HOST") else c.query(sql)


def q(sql: str, **p) -> list[dict]:
    """Only ints, floats and strings go in, always as bound parameters: {name:Type} in the SQL."""
    with _lock:
        c, t = _client(), time.perf_counter()
        if os.getenv("CH_HOST"):
            rows = list(c.query(sql, parameters=p).named_results())
        else:
            out = str(c.query(sql, "JSONEachRow", params=p))
            rows = [json.loads(x) for x in out.splitlines() if x]
        LAST.append(dict(sql=" ".join(sql.split()), ms=round((time.perf_counter() - t) * 1000, 1))); del LAST[:-20]
        return rows


def clock(m): return f"{int(m) // 60:02d}:{int(m) % 60:02d}"


def setup() -> None:
    run("DROP DATABASE IF EXISTS gaffer")
    for f in ("schema.sql", "seed.sql"):
        for s in open(os.path.join(HERE, f), encoding="utf-8").read().split(";\n"):
            if s.strip(): run(s)
    fill_to(START)


def fill_to(minute: int) -> None:
    """Stream tonight's fans forward to this minute. Safe to call repeatedly; the live map follows."""
    with _lock:
        last = q("SELECT max(minute) AS m FROM gaffer.fan_positions WHERE match_id = 109")[0]["m"]
        if minute > last:
            run(f"""INSERT INTO gaffer.fan_positions SELECT * FROM (SELECT match_id, arrayJoin(range(leave_min, toUInt16(seated_min + 1))) AS minute, fan_id, team, route,
                (minute - leave_min) / greatest(1, seated_min - leave_min) AS progress FROM gaffer.journeys WHERE match_id = 109) WHERE minute > {int(last)} AND minute <= {int(minute)}""")


def rewind() -> None:
    """Back to 18:15 for the next demo run."""
    run(f"ALTER TABLE gaffer.fan_positions DELETE WHERE match_id = 109 AND minute > {START} SETTINGS mutations_sync = 2")
    run(f"ALTER TABLE gaffer.route_minute DELETE WHERE match_id = 109 AND minute > {START} SETTINGS mutations_sync = 2")


def march(minute: int) -> dict:
    """Screen 3. Live crowd by route, plus up to 250 anonymous dots to draw."""
    routes = q("SELECT route, team, uniqMerge(fans) AS fans FROM gaffer.route_minute WHERE match_id = 109 AND minute = {m:UInt16} GROUP BY route, team ORDER BY fans DESC", m=minute)
    dots = q("SELECT route, team, round(progress, 3) AS progress FROM gaffer.fan_positions WHERE match_id = 109 AND minute = {m:UInt16} AND fan_id > 5 ORDER BY cityHash64(fan_id) LIMIT 250", m=minute)
    mates = q("SELECT f.name AS name, p.route AS route, round(p.progress, 3) AS progress FROM gaffer.fan_positions AS p JOIN gaffer.fans AS f ON f.fan_id = p.fan_id WHERE p.match_id = 109 AND p.minute = {m:UInt16} AND p.fan_id BETWEEN 2 AND 5", m=minute)
    return dict(clock=clock(minute), fans=sum(r["fans"] for r in routes), routes=routes, dots=dots, mates=mates)


def pubs(minute: int) -> list[dict]:
    """Screen 4. Who is in each pub right now."""
    return q("""SELECT pub, countIf({m:UInt16} BETWEEN pub_from AND pub_to) AS fans, round(100 * countIf(team = 'home' AND {m:UInt16} BETWEEN pub_from AND pub_to) / greatest(fans, 1)) AS home_pct,
        round(1 + fans / 60) AS wait_min FROM gaffer.journeys WHERE match_id = 109 AND pub != '' GROUP BY pub ORDER BY fans DESC""", m=minute)


def crowd_choice(minute: int) -> list[dict]:
    """Tonight: what have fans who planned the District line done instead, in the last 15 minutes?"""
    return q("""SELECT route, count() AS fans FROM gaffer.journeys WHERE match_id = 109 AND planned = 'district' AND leave_min + 8 BETWEEN {m:UInt16} - 15 AND {m:UInt16} GROUP BY route ORDER BY fans DESC""", m=minute)


def fans_like_me(minute: int = 1123) -> list[dict]:
    """History: every past match with the District line off, fans at my pace who left home about when I did."""
    return q("""WITH (SELECT pace FROM gaffer.fans WHERE fan_id = 1) AS my_pace
        SELECT j.route AS route, count() AS fans, round(median(j.seated_min - j.leave_min)) AS median_min, round(100 * countIf(j.seated_min <= m.kickoff_min) / count()) AS made_it_pct
        FROM gaffer.journeys AS j JOIN gaffer.matches AS m ON m.match_id = j.match_id JOIN gaffer.fans AS f ON f.fan_id = j.fan_id
        WHERE m.tube_off AND j.match_id < 109 AND j.planned = 'district' AND f.pace BETWEEN my_pace - 0.08 AND my_pace + 0.08 AND j.leave_min BETWEEN {m:UInt16} - 20 AND {m:UInt16} + 5
        GROUP BY route ORDER BY made_it_pct DESC""", m=minute)


def games() -> dict:
    """Screen 2. Upcoming is fixed demo data; everything you've been to is queried."""
    been = q("""SELECT j.match_id AS match_id, toString(m.day) AS day, m.opponent AS opponent, m.home AS home, m.gf AS gf, m.ga AS ga, j.low_chance AS low_chance, j.seated_min <= m.kickoff_min AS in_time, round(j.miles) AS miles
        FROM gaffer.journeys AS j JOIN gaffer.matches AS m ON m.match_id = j.match_id WHERE j.fan_id = 1 AND m.season = 2026 AND j.match_id < 109 ORDER BY match_id DESC""")
    up = [dict(day="2026-12-17", opponent="Visitors", home=1, note="Tonight, 20:00"), dict(day="2026-12-26", opponent="Harbour Town", home=0, note="Leave early, 212 miles"),
          dict(day="2027-01-02", opponent="Northgate", home=1, note="The whole Back Row"), dict(day="2027-01-09", opponent="Millbrook", home=0, note="No ticket yet"), dict(day="2027-01-13", opponent="Kingsway", home=1, note="Just you so far")]
    return dict(upcoming=up, been=been, totals=dict(games=len(been), miles=sum(b["miles"] for b in been), in_time=sum(b["in_time"] for b in been)))


def league() -> dict:
    """Screen 7. Read straight from the fan_season materialized view."""
    mates = q("""SELECT f.name AS name, sum(s.games) AS games, round(sum(s.miles)) AS miles, max(s.comeback) AS comeback, min(s.finest) AS finest_min, sum(s.on_time) AS on_time
        FROM gaffer.fan_season AS s JOIN gaffer.fans AS f ON f.fan_id = s.fan_id WHERE s.season = 2026 AND s.fan_id <= 5 GROUP BY name ORDER BY comeback DESC""")
    stands = q("""SELECT stand, round(100 * countIf(seated_min <= 1200) / count(), 1) AS on_time_pct FROM gaffer.journeys WHERE match_id BETWEEN 96 AND 108 AND team = 'home' GROUP BY stand ORDER BY on_time_pct DESC""")
    return dict(mates=mates, stands=stands)


def gaffer() -> dict:
    """Screen 8. How far out his forecast was each match, and what he has learnt."""
    errs = q("SELECT match_id - 95 AS n, abs(toInt32(eta_min) - toInt32(seated_min)) AS err FROM gaffer.journeys WHERE fan_id = 1 AND match_id BETWEEN 96 AND 108 ORDER BY n")
    pace = q("SELECT round(100 * ((SELECT pace FROM gaffer.fans WHERE fan_id = 1) / avg(pace) - 1)) AS faster_pct FROM gaffer.fans")[0]["faster_pct"]
    rain = q("""SELECT round(avgIf(j.seated_min - j.leave_min, m.rain = 1) - avgIf(j.seated_min - j.leave_min, m.rain = 0), 1) AS extra FROM gaffer.journeys AS j JOIN gaffer.matches AS m ON m.match_id = j.match_id WHERE j.pub = '' AND m.tube_off = 0 AND m.match_id < 109""")[0]["extra"]
    late = q("SELECT late_min FROM gaffer.fans WHERE name = 'Tom'")[0]["late_min"]
    return dict(errors=errs, learnt=[dict(who="You", what=f"You walk {pace:.0f}% faster than most"), dict(who="Mates", what=f"Tom is usually {late} minutes late"), dict(who="Crowd", what=f"Rain adds {rain} minutes to the trip")])


def log_event(session_id: str, seq: int, minute: int, event: str, before: int, after: int) -> None:
    """Write one point of tonight's track."""
    row = [session_id, TONIGHT, YOU, seq, int(minute), event, int(before), int(after)]
    cols = ["session_id", "match_id", "fan_id", "seq", "minute", "event", "chance_before", "chance_after"]
    with _lock:
        c = _client()
        if os.getenv("CH_HOST"): c.insert("gaffer.journey_events", [row], column_names=cols)
        else: c.query("INSERT INTO gaffer.journey_events (" + ", ".join(cols) + ") SELECT {a:String}, 109, 1, {b:UInt16}, {c:UInt16}, {d:String}, {e:UInt8}, {f:UInt8}", params=dict(a=session_id, b=seq, c=int(minute), d=event, e=int(before), f=int(after)))


def track(session_id: str) -> list[dict]:
    """Screen 6. The odds line."""
    return q("SELECT minute, event, chance_before, chance_after FROM gaffer.journey_events WHERE session_id = {s:String} ORDER BY seq", s=session_id)


def stats() -> dict:
    """Real row count for the footer. Never hard-code it."""
    return dict(rows=q("SELECT sum(rows) AS n FROM system.parts WHERE database = 'gaffer' AND active")[0]["n"], last_ms=LAST[-2]["ms"] if len(LAST) > 1 else 0, queries=LAST[-5:])


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "setup":
        t = time.time(); setup(); print("ready in", round(time.time() - t, 1), "s", stats()["rows"], "rows")
    else:
        fill_to(1123)
        for name, f in dict(march=lambda: march(1123), pubs=lambda: pubs(1140), crowd=lambda: crowd_choice(1123), like_me=fans_like_me, games=games, league=league, gaffer=gaffer, stats=stats).items():
            t = time.perf_counter(); r = f(); print(f"{name:8}{(time.perf_counter() - t) * 1000:7.0f} ms ", str(r)[:520])
