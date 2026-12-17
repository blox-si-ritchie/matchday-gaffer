INSERT INTO gaffer.matches SELECT number + 1 AS match_id, 2021 + least(5, intDiv(number, 19)) AS season, if(number < 95, toDate('2021-08-14') + intDiv(number, 19) * 365 + (number % 19) * 14, toDate('2026-08-15') + (number - 95) * 9) AS day, 1200 AS kickoff_min, arrayElement(['Harbour Town','Northgate','Millbrook','Kingsway','Redcar Bay','Ashdown','Westport','Elmfield','Stonebridge','Oakhurst','Riverton'], 1 + number % 11) AS opponent, if(number >= 95 AND number % 3 = 0, 0, 1) AS home, if(home, 0, 60 + cityHash64(number, 1) % 180) AS miles, cityHash64(number, 2) % 4 AS gf, cityHash64(number, 3) % 3 AS ga, cityHash64(number, 4) % 8 = 0 AS tube_off, cityHash64(number, 5) % 4 = 0 AS rain FROM numbers(108);
INSERT INTO gaffer.matches VALUES (109, 2026, '2026-12-17', 1200, 'Visitors', 1, 0, 0, 0, 1, 0);
INSERT INTO gaffer.fans SELECT number + 1 AS fan_id, arrayElement(['You','Priya','Tom','Dev','Jess',''], least(number + 1, 6)) AS name, if(number < 5 OR cityHash64(number, 10) % 100 < 86, 'home', 'away') AS team, if(number < 5 OR team = 'away', 'Putney End', arrayElement(['Putney End','Hammersmith End','Johnny Haynes Stand','Riverside Stand'], 1 + cityHash64(number, 11) % 4)) AS stand, if(number = 0, 1.12, 0.8 + (cityHash64(number, 12) % 1000 + cityHash64(number, 13) % 1000) / 5000) AS pace, if(number = 0, 4.1, 1 + cityHash64(number, 14) % 120 / 10) AS miles, if(number = 2, 15, cityHash64(number, 15) % 6) AS late_min FROM numbers(8000);
INSERT INTO gaffer.journeys
WITH cityHash64(m.match_id, f.fan_id) AS h,
  (cityHash64(h, 1) % 1000 + cityHash64(h, 2) % 1000 + cityHash64(h, 3) % 1000) / 1000 - 1.5 AS n1,
  cityHash64(h, 4) % 100 AS r1, cityHash64(h, 5) % 100 AS r2, cityHash64(h, 6) % 100 AS r3,
  if(f.fan_id = 1 AND m.match_id = 109, 'district', multiIf(r1 < 46, 'district', r1 < 66, 'rail', r1 < 80, 'bus', r1 < 88, 'cab', 'walk')) AS planned0,
  multiIf(m.tube_off = 0 OR planned0 != 'district', planned0, r2 < 55, 'rail', r2 < 75, 'bus', r2 < 84, 'cab', 'district') AS route0,
  transform(planned0, ['district','rail','bus','cab','walk'], [51, 73, 75, 54, 40], 60) AS base_planned,
  transform(route0, ['district','rail','bus','cab','walk'], [51, 65, 75, 54, 40], 60) + if(m.tube_off AND planned0 = 'district', 4, 0) + if(m.tube_off AND route0 = 'district', 25, 0) AS base_route,
  multiIf(r3 < 45, '', f.team = 'away', if(r3 < 85, 'Eight Bells', 'The Crabtree'), r3 < 75, 'Golden Lion', r3 < 93, 'The Crabtree', 'Eight Bells') AS pub0,
  if(pub0 = '', 0, 25) AS pub_min,
  toInt32(m.kickoff_min - base_planned / f.pace - pub_min - 14 + n1 * 14) AS leave0,
  base_route / f.pace + if(m.rain, 4, 0) + f.late_min / 3 + (cityHash64(h, 7) % 100) / 12 AS travel,
  if(m.tube_off AND planned0 = 'district' AND route0 != 'district' AND r2 % 2, 0, pub_min) AS pub_real,
  toInt32(leave0 + travel + pub_real) AS seated0,
  if(m.tube_off AND planned0 = 'district', 3 + h % 12, if(cityHash64(h, 8) % 6 = 0, 20 + h % 50, 80 + h % 18)) AS low0
SELECT m.match_id, f.fan_id, f.team, f.stand, planned0, route0, if(pub_real = 0, '', pub0), leave0, toInt32(leave0 + travel * 0.6), toInt32(leave0 + travel * 0.6 + pub_real), seated0,
  toInt32(seated0 + if(h % 2, 1, -1) * greatest(2, 14 - if(m.season = 2026, (m.match_id - 95) * 1.1, 0)) * (0.7 + (h % 40) / 100)),
  low0, if(m.home, f.miles, m.miles * 2)
FROM gaffer.matches AS m CROSS JOIN gaffer.fans AS f
WHERE cityHash64(m.match_id, f.fan_id, 9) % 1000 < 777 OR f.fan_id = 1 AND m.season = 2026 OR f.fan_id <= 3 AND m.match_id = 109;
INSERT INTO gaffer.fan_positions SELECT match_id, arrayJoin(range(leave_min, toUInt16(seated_min + 1))) AS minute, fan_id, team, route, (minute - leave_min) / greatest(1, seated_min - leave_min) AS progress FROM gaffer.journeys WHERE match_id < 109
