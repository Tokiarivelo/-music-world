#!/usr/bin/env bash
# Prepares the clean terminal views for scene 10 of docs/video-scenario.md ("Built with Kiro").
# Usage: scripts/video/kiro-scene.sh <tree|tasks|log|skills|hooks|handoff|stats>
# Record each view in a terminal at 1920x1080, font size 28+, dark theme, one clip per view.
set -euo pipefail
cd "$(dirname "$0")/../.."

case "${1:-}" in
  tree)     # (a) 3 s: the .kiro folder
    echo '$ tree -L 2 .kiro'
    command -v tree >/dev/null && tree -L 2 --noreport -I 'generated' .kiro | head -40 \
      || find .kiro -maxdepth 2 -mindepth 1 | sort | sed -e 's|[^/]*/|  |g' | head -45 ;;
  tasks)    # (b) 5 s: a spec with ticked tasks (zoom on 2.2)
    echo '$ cat .kiro/specs/03-world-engine-core/tasks.md'
    sed -n 1,16p .kiro/specs/03-world-engine-core/tasks.md ;;
  log)      # (c) 4 s: conventional commits scoped to the spec, no merge noise
    echo '$ git log --no-merges --format="%h %s" -n 8'
    git log --no-merges --format='%h %s' -n 1000 \
      | grep -E '^[0-9a-f]+ (feat|fix)\(' | cut -c1-110 | head -8 ;;
  skills)   # (d) 4 s: skills and agents
    echo '$ ls .kiro/skills .kiro/agents'
    ls .kiro/skills | column -c 110; echo; ls .kiro/agents | sed 's/\.md$//' | column -c 110 ;;
  hooks)
    echo '$ ls .kiro/hooks'
    ls .kiro/hooks | sed 's/\.kiro\.hook$//' ;;
  handoff)  # (e) 2 s: the session handoff header
    echo '$ head -12 docs/handoff.md'
    head -12 docs/handoff.md ;;
  stats)    # numbers for the description and the lower third
    specs=$(ls -d .kiro/specs/*/ | wc -l)
    done_=$(cat .kiro/specs/*/tasks.md | grep -c '^\s*- \[x\]')
    echo "specs=$specs ticked_tasks=$done_ skills=$(ls .kiro/skills | wc -l) agents=$(ls .kiro/agents | wc -l)" \
         "hooks=$(ls .kiro/hooks | wc -l) commits=$(git rev-list --count HEAD)" ;;
  *) echo "usage: $0 <tree|tasks|log|skills|hooks|handoff|stats>" >&2; exit 2 ;;
esac
