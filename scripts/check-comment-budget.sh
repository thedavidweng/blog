#!/usr/bin/env bash
# Per-file comment-line budget (see docs/agents/code-style.md).
MAX_RATIO="${1:-15}"
status=0
files=$(find src tests scripts deploy \( -name .cloudflare -o -name .wrangler -o -name node_modules \) -prune -o -type f \( -name '*.ts' -o -name '*.astro' -o -name '*.mjs' \) -print) || exit 1
for f in $files; do
  total=$(grep -cE '[^[:space:]]' "$f")
  [ "${total:-0}" -eq 0 ] && continue
  comments=$(grep -E '^[[:space:]]*(//|/\*|\*)' "$f" | grep -vcE 'https?://|oxlint-|eslint-|@ts-')
  ratio=$((comments * 100 / total))
  if [ "$ratio" -gt "$MAX_RATIO" ]; then
    echo "FAIL $f : ${comments}/${total} code-lines = ${ratio}% comments (budget ${MAX_RATIO}%)"
    status=1
  fi
done
[ "$status" -eq 0 ] && echo "OK: all files within ${MAX_RATIO}% comment budget"
exit "$status"
