#!/bin/bash
set -e

cd "$(dirname "$0")"
cd ..

for file in examples/*.ts; do
  echo "Running $file..."
  node "$file"
done

echo "All examples completed."
