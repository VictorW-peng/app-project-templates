#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
mkdir -p "$fixture/scripts/linux" "$fixture/bin"
cp service.sh "$fixture/"
cp scripts/linux/{service,project,runtime,toolchain}.sh "$fixture/scripts/linux/"
cd "$fixture"
# Keep dispatch, build and listener validation. Never probe a port or start a managed process.
cat >> scripts/linux/service.sh <<'SH'
port_in_use() { return 1; }
start_managed() { "${COMMAND[@]}"; }
SH
cat > bin/java <<'SH'
#!/usr/bin/env bash
set -eu
if [[ $1 == -version ]]; then echo 'java version "17.0.20"'; exit; fi
[[ $1 == -jar && -s $2 ]]
case ${3-} in
  --listener) echo "$APP_ENV $FIXTURE_PORT" >> listeners; echo "127.0.0.1 $FIXTURE_PORT" ;;
  --startup-action=prepare) echo 'startup-v1 ready' ;;
  *) cat "$2" >> launches ;;
esac
SH
cat > bin/mvn <<'SH'
#!/usr/bin/env bash
set -eu
case ${!#} in
  --version) echo 'Apache Maven 3.9.16 Java version: 17.0.20' ;;
  dependency:go-offline) : ;;
  package)
    echo package >> packages
    mkdir -p "$classes" "$(dirname "$jar")"
    cp -R "$main/resources/." "$classes/"
    cat "$classes"/* > "$jar"
    [[ ! -f fail-package ]] ;;
  *) exit 2 ;;
esac
SH
touch bin/javac
chmod +x bin/*
ROOT=$PWD
source scripts/linux/project.sh
jar=$JAR
main=app-business/src/main
classes=app-business/target/classes
mkdir -p app-{common,core,system,business,server}
touch app-{common,core,system,business,server}/pom.xml
mkdir -p .mvn "$main"/{java,resources} "${main%/*}/test"
touch pom.xml .mvn/maven-settings.xml
echo keep > "$main/resources/kept"
echo stale > "$main/resources/old file"
invoke() {
  env -i PATH="$fixture/bin:$PATH" jar="$jar" main="$main" classes="$classes" \
    FIXTURE_PORT="${port-15001}" MAVEN_ARGS="${args-}" MAVEN_OPTS="${opts-}" bash service.sh "$@"
}
expect() {
  local count=$1
  shift
  invoke "$@"
  [[ $(wc -l < packages) == "$count" ]] || { echo "Unexpected package count for $*" >&2; exit 1; }
}
expect 1 install
expect 1 prepare local
expect 1 run local
touch .env.test "${main%/*}/test/Test.java" .runtime/service.log
port=15002 expect 1 start test
[[ $(tail -1 listeners) == 'test 15002' ]]
expect 1 restart local
echo changed > "$main/java/Main.java"
expect 2 run local
rm "$main/resources/old file"
expect 3 run local
[[ $(<"$jar") == keep && $(tail -1 launches) == keep ]]
echo flags > .mvn/maven.config
expect 4 run local
echo changed > app-core/pom.xml
if invoke prepare local 2>error; then exit 1; fi
grep -q 'install first' error
expect 5 install
echo updated > .mvn/maven-settings.xml
if invoke run local 2>error; then exit 1; fi
grep -q 'install first' error
expect 6 install
expect 6 run test
echo replaced > "$jar"
expect 7 run local
rm "$jar"
expect 8 run local
echo invalid > .runtime/jar-build
expect 9 run local
rm .runtime/jar-build
expect 10 run local
args=-Dfixture=private-arg
expect 11 run local
opts=-Dfixture=private-opt
expect 12 run local
if grep -q private .runtime/jar-build; then exit 1; fi
expect 13 build production
expect 13 prepare test
expect 13 run local
touch fail-package
before="$(wc -l < launches)"
echo newer > "$main/resources/kept"
if invoke restart local; then exit 1; fi
[[ $(wc -l < launches) == "$before" && $(<"${jar%/*}/run.jar") == keep ]]
rm fail-package
expect 15 run local
[[ $(tail -1 launches) == newer ]]
expect 15 run test
# The Docker builder sources only toolchain.sh and never consults the launch receipt.
echo invalid > .runtime/jar-build
env -i PATH="$fixture/bin:$PATH" jar="$jar" main="$main" classes="$classes" bash -euo pipefail -c '
  ROOT=$PWD; RUNTIME=$PWD/.runtime
  source scripts/linux/toolchain.sh
  compile_jar
'
[[ $(wc -l < packages) == 16 && $(<.runtime/jar-build) == invalid ]]
# Production and unpacked releases must run without Maven.
printf '#!/bin/bash\nexit 1\n' > bin/mvn
invoke run production
cp "$jar" app.jar
rm pom.xml
invoke run local
echo 'Java backend JAR reuse contracts passed.'
