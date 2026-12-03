import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GetActions } from '../dist/actions.js'
import { GetPresets } from '../dist/presets.js'
import { DlzState } from '../dist/state.js'
import { ModelType } from '../dist/constants.js'

function fixture() {
	const sent = []
	const logs = []
	const instance = { log: (...args) => logs.push(args) }
	const state = new DlzState(instance)
	state.update({ cmd: 'INIT', data: { 'i.0.mute': 0, 'i.0.mix': 0 } })
	state.setAvailable(true)
	const connection = {
		ready: true,
		pendingWrites: 0,
		setState: (key, value) => sent.push({ [key]: value }),
		setStates: (values) => sent.push(values),
		sendCommand: (cmd, args) => sent.push({ cmd, args }),
		requestCommand: async (cmd, args) => {
			sent.push({ cmd, args })
			return { data: [] }
		},
		synchronize: async () => {},
	}
	const actions = GetActions(connection, state, instance)
	const run = (id, options = {}) => actions[id].callback({ options }, {})
	return { sent, logs, state, connection, actions, run }
}

test('excludes known unsupported mute and solo channels, including saved actions', async () => {
	const context = fixture()
	await context.run('channel_mute', { channel: 's.', value: '1' })
	await context.run('channel_solo', { channel: 'm.', value: '1' })
	assert.equal(context.sent.length, 0)
	for (const model of Object.values(ModelType)) {
		const { presets } = GetPresets(model)
		assert.equal(presets.s_mute, undefined)
		assert.equal(presets.m_solo, undefined)
	}
})

test('filters optional channel controls using the reported firmware capabilities', async () => {
	const context = fixture()
	context.state.update({ 'i.0.ds.bypass': 0, 'p.0.mixminus': 0 })
	const actions = GetActions(context.connection, context.state, { log() {} })
	assert.deepEqual(
		actions.ds_bypass.options.find((option) => option.id === 'channel').choices.map((choice) => choice.id),
		['i.0.'],
	)
	assert.deepEqual(
		actions.channel_mixminus.options.find((option) => option.id === 'channel').choices.map((choice) => choice.id),
		['p.0.'],
	)
	await actions.ds_bypass.callback({ options: { channel: 'p.0.', value: '1' } }, {})
	await actions.channel_mixminus.callback({ options: { channel: 'i.0.', value: '1' } }, {})
	assert.equal(context.sent.length, 0)
	await actions.channel_mixminus.callback({ options: { channel: 'p.0.', value: '1' } }, {})
	assert.deepEqual(context.sent, [{ 'p.0.mixminus': 1 }])
})

test('validates action values and requires synchronization', async () => {
	const context = fixture()
	for (const level of [NaN, Infinity, -1000, 1000, '0']) {
		await context.run('channel_fader', { channel: 'i.0.', level })
	}
	await context.run('input_gain', { channel: 'i.9.', gain: 10 })
	context.connection.ready = false
	await context.run('channel_mute', { channel: 'i.0.', value: 'toggle' })
	assert.equal(context.sent.length, 0)
})

test('explicit mute is a no-op when the reported value already matches', async () => {
	const context = fixture()
	await context.run('channel_mute', { channel: 'i.0.', value: '0' })
	assert.equal(context.sent.length, 0)
	await context.run('channel_mute', { channel: 'i.0.', value: '1' })
	assert.deepEqual(context.sent, [{ 'i.0.mute': 1 }])
})

test('sends processing parameters in native wire units rather than normalized UI values', async () => {
	const context = fixture()
	for (const [id, options, expected] of [
		['eq_band_gain', { channel: 'i.0.', band: 'b1', gain: -6 }, { 'i.0.eq.b1.gain': -6 }],
		['eq_band_freq', { channel: 'i.0.', band: 'b1', freq: 1000 }, { 'i.0.eq.b1.freq': 1000 }],
		['eq_band_q', { channel: 'i.0.', band: 'b1', q: 2 }, { 'i.0.eq.b1.q': 2 }],
		['eq_hp_slope', { channel: 'i.0.', slope: '1' }, { 'i.0.eq.hp.slope': 12 }],
		['comp_thresh', { channel: 'i.0.', thresh: -30 }, { 'i.0.comp.thresh': -30 }],
		['comp_attack', { channel: 'i.0.', attack: 20 }, { 'i.0.comp.attack': 20 }],
		['gate_depth', { channel: 'i.0.', depth: -40 }, { 'i.0.gate.depth': -40 }],
		['ds_freq', { channel: 'i.0.', freq: 6000 }, { 'i.0.ds.freq': 6000 }],
		['aux_send_level', { channel: 'i.0.', aux: '0', level: -12 }, { 'i.0.aux.0.value': -12 }],
		['fx_send_level', { channel: 'i.0.', fx: '0', level: -12 }, { 'i.0.fx.0.value': -12 }],
		['rev_time', { bus: '1', time: 2000 }, { 'f.1.time': 2000 }],
		['del_feedback', { bus: '0', feedback: 50 }, { 'f.0.feedback': 50 }],
		['master_delay', { delay: 100 }, { 'm.delay': 100 }],
	]) {
		await context.run(id, options)
		assert.deepEqual(context.sent.at(-1), expected, id)
	}
})

