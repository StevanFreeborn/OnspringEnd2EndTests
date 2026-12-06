#!/usr/bin/env bash

# Extracts artifact archives that were downloaded with the download-artifact
# action's skip-decompress option.
#
# actions/download-artifact extracts archives with unzip-stream, which can fail
# on otherwise valid ZIP files with "unexpected end of file" (Z_BUF_ERROR). The
# action retries the same bytes until the step fails. Downloading without
# decompression and extracting with Python's zipfile module avoids that bug.
#
# Usage: extractArtifactArchives.sh <source-dir> <destination-dir>
# See: https://github.com/actions/download-artifact/issues/310

set -euo pipefail

source_dir="${1:?Usage: extractArtifactArchives.sh <source-dir> <destination-dir>}"
destination_dir="${2:?Usage: extractArtifactArchives.sh <source-dir> <destination-dir>}"

if [ "$destination_dir" = "/" ]; then
  echo "::error::Refusing to extract artifacts directly into '/'."
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "::error::python3 is required to extract artifact archives."
  exit 1
fi

shopt -s nullglob
archives=("${source_dir}"/*.zip)

if [ ${#archives[@]} -eq 0 ]; then
  echo "::error::No artifact archives found in '${source_dir}'."
  exit 1
fi

rm -rf -- "$destination_dir"
mkdir -p "$destination_dir"

for archive in "${archives[@]}"; do
  echo "Extracting $(basename "$archive")..."
  python3 -m zipfile -t "$archive" >/dev/null
  python3 -m zipfile -e "$archive" "$destination_dir"
done

echo "Extracted ${#archives[@]} artifact archive(s) to '${destination_dir}'."
