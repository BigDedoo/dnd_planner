#!/usr/bin/env bash

# Delete application images of old releases and cap the Docker build cache.
#
# Usage: git rev-list LIVE | prune_releases.sh LIVE_RELEASE [PREVIOUS_RELEASE]
#
# The named releases always stay, plus the newest others up to three in total.
# Only releases listed on stdin are deleted, because Git can rebuild those.
# Volumes, database backups and all other images are left alone.

set -Eeuo pipefail

readonly keep_releases=3
readonly max_build_cache="3GB"
readonly repositories=(dnd-planner-backend dnd-planner-frontend)

if (( $# == 0 )); then
    printf 'usage: git rev-list LIVE | %s LIVE_RELEASE [PREVIOUS_RELEASE]\n' "$0" >&2
    exit 2
fi

declare -A keep=()
for release in "$@"; do
    if [[ ! "$release" =~ ^[0-9a-f]{40}$ ]]; then
        printf 'ERROR: not an exact Git SHA: %s\n' "$release" >&2
        exit 2
    fi
    keep["$release"]=1
done

mapfile -t history
image_list="$(docker image ls --format '{{.Repository}}:{{.Tag}}')"
declare -A present=()
while IFS= read -r image; do
    if [[ -n "$image" ]]; then
        present["$image"]=1
    fi
done <<< "$image_list"

removed=0
failed=0
# The history is newest first, so the most recent releases fill the free places.
for release in "${history[@]}"; do
    if [[ -z "$release" || -n "${keep["$release"]:-}" ]]; then
        continue
    fi
    images=()
    for repository in "${repositories[@]}"; do
        if [[ -n "${present["${repository}:${release}"]:-}" ]]; then
            images+=("${repository}:${release}")
        fi
    done
    if (( ${#images[@]} == ${#repositories[@]} && ${#keep[@]} < keep_releases )); then
        keep["$release"]=1
        continue
    fi
    for image in "${images[@]}"; do
        # Without --force, Docker refuses to delete an image that is in use.
        if docker image rm "$image" >/dev/null; then
            removed=$((removed + 1))
        else
            printf 'WARNING: could not delete %s\n' "$image" >&2
            failed=$((failed + 1))
        fi
    done
done
printf 'Old release images deleted: %s\n' "$removed"

# Least recently used entries go first, so the next build stays fast.
if prune_output="$(docker builder prune --force --max-used-space "$max_build_cache")"; then
    printf 'Build cache trimmed to %s. %s\n' "$max_build_cache" "${prune_output##*$'\n'}"
else
    printf 'WARNING: could not trim the Docker build cache\n' >&2
    failed=$((failed + 1))
fi

(( failed == 0 ))
