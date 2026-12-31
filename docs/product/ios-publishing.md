# Publishing LingoMage for iPhone (iOS Chimera)

How to build, sign, and publish LingoMage's standalone iOS app (Chimera) under an Apple Developer account. For low-level host behavior, simulator tests, and the full release checklist, see App²'s [iOS Chimera guide](https://github.com/javiercmh/appapp/blob/dev/docs/CHIMERA_IOS.md).

## 1. Prerequisites on a Mac

- **Mac with full Xcode** (Command Line Tools alone cannot build for iOS; deployment target is iOS 17.0+).
- **XcodeGen** (`brew install xcodegen`) and **Python 3** (plus macOS's built-in `sips` for generating the 1024×1024 app icon).
- **Clean checkouts of both repositories** side by side at the commits to release:
  - `appapp` (the App² iOS Chimera host and build CLI)
  - `lingomage` (the subapp, `manifest.json`, and `chimera.json`)

## 2. Apple Developer account & signing

- **Paid Apple Developer Program membership** signed into Xcode (the generated project uses `CODE_SIGN_STYLE = Automatic`).
- **Apple Developer Team ID** (10-character ID from Apple Developer Portal → Membership), passed via `CHIMERA_IOS_DEVELOPMENT_TEAM` or `--development-team`.
- **Bundle ID**: `chimera.json` sets `identity.ios.bundleId` to `com.wynh.lingomage`. Register it under the publishing team if available; otherwise change `identity.ios.bundleId` to a unique reverse-DNS identifier owned by that team.
- **Unique build number**: set `CHIMERA_IOS_BUILD_NUMBER` (numeric, e.g. `1`, `2`, …) for each upload to App Store Connect.

## 3. Build and upload

From the `appapp` repository root:

```sh
# Validate configuration and packaged files
./chimera/chimera validate ../lingomage --platform ios

# Build a signed Release archive (.xcarchive)
CHIMERA_IOS_DEVELOPMENT_TEAM=<TEAM_ID> \
CHIMERA_IOS_BUILD_NUMBER=1 \
./chimera/chimera build ../lingomage --platform ios --archive
```

The archive is written to `chimera/out/<bundleId>/<bundleId>.xcarchive`.

1. Open the `.xcarchive` in **Xcode Organizer** (`Window → Organizer`).
2. Run **Validate App** to catch signing or metadata issues.
3. Click **Distribute App → App Store Connect** to upload to **TestFlight** first, test on a physical iPhone, and then submit for App Review.

**Handoff alternative (no CLI needed by the publisher):** build the Xcode project on another Mac with `./chimera/chimera build ../lingomage --platform ios --stage-only <dir>` and hand over `<dir>`. The publisher opens `Chimera.xcodeproj`, selects their Team under Signing & Capabilities, and archives directly in Xcode.

## 4. App Store Connect & compliance

Required before App Review (not all needed for internal TestFlight):

- **Privacy Policy URL**: [`PRIVACY.md`](../../PRIVACY.md) on `main` (`https://github.com/javiercmh/lingomage/blob/main/PRIVACY.md`), also linked in the app's Settings. Update it when data handling changes.
- **Support URL**: public support page or repository issue tracker.
- **Store listing**: description, keywords, age rating, privacy disclosures (on-device data and user-configured AI providers), and target device screenshots.
- **App Review notes & reviewer path**: iOS Chimera supports the providers in `chimera.json`, including ChatGPT sign-in. Provide clear review instructions and, if needed for reviewers to test generation, a temporary test API key or endpoint in App Review notes.
- **Licensing**: the packaged word lists are under CC BY-SA 4.0 and ODbL 1.0, which allow commercial use with credit and under the same license for changed lists — see [`README.md`](../../README.md#license). Until level check 2026-12-31.3 some were for non-commercial use only, so older versions of the app still are.

## 5. Pre-submission verification

Verify on a physical iPhone (via TestFlight) on both a fresh install and an upgrade over an existing install with saved stories:

- Layout and system integration: safe areas, keyboard, VoiceOver, Japanese ruby, selection, translation, speech, photo import (on-device Vision OCR), and notifications (including denial/revocation in iOS Settings).
- Offline reading and JSON data backup/restore.
- AI provider connection, disabling/removing a service, story generation, cancellation, network loss, and foreground recovery.