test('uses server-supported commands and protects existing format actions', async () => {
	const context = fixture()
	await context.run('snap_reset')
	await context.run('bt_unpair')
	await context.run('usb_format')
	await context.run('sd_format', { confirm: false })
	assert.deepEqual(
		context.sent.map((entry) => entry.cmd),
		['SNAP_DEFAULT_LOAD', 'BT_PAIR_DISCONNECT'],
	)
	await context.run('usb_format', { confirm: true })
	assert.equal(context.sent.at(-1).cmd, 'FORMAT_USB')
})

test('new transport, pad, list and recording actions use exact protocol arguments', async () => {
	const context = fixture()
	await context.run('rec_continue')
	await context.run('bt_pair_cancel')
	await context.run('player_seek', { position: 25 })
	await context.run('pad_release', { pad: '2' })
	await context.run('snap_list')
	await context.run('preset_list', { type: 'eq' })
	assert.deepEqual(context.sent, [
		{ cmd: 'REC_CONT', args: {} },
		{ cmd: 'BT_PAIR_CANCEL', args: {} },
		{ cmd: 'MEDIA_SEEK', args: { pos: 0.25 } },
		{ cmd: 'PADPRSD', args: { idx: 2, val: 0 } },
		{ cmd: 'SNAP_LIST', args: {} },
		{ cmd: 'PRESET_LIST', args: { type: 'eq' } },
	])
})

test('blocks firmware and traversal paths in media actions', async () => {
	const context = fixture()
	for (const path of [
		'usb:/firmware.upd',
		'sd:/../firmware.upd',
		'/root/file.wav',
		'usb:/folder/../file.wav',
		'usb:/',
	]) {
		await context.run('player_select_track', { path })
	}
	assert.equal(context.sent.length, 0)
	await context.run('player_select_track', { path: 'usb:/Music/Track.wav' })
	assert.deepEqual(context.sent.at(-1), { cmd: 'MEDIA_SWITCH_TRACK', args: { path: 'usb:/Music/Track.wav' } })
})

test('recalls only known processing keys from native-unit presets', async () => {
	const context = fixture()
	context.state.update({ 'i.0.eq.b1.freq': 200, 'i.0.eq.b1.gain': 0 })
	context.connection.requestCommand = async () => ({ data: { 'b1.freq': 1000, 'b1.gain': -6, unknown: 1 } })
	await context.run('preset_recall', { type: 'eq', channel: 'i.0.', name: 'Speech' })
	assert.deepEqual(context.sent, [{ 'i.0.eq.b1.freq': 1000, 'i.0.eq.b1.gain': -6 }])
})

test('serializes relative actions against readback instead of stale optimistic values', async () => {
	const context = fixture()
	let pending
	context.connection.setState = (key, value) => {
		context.sent.push({ [key]: value })
		pending = { [key]: value }
		context.connection.pendingWrites = 1
	}
	context.connection.synchronize = async () => {
		context.state.update(pending)
		context.connection.pendingWrites = 0
	}
	await Promise.all([
		context.run('channel_mute', { channel: 'i.0.', value: 'toggle' }),
		context.run('channel_mute', { channel: 'i.0.', value: 'toggle' }),
	])
	assert.deepEqual(context.sent, [{ 'i.0.mute': 1 }, { 'i.0.mute': 0 }])
})

test('drops queued actions belonging to a previous connection session', async () => {
	const context = fixture()
	context.connection.session = 1
	const pending = context.run('channel_mute', { channel: 'i.0.', value: 'toggle' })
	context.connection.session = 2
	await pending
	assert.equal(context.sent.length, 0)
})

test('API 2 cancellation discards queued actions before they reach the mixer', async () => {
	const context = fixture()
	const controller = new AbortController()
	const action = context.actions.channel_mute.callback(
		{ options: { channel: 'i.0.', value: '1' } },
		{ signal: controller.signal },
	)
	controller.abort()
	await action
	assert.equal(context.sent.length, 0)
})

test('release and stop commands bypass a slow list request', async () => {
	const context = fixture()
	let finish
	context.connection.requestCommand = () =>
		new Promise((resolve) => {
			finish = resolve
		})
	const listing = context.run('snap_list')
	await Promise.resolve()
	await context.run('pad_release', { pad: '0' })
	await context.run('rec_stop')
	assert.deepEqual(
		context.sent.map((entry) => entry.cmd),
		['PADPRSD', 'REC_STOP'],
	)
	finish({ data: [] })
	await listing
})
