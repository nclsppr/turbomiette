#!/usr/bin/env bash
set -euo pipefail

node worker/release-config.mjs
wrangler() { npx --yes wrangler@4.173.1 "$@" --config wrangler.release.json; }
if [[ "${MIGRATE_SCORES:-false}" == "true" ]]; then
    wrangler d1 migrations apply turbomiette-scores --remote
fi
before=$(wrangler deployments status --json)
previous=()
while IFS= read -r version; do previous+=("$version"); done < <(
    jq -er '.versions[] | .version_id + "@" + (.percentage|tostring) + "%"' <<<"$before"
)
(( ${#previous[@]} > 0 ))

tag="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
receipt=$(mktemp)
trap 'rm -f "$receipt"' EXIT
WRANGLER_OUTPUT_FILE_PATH="$receipt" wrangler versions upload --tag "$tag" --message "$GITHUB_SHA"
candidate=$(jq -ser '
    [.[] | select(.type == "version-upload" and .version == 1 and .worker_name == "turbomiette") | .version_id]
    | select(length == 1) | .[0] | strings | select(test("^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$"))
' "$receipt")
wrangler versions deploy "$candidate@100%" --yes --message "$GITHUB_SHA"

site=https://turbomiette.com
check_board() {
    local track=$1 rules=$2
    curl -fsS --max-time 8 "$site/api/leaderboard?track=$track&difficulty=picnic&rules=$rules" |
        jq -e --arg track "$track" --argjson rules "$rules" '(.entries|type) == "array" and .track == $track and .rules == $rules' >/dev/null
}
for attempt in {1..30}; do
    if [[ "$(curl -fsS --max-time 8 "$site/revision.txt?release=$GITHUB_SHA")" == "$GITHUB_SHA" ]] &&
       curl -fsS --max-time 8 "$site/api/health" | jq -e --arg candidate "$candidate" '.ready == true and .version == $candidate' >/dev/null &&
       check_board breakfast 2 && check_board breakfast 3 &&
       check_board garage-workshop 2 && check_board garage-workshop 3 && check_board garage-workshop 4; then
        exit 0
    fi
    sleep 5
done
# Only revert the deployment made by this run.
if wrangler deployments status --json | jq -e --arg id "$candidate" '.versions | length == 1 and .[0].version_id == $id' >/dev/null; then
    wrangler versions deploy "${previous[@]}" --yes --message "Restore deployment after failed score/revision checks for $GITHUB_SHA"
fi
exit 1
