#!/usr/bin/env bash
# Run only in the disposable Actions checkout. Reuse the downloaded data if the
# branch moves, but always render pages and sitemaps against its latest contents.
set -euo pipefail
: "${GITHUB_REF_NAME:?Missing branch}"
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF_TYPE:-}" == branch ]] || exit 1
branch="refs/heads/$GITHUB_REF_NAME"
git check-ref-format "$branch"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

git add code-parts/topics/players-data img/skins/players img/skins/teams
git add code-parts/topics/skins-data/sticker-slabs.json img/skins/stickers/slabs
git add -u -- code-parts/topics/skins-list
git diff --quiet || { echo "Unexpected unstaged changes"; exit 1; }

# This local commit contains only inputs. Never rebase generated HTML.
inputs=""
if ! git diff --cached --quiet; then
  git commit --quiet -m "Local snapshot of player inputs"
  inputs=$(git rev-parse HEAD)
fi
only_args=()
if [[ -n "${ONLY_PLAYERS:-}" ]]; then only_args=(--only "$ONLY_PLAYERS"); fi

previous=""
for attempt in 1 2 3; do
  git fetch --no-tags origin "$branch"
  tip=$(git rev-parse FETCH_HEAD)
  if [[ "$tip" == "$previous" ]]; then
    echo "::error::Push failed without a branch change. Check repository permissions."
    exit 1
  fi
  previous=$tip
  git switch --detach "$tip"
  if [[ -n "$inputs" ]]; then
    if ! git cherry-pick --no-commit "$inputs"; then
      echo "::error::Concurrent edits to source data. Stopping to preserve both versions."
      git diff --name-only --diff-filter=U
      exit 1
    fi
  fi

  echo "Rendering player pages, wiki homepages, owners and sitemaps at $tip (attempt $attempt)"
  node code-parts/offline-scripts/static-players-fill.js --root . --verbose "${only_args[@]}"
  # Recompute sticker subtotals before rendering both wiki homepages on each attempt.
  node code-parts/topics/skins-data/pages/build-craft-totals.mjs
  node code-parts/offline-scripts/static-topics-fill.js --root . --paths '/topic.html,/ru/topic.html'
  node code-parts/topics/skins-data/pages/build-skin-owners.mjs
  node code-parts/offline-scripts/meta-and-sitemap.js

  git add code-parts/topics/skins-data/craft-totals.json
  git add code-parts/offline-scripts/page-revisions.json sitemap*.xml
  git add -u -- '*.html' ':!code-parts/**' ':!go/**'
  git add ru/topic/players/inventories topic/players/inventories
  git add ru/topic/players/inventories.html topic/players/inventories.html
  if git diff --cached --quiet; then echo "Player data unchanged"; exit 0; fi
  git commit --quiet -m "chore: update player data"
  if git push origin "HEAD:$branch"; then exit 0; fi
done
echo "::error::Failed to publish player data after three attempts"
exit 1
