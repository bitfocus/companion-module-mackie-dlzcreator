# Mackie DLZ Creator

Control the Mackie **DLZ Creator** and **DLZ Creator XS** over the mixer's
Socket.IO interface. No firmware modification or additional service is required.

Requires Companion 5.1.2 or later (module API 2.2, Node 22 runtime).

API 2 expression options are supported without changing existing action,
feedback or variable ids. Presets use the API 2 section structure. Queued actions
that Companion cancels are discarded before they are sent to the mixer.

## Configuration

Select a discovered mixer or enter its IP address and port (normally `80`).
Use automatic model detection, or select the model manually if necessary.
Detection uses the channel structure first and the device name as a fallback.

| Model          | Inputs | Players | Virtual | Aux | FX  |
| -------------- | ------ | ------- | ------- | --- | --- |
| DLZ Creator    | 4      | 3       | 0       | 4   | 2   |
| DLZ Creator XS | 2      | 2       | 2       | 2   | 2   |

## Synchronization and Safety

Actions are enabled only after a full state snapshot has arrived. Disconnection
invalidates cached state and clears active feedback. Actions are not replayed
after reconnection. Stop and pad-release actions bypass slow list requests.

Writes remain pending until a subsequent server snapshot is received. A value
that differs from the requested value is logged. This readback confirms the
server's state, not independent execution by the DSP or analog hardware.

Sample-channel mute and master solo are excluded because this server explicitly
rejects them. The same guard applies to previously saved actions. Explicit mute
requests that already match the reported state are not resent, avoiding needless
changes to the server's internal mute tracking. Pad-controlled mute can still
affect the final mute state; hardware testing is recommended for combined use.

Formatting USB/SD storage and deleting presets/snapshots require the confirmation
checkbox in the action options. Existing format actions without confirmation do
nothing. There are no firmware-update or factory-reset actions.

## Actions

| Category   | Controls                                                                                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Channel    | Fader in dB or normalized percent, relative fader adjustment in percent, mute, solo, pan, name, color, processing bypass, mix-minus                                                          |
| Input      | Gain, relative gain, phantom power, auto gain, AutoMix                                                                                                                                       |
| Processing | EQ bypass/bands/high-pass slope; compressor bypass/threshold/ratio/gain/attack/hold/release/knee; gate bypass/threshold/depth/attack/hold/release; de-esser bypass/threshold/frequency/range |
| Routing    | Aux/FX sends, aux-send mute, aux-to-USB, aux include-FX                                                                                                                                      |
| Effects    | FX bus type/bypass, reverb/delay timing and filters, voice/telephone enable, voice mode/pitch/robot size, master delay                                                                       |
| Recording  | Start, stop, pause, continue, start/stop toggle, target USB/SD, multitrack                                                                                                                   |
| Player     | Play, pause, stop, previous/next, seek in percent, select and play an audio file                                                                                                             |
| Media      | List devices or directory contents; format USB/SD with confirmation                                                                                                                          |
| Pads       | Press, release, stop all, bank selection/next/previous, pad mode/control function, load sample file                                                                                          |
| Snapshots  | Save, load, default load, list, rename, delete with confirmation                                                                                                                             |
| Presets    | List/read/rename/delete by category; recall EQ/compressor/gate/de-esser presets onto a supported channel                                                                                     |
| Bluetooth  | Enable, pair, disconnect/unpair, cancel pairing                                                                                                                                              |
| Utilities  | Censor, auto-ducking, fade control, AutoMix/Alt toggle, layout, state refresh                                                                                                                |

Media paths use `usb:/Music/Track.wav` or `sd:/Samples/Clip.wav`; directory listing
also accepts an empty path to list devices. Firmware files, absolute system paths
and parent traversal are rejected. File selection starts playback. Seek resumes
playback, matching the original server behavior. Actual audio-format support
depends on the mixer firmware.

Pad configuration and sample loading apply to the currently selected bank.
Pad presets send release on button-up, which is necessary for hold behavior.
The stop action stops **all** active pads, not an individual selected pad.

Preset read writes JSON to the result variable without applying it. Processing
preset recall applies only parameters already present on the selected channel;
it does not apply channel-source presets or alter phantom power/input gain.
Snapshot contents and default-load behavior are defined by the original server;
they do not necessarily include every fader or pad parameter.

The physical faders are not motorized. Moving a fader can override a remotely
selected level. Processing values are sent in native protocol units: dB, Hz,
milliseconds and ratios, not normalized slider positions.

## Feedback and Variables

Feedbacks include mute/solo, processing bypass, channel color/fader/gain,
phantom/AutoMix/auto gain/mix-minus, recording/player/Bluetooth states, active pads,
selected bank, effects, inserted storage, synchronized connection, pending writes
and command errors. No active device feedback is claimed while disconnected.

Channel variable prefixes are `i_0`, `p_0`, `v_0`, `s`, `a_0`, `f_0` and `m`.
For example, `$(your-instance:i_0_name)`, `$(your-instance:i_0_fader_db)`,
`$(your-instance:i_0_gain_db)` and `$(your-instance:i_0_pan)`.
Replace `your-instance` with the module instance label. Dragged presets use
instance-relative references.

Global variables include `model`, `version`, `ip`, `snapshot`, `bank` (1-based),
`rec_state`, `rec_state_text`, `rec_time`, `rec_file`, `player_name`,
`player_pos`, `player_length`, `player_remaining` and `bt_status_text`.

| Diagnostic variable | Meaning                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `connection_ready`  | 1 after successful state synchronization, otherwise 0                                  |
| `pending_writes`    | Number of keys awaiting server readback                                                |
| `last_sync`         | ISO timestamp of the last successful readback                                          |
| `last_command`      | Last non-INIT command                                                                  |
| `command_status`    | `idle`, `sent`, `waiting`, `response_received`, `rejected`, `timeout` or `interrupted` |
| `command_result`    | Last correlated response as JSON (maximum 32000 characters)                            |
| `command_error`     | Last correlated command error                                                          |
| `snapshot_list`     | Last snapshot-list result as JSON                                                      |
| `preset_list`       | Last preset-list result as JSON                                                        |
| `media_directory`   | Last directory-list result as JSON                                                     |

`sent` means only that a command was emitted. Commands known to return responses
are correlated by ID and time out after 10 seconds. Other commands are not
treated as successful merely because the server does not reply. List variables
are populated by their list actions and cleared on disconnection. Diagnostic
JSON is truncated at 32000 characters and may then be incomplete JSON.

## Verification

Run `yarn test` for isolated protocol regression tests; no mixer is contacted.
Build and lint with `yarn build` and `yarn lint`. Reference-code analysis and
simulated tests do not replace testing against the target firmware and hardware.
