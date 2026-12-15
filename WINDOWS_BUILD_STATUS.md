# Windows build validation

This branch contains the Windows desktop password-visibility guard fix.

The Windows installer workflow is configured on the base branch to run for pull requests targeting `main`. This file exists only to trigger and document validation of this draft pull request; it does not change the desktop application's runtime behavior.

The expected output is a Windows x64 NSIS installer named `RAQEEB-Setup-1.0.1.exe`. Do not publish it as a production release until the build succeeds and login, logout, password visibility, geolocation permission, and site-name editing are tested.
