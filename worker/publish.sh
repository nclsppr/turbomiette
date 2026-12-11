#!/usr/bin/env bash
set -euo pipefail

node worker/release-config.mjs
wrangler() { npx --yes wrangler@4.173.1 "$@" --config wrangler.release.json; }
if [[ "${MIGRATE_SCORES:-false}" == "true" ]]; then
    wrangler d1 migrations apply turbomiette-scores --remote
fi
before=$(wrangler deployments status --json)
mapfile -t previous < <(jq -er '.versions[] | .version_id + "@" + (.percentage|tostring) + "%"' <<<"$before")
(( ${#previous[@]} > 0 ))

tag="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
wrangler versions upload --tag "$tag" --message "$GITHUB_SHA"
candidate=$(wrangler versions list --json | jq -er --arg tag "$tag" '.[] | select(.annotations["workers/tag"] == $tag) | .id')
wrangler versions deploy "$candidate@100%" --yes --message "$GITHUB_SHA"

site=https://turbomiette.com
for attempt in {1..30}; do
    if [[ "$(curl -fsS --max-time 8 "$site/revision.txt?release=$GITHUB_SHA")" == "$GITHUB_SHA" ]] &&
       curl -fsS --max-time 8 "$site/api/health" | jq -e --arg candidate "$candidate" '.ready == true and .version == $candidate' >/dev/null &&
       curl -fsS --max-time 8 "$site/api/leaderboard?track=breakfast&difficulty=picnic&rules=2" | jq -e '(.entries|type) == "array" and .rules == 2' >/dev/null; then
        exit 0
    fi
    sleep 5
done
# Only revert the deployment made by this run.
if wrangler deployments status --json | jq -e --arg id "$candidate" '.versions | length == 1 and .[0].version_id == $id' >/dev/null; then
    wrangler versions deploy "${previous[@]}" --yes --message "Restore deployment after failed score/revision checks for $GITHUB_SHA"
fi
exit 1
