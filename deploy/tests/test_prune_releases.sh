#!/usr/bin/env bash

# A command double stands in for Docker: no image, cache or container is touched.
set -euo pipefail
export LC_ALL=C
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
prune="${repo_root}/deploy/prune_releases.sh"
test_directory="$(mktemp -d /tmp/dnd-prune.XXXXXXXX)"
cleanup() {
    [[ "$test_directory" == /tmp/dnd-prune.* && -d "$test_directory" ]] || return
    rm -rf -- "$test_directory"
}
trap cleanup EXIT
export TEST_IMAGES="${test_directory}/images" TEST_CALLS="${test_directory}/calls"
export TEST_IN_USE="" TEST_LIST_FAILURE=0 TEST_PRUNE_FAILURE=0
output="${test_directory}/output"
checks=0

docker() {
    printf '%s\n' "$*" >>"$TEST_CALLS"
    case "$1 $2" in
        "image ls")
            [[ "$TEST_LIST_FAILURE" == 0 ]] || return 1
            cat "$TEST_IMAGES"
            ;;
        "image rm")
            [[ $# == 3 && "$3" != "$TEST_IN_USE" ]] || return 1
            grep -qxF -- "$3" "$TEST_IMAGES" || return 1
            grep -vxF -- "$3" "$TEST_IMAGES" >"${TEST_IMAGES}.new" || true
            mv -- "${TEST_IMAGES}.new" "$TEST_IMAGES"
            ;;
        "builder prune")
            [[ "$TEST_PRUNE_FAILURE" == 0 ]] || return 1
            printf 'ID RECLAIMABLE SIZE\nabc true 1GB\nTotal: 1GB\n'
            ;;
        *) return 99 ;;
    esac
}
export -f docker

check() {
    if ! "$@"; then
        printf 'Release cleanup test failed: assertion %s: %s\n' "$((checks + 1))" "$*" >&2
        cat "$output" >&2
        exit 1
    fi
    checks="$((checks + 1))"
}
sha() { printf '%040d' "$1"; }
history() { local n; for n in 9 8 7 6 5 4 3 2 1; do sha "$n"; printf '\n'; done; }
reset() {
    : >"$TEST_CALLS"
    printf '%s\n' postgres:17-bookworm hello-world:latest dnd-planner-frontend:ci >"$TEST_IMAGES"
    local n
    for n in "$@"; do
        printf 'dnd-planner-%s:%s\n' backend "$(sha "$n")" frontend "$(sha "$n")" >>"$TEST_IMAGES"
    done
}
run() { bash "$prune" "$@" >"$output" 2>&1; }
fails() { ! "$@"; }
# The complete set of releases that still have both images.
kept() {
    local n expected actual
    expected="$(for n in "$@"; do sha "$n"; printf '\n'; done | sort)"
    for n in backend frontend; do
        actual="$(sed -nE "s/^dnd-planner-${n}:([0-9]{40})\$/\\1/p" "$TEST_IMAGES" | sort)"
        [[ "$actual" == "$expected" ]] || return 1
    done
}
others_untouched() {
    [[ "$(grep -cE '^(postgres:17-bookworm|hello-world:latest|dnd-planner-frontend:ci)$' "$TEST_IMAGES")" == 3 ]]
}

# The live release and the two before it stay. Release 8 was never deployed.
reset 9 7 6 5 1
check run "$(sha 9)" "$(sha 7)" < <(history)
check kept 9 7 6
check others_untouched
check grep -qx 'Old release images deleted: 4' "$output"
check grep -qx 'Build cache trimmed to 3GB. Total: 1GB' "$output"
check grep -qx 'builder prune --force --max-used-space 3GB' "$TEST_CALLS"
# One image per call, no flags, and nothing else that deletes.
check fails grep -qE 'volume|system|container|image prune|^image rm .* ' "$TEST_CALLS"

# Running again changes nothing.
check run "$(sha 9)" "$(sha 7)" < <(history)
check kept 9 7 6

# An old release that was live before this one stays, whatever its age.
reset 9 8 7 6 2
check run "$(sha 9)" "$(sha 2)" < <(history)
check kept 9 8 2

# Three or fewer releases: nothing to delete.
reset 9 8 7
check run "$(sha 9)" < <(history)
check kept 9 8 7

# Half of an unfinished build is no use for a rollback.
reset 9 7 6
printf 'dnd-planner-backend:%s\n' "$(sha 8)" >>"$TEST_IMAGES"
check run "$(sha 9)" < <(history)
check kept 9 7 6

# Releases that Git does not list cannot be rebuilt, so they stay.
reset 9 8 7 6 5
check run "$(sha 9)" < <(history | grep -v '6$')
check kept 9 8 7 6
reset 9 8 7 6
check run "$(sha 9)" </dev/null
check kept 9 8 7 6

# An image in use is reported and does not stop the rest of the cleanup.
reset 9 8 7 6 5
TEST_IN_USE="dnd-planner-backend:$(sha 6)"
check fails run "$(sha 9)" < <(history)
check grep -q "WARNING: could not delete ${TEST_IN_USE}" "$output"
check grep -qx 'Old release images deleted: 3' "$output"
check grep -q '^builder prune' "$TEST_CALLS"
TEST_IN_USE=""

# Failures and bad arguments are reported, and delete nothing they should not.
reset 9 8 7 6
TEST_LIST_FAILURE=1
check fails run "$(sha 9)" < <(history)
TEST_LIST_FAILURE=0
check fails run < <(history)
check fails run "$(sha 9)" latest < <(history)
check fails run "" < <(history)
check kept 9 8 7 6
TEST_PRUNE_FAILURE=1
check fails run "$(sha 9)" < <(history)
check grep -q 'WARNING: could not trim the Docker build cache' "$output"
check kept 9 8 7

printf 'Release cleanup tests passed (%s checks)\n' "$checks"
