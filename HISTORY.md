# History

## v1.2.0

- Migrate to the latest stable Companion module API 2.2.2 and module tools 3.2.1
- Export the module class and upgrade scripts using the API 2 entrypoint contract
- Register object-based variable definitions and structured simple presets with stable existing ids
- Use the shared InstanceTypes schema, ESM NodeNext resolution and the required connection manifest type
- Use explicit check-all feedback calls and declare advanced feedback affected properties, including disconnected states
- Respect Companion's cancellation signal before executing queued actions
- Remove the deprecated IP regex and allow hostnames in manual connection configuration
- Update to ESLint 10 and replace the old build-tools patch with the equivalent tar 8 compatibility fix for tools 3.2.1
- Add API 2 host lifecycle, preset structure, advanced feedback and cancellation regression tests
- Retain the Node 22 runtime; require Node 22.22+ for development and Companion 5.1.2+ for use

## v1.1.0

- Wait for a full mixer snapshot before enabling control; invalidate stale state on disconnect
- Separate pending writes from reported state, read changes back, and serialize relative controls
- Correlate command responses with request IDs, report timeouts, and reject pending requests on disconnect
- Filter unsupported sample mute and master solo controls, including saved actions and presets
- Validate action options at runtime and protect formatting and deletion with explicit confirmation
- Correct native wire units for trim, EQ, dynamics, sends, FX timing, feedback, and master delay
- Correct high-pass slope values, one-based channel colors, snapshot reset, and Bluetooth disconnect commands
- Add recording continue, media seek/file selection/directory listing, pad release/configuration/sample loading, input auto gain, mix-minus, Alt mode, snapshot/preset management, and processing-preset recall
- Add connection and command diagnostics, list result variables, storage/auto-gain/mix-minus feedbacks, and new presets
- Make presets follow the instance label and release pads on button-up
- Detect models from channel structure before falling back to the device name
- Add automated protocol regression tests and run them in CI
- Filter optional de-esser bypass and mix-minus controls using the connected firmware's reported parameters
- Verify read-only state/list queries and reconnection against DLZ Creator build 1731; visually confirm and restore channel-color control on hardware
- Update to Companion API 1.15 (requires Companion 5.1.2+) while retaining the Node 22 runtime
- Update compatible dependencies and TypeScript from 5.7.3 to 6.0.3
- Use build-populated manifest versions and require explicit confirmation before formatting storage or deleting snapshots/presets

## v1.0.5

- Changes as required by BitFocus, no functional changes
- Fixed some linting errors

## v1.0.4

- Current development version
- Complete rewrite and restructure of the module
- New repository at [bitfocus/companion-module-mackie-dlzcreator](https://github.com/bitfocus/companion-module-mackie-dlzcreator)
- Migrated to TypeScript with modern tooling (ESLint, Prettier, Husky)
- Updated to @companion-module/base ~1.14.0 and Node.js 22
- Full channel control (faders, mute, solo, pan, name, color) for all channel types
- Input gain, phantom power, and auto-mix control
- Complete EQ, compressor, gate, and de-esser control
- Aux and FX send management
- FX bus control (delay, reverb)
- Recording and media player control
- Sample pad triggering and bank selection
- Snapshot management (save/load/reset)
- Bluetooth pairing control
- Real-time feedback for mute, solo, bypass, recording, and pad states
- Dynamic variables for channel names, fader levels, gain, and system status
- Pre-built button presets for common operations
- Support for both DLZ Creator (4-input) and DLZ Creator XS (2-input) models
- Auto-detection of console model

## v1.0.3

- Final release from the original repository
- Last version before the rewrite

## v1.0.0 – v1.0.2

- Initial releases from the original repository at [DSorlov/dlz-creator-companion](https://github.com/DSorlov/dlz-creator-companion) (now retired)
