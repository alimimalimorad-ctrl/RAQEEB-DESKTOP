# RAQEEB project checkpoint

Last updated: 2026-12-15

## Android worker app

- Branch: `feature/android-worker-foreground-service`
- Pull request: https://github.com/alimimalimorad-ctrl/RAQEEB-DESKTOP/pull/2 (draft; not merged).
- Latest verified app source commit: `901998829f7a552a429f0c7cd9f294d578860a4b`.
- GitHub Actions build: https://github.com/alimimalimorad-ctrl/RAQEEB-DESKTOP/actions/runs/49549734766
- Build result: SUCCESS.
- Artifact: `raqeeb-worker-debug-apk`, artifact ID `16883443156`.
- APK extracted from the artifact and verified as an Android APK archive; size 3,248,638 bytes.
- Local inspection copy SHA-256: `fabb74ebd32f1cebd3131bd272f1211de408546da4f1628335b52d87119b0889`.
- Includes the custom RAQEEB launcher icon, consent-first server activation, visible foreground location notification, and a stop action.
- The live registration route was checked: registration redirects to `/worker.html?token=...`, matching the Android app's token capture path.
- Supabase `worker-tracking` Edge Function is ACTIVE, version 10, with `verify_jwt=false`; its `consent` and `location` payload fields match the Android client.
- No database, Edge Function, or production deployment changes were made.

## Windows desktop installer

- Windows PR: https://github.com/alimimalimorad-ctrl/RAQEEB-DESKTOP/pull/1 (draft; not merged).
- Password visibility duplicate-toggle guard is on branch `fix/avoid-duplicate-password-toggle`.
- Windows PR build: https://github.com/alimimalimorad-ctrl/RAQEEB-DESKTOP/actions/runs/49550690960
- Build result: SUCCESS for commit `651876cfa3b06bb24c706488d8b29cde7ef3408a`.
- Artifact ID: `16885680931`; installer file `RAQEEB-Setup-1.0.1.exe` extracted and verified as a Windows NSIS PE executable (100,177,071 bytes).
- The installer has not yet been installed or tested on the user's Windows computer. Treat it as a test build, not a final production release.

## Important limitations / next steps

1. APK is a DEBUG build, not a signed production release.
2. It has not yet been installed or field-tested on a physical HONOR phone.
3. Test registration, explicit consent, precise GPS permission, ongoing notification, sending points while the app is backgrounded, stopping sharing, and server-side consent revocation.
4. Review Android battery optimization behavior on HONOR; do not claim guaranteed tracking after force-stop or manufacturer restrictions.
5. Continue the Windows installer build/test separately. Windows PR: https://github.com/alimimalimorad-ctrl/RAQEEB-DESKTOP/pull/1 (draft; not merged).
6. Do not merge either PR or deploy to production until review and device/functional tests pass.

## Production protection

Keep the existing production app and data unchanged during development. The correct owner account is `alimimalimorad@gmail.com`; do not confuse it with the similarly named empty account. Never delete or overwrite worker/site data during testing.
