#!/usr/bin/env bash
# Runs every e2e suite, each against a fresh seeded database. Linux/macOS dev helper (box CI).
# Needs: built backend jar, vite dev server on :5173, node with playwright-core (npm i in e2e/), Chrome (CHROME_PATH).
set -u
cd "$(dirname "$0")/../backend"
JAVA=${JAVA:-java}
reset() {
  pkill -f insurewise-backend >/dev/null 2>&1; sleep 2
  rm -rf data uploads
  nohup "$JAVA" -jar target/insurewise-backend-*.jar > ../logs/backend.log 2>&1 &
  for _ in $(seq 1 90); do curl -sf localhost:8080/api/health >/dev/null && return 0; sleep 1; done
  echo "backend did not start"; exit 1
}
mkdir -p ../logs
status=0
for suite in verify.mjs ui.mjs verify-phase2.mjs ui-phase2.mjs verify-70.mjs ui-70.mjs; do
  echo "=== $suite"; reset
  node "../e2e/$suite" | tee "/tmp/iw-$suite.log" | grep -E "^(FAIL|ALL)" ; [ "${PIPESTATUS[0]}" -eq 0 ] || status=1
  echo "  $(grep -c '^PASS' /tmp/iw-$suite.log) passed, $(grep -c '^FAIL' /tmp/iw-$suite.log) failed"
done
reset
exit $status
