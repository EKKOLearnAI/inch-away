#!/bin/sh
set -eu

# Prefer explicit SDK paths. A local JDK can be used without changing the login shell.
if [ -z "${JAVA_HOME:-}" ] && [ -x "$PWD/.tmp/jdk21/Contents/Home/bin/java" ]; then
  export JAVA_HOME="$PWD/.tmp/jdk21/Contents/Home"
fi
if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ] && [ ! -f android/local.properties ]; then
  for sdk in "$HOME/Library/Android/sdk" "$HOME/Android"; do
    if [ -d "$sdk/platforms/android-37" ] || [ -d "$sdk/platforms/android-37.0" ]; then
      export ANDROID_HOME="$sdk"
      break
    fi
  done
fi
cd android
exec ./gradlew :app:assembleDebug
