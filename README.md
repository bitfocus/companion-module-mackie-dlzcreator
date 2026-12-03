# companion-module-mackie-dlzcreator

Companion module for the [Mackie DLZ Creator](https://mackie.com/dlz-creator) and DLZ Creator XS digital mixers.

[![Build Status](https://img.shields.io/github/actions/workflow/status/bitfocus/companion-module-mackie-dlzcreator/build.yml?branch=main)](https://github.com/bitfocus/companion-module-mackie-dlzcreator/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Features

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
- Supports both DLZ Creator (4-input) and DLZ Creator XS (2-input) models
- Auto-detection of console model

## Control and Diagnostics

The module waits for an `INIT` snapshot before enabling actions. Writes are tracked
separately from reported values and checked with a subsequent snapshot. Relative
actions run in order; stop and pad-release commands bypass slow list requests.
Readback confirms the server's state, not independent hardware execution.

Additional controls include recording continue, media seek and file selection,
directory listing, pad release and configuration, sample loading, auto gain,
mix-minus, snapshot/preset listing and management, and EQ/dynamics preset recall.
Connection status, pending writes, command results, and errors are available as
variables and feedbacks. See [module help](companion/HELP.md) for details.

USB/SD formatting and preset/snapshot deletion require explicit confirmation in
the action options. Firmware updates and factory reset are not exposed.

Processing parameters use native protocol units (dB, Hz, milliseconds, ratios),
not the reference application's internal normalized slider values. Existing
buttons keep their configured values, but the outgoing values are now corrected.

## Requirements

- Mackie DLZ Creator or DLZ Creator XS running firmware with web UI
- Network connectivity between Companion and the mixer (same subnet)
- [Bitfocus Companion](https://bitfocus.io/companion) v5.1.2 or later (module API 1.15)

## Development

```bash
# Install dependencies
yarn install

# Build
yarn build

# Watch mode
yarn dev

# Lint
yarn lint

# Build and run protocol regression tests (no mixer required)
yarn test

# Format
yarn format

# Package for distribution
yarn package
```

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT — see [LICENSE](LICENSE) for details.

## Maintainers

- **Daniel Sörlöv** ([@dsorlov](https://github.com/dsorlov))
