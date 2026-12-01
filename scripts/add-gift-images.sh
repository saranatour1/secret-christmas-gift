#!/usr/bin/env bash
# Uploads pictures to Convex file storage and adds them to the gift pool.
# Visitors get each new picture at a random place among the gifts they
# haven't opened yet.
#
# Usage: scripts/add-gift-images.sh [--prod] <file> <alt text> [<file> <alt text> ...]
#
# Without --prod this targets your dev deployment. The alt text describes the
# picture for screen readers, for example "Blue sky with soft white clouds".
set -euo pipefail

target=()
if [ "${1:-}" = "--prod" ]; then
  target=(--prod)
  shift
fi
if [ $# -eq 0 ] || [ $(($# % 2)) -ne 0 ]; then
  echo "Usage: $0 [--prod] <file> <alt text> [<file> <alt text> ...]" >&2
  exit 1
fi

# `convex run` prints the function's result as JSON on stdout.
run() {
  pnpm exec convex run "${target[@]}" "$@"
}

while [ $# -gt 0 ]; do
  file=$1
  alt=$2
  shift 2
  upload_url=$(run gifts:generateUploadUrl | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8"))')
  storage_id=$(curl -sSf -X POST -H "Content-Type: $(file --brief --mime-type "$file")" \
    --data-binary @"$file" "$upload_url" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).storageId')
  args=$(node -p 'JSON.stringify({ storageId: process.argv[1], alt: process.argv[2] })' "$storage_id" "$alt")
  run gifts:addImage "$args" >/dev/null
  echo "Added $file ($storage_id)"
done
