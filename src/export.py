"""
export.py — JSON export layer

Writes all output files to /data/output/ for consumption by the Next.js website.
"""

import json
import os
from datetime import datetime, timezone

# Resolve output directory relative to this file's location (src/)
_SRC_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.normpath(os.path.join(_SRC_DIR, "..", "data", "output"))


def _ensure_output_dir():
    os.makedirs(OUTPUT_DIR, exist_ok=True)


def _write(filename, data):
    _ensure_output_dir()
    path = os.path.join(OUTPUT_DIR, filename)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print(f"  [ok] {filename}  ({os.path.getsize(path):,} bytes)")
    return path


# ── Individual exporters ───────────────────────────────────────────────────────

def export_standings(standings_list):
    """
    Export standings.json

    Expected schema per item:
    {
      team, team_abbr, division, elo_rating, elo_change_7d,
      wins, losses, run_diff, playoff_probability,
      win_ds, win_cs, win_ws
    }
    """
    _write("standings.json", standings_list)


def export_final_standings(standings_list, season, season_end):
    """
    Keep a copy of the standings and odds from the end of the regular season.
    Written once per season, on the first run after the last regular-season day.
    """
    path = os.path.join(OUTPUT_DIR, "standings_final.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            if json.load(f).get("season") == season:
                return
    _write("standings_final.json", {"season": season, "as_of": season_end, "standings": standings_list})


def export_ratings_history(history_dict):
    """
    Export team_ratings_history.json

    Schema: { "ATL": [{"date": "2024-04-01", "rating": 1510}, ...], ... }
    """
    _write("team_ratings_history.json", history_dict)


def export_pitchers(pitchers_list):
    """
    Export pitchers.json

    Schema per item:
    { name, team, division, era, fip, xfip, k_per_9, bb_per_9,
      whip, innings_pitched, fip_percentile, ... }
    """
    _write("pitchers.json", pitchers_list)


def export_players(players_list):
    """
    Export players.json

    Schema per item:
    { name, team, position, avg, obp, slg, ops, k_pct, bb_pct,
      avg_exit_velocity, hard_hit_pct, xba, xslg, barrel_pct,
      whiff_pct, chase_rate, <stat>_percentile, ... }
    """
    _write("players.json", players_list)


def export_pitcher_arsenal(arsenal_list):
    """Export pitcher_arsenal.json (Statcast pitch arsenal per pitcher)."""
    _write("pitcher_arsenal.json", arsenal_list)


def export_batter_vs_pitch(batter_list):
    """Export batter_vs_pitch.json (Statcast batter performance vs each pitch type)."""
    _write("batter_vs_pitch.json", batter_list)


def export_team_game_logs(team_game_logs):
    """
    Export team_game_logs.json — per-batter, per-game run value.

    Schema per item:
    { team, games: [{ date, game_pk, opponent, home, actual_runs,
                       team_rv, batters: [{name, pa, rv}] }] }
    """
    _write("team_game_logs.json", team_game_logs)


def export_war(current_war: list, legend_war: dict):
    """
    Export player_war.json and legend_war.json.

    player_war.json: [{ player_id, bref_id, name, team, g, pa, war, off_war, def_war }, ...]
    legend_war.json: { "Derek Jeter": [{ year, war, off_war, def_war }, ...], ... }

    If current_war is empty (bWAR not yet published for this season on baseball-reference),
    we preserve the existing file rather than overwriting with an empty list.
    """
    if current_war:
        _write("player_war.json", current_war)
    else:
        existing = os.path.join(OUTPUT_DIR, "player_war.json")
        if os.path.exists(existing):
            print(f"  [skip] player_war.json — fetch returned 0 rows, preserving existing file")
        else:
            _write("player_war.json", current_war)

    if legend_war:
        _write("legend_war.json", legend_war)
    else:
        existing = os.path.join(OUTPUT_DIR, "legend_war.json")
        if os.path.exists(existing):
            print(f"  [skip] legend_war.json — fetch returned 0 legends, preserving existing file")
        else:
            _write("legend_war.json", legend_war)


def export_playoff_odds(sim_results, n_sims):
    """
    Export playoff_odds.json

    sim_results: dict abbr -> {win_wildcard, win_ds, win_cs, win_ws}
    """
    results_list = [
        {"team": team, **odds}
        for team, odds in sorted(
            sim_results.items(),
            key=lambda x: x[1].get("win_ws", 0.0),
            reverse=True,
        )
    ]

    payload = {
        "last_updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S"),
        "simulations": n_sims,
        "results": results_list,
    }
    _write("playoff_odds.json", payload)
