import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { DlzConnection } from '../dist/connection.js'

function fixture() {
	const events = new EventEmitter()
	const sent = []
	const updates = []
	const availability = []
	const socket = {
		on: events.on.bind(events),
		emit: (event, data) => sent.push(data),
		removeAllListeners: () => events.removeAllListeners(),
		disconnect() {},
	}
	const connection = new DlzConnection(
		{ log() {}, updateStatus() {} },
		(data) => updates.push(data),
		(ready) => availability.push(ready),
		() => socket,
	)
	connection.connect('127.0.0.1', 80)
	return { connection, events, sent, updates, availability }
}

async function initialize(context) {
	context.events.emit('connect')
	const request = context.sent.at(-1)
	context.events.emit('message', { cmd: 'INIT', id: request.id, data: { 'i.0.mute': 0 } })
	await context.connection.synchronize()
}

test('waits for INIT and does not buffer disconnected or unsynchronized writes', async () => {
	const context = fixture()
	try {
		context.connection.setState('i.0.mute', 1)
		assert.equal(context.sent.length, 0)
		context.events.emit('connect')
		assert.equal(context.connection.ready, false)
		context.connection.sendCommand('REC_START')
		assert.equal(context.sent.length, 1)
		const request = context.sent[0]
		context.events.emit('message', { cmd: 'INIT', id: request.id, data: { 'i.0.mute': 0 } })
		await context.connection.synchronize()
		assert.equal(context.connection.ready, true)
		context.events.emit('disconnect', 'transport close')
		assert.equal(context.connection.ready, false)
	} finally {
		context.connection.destroy()
	}
})

test('keeps requested writes separate from reported state and checks readback', async () => {
	const context = fixture()
	try {
		await initialize(context)
		context.connection.setState('i.0.mute', true)
		assert.equal(context.connection.pendingWrites, 1)
		assert.equal(context.updates.length, 1)
		const sync = context.connection.synchronize()
		const request = context.sent.at(-1)
		context.events.emit('message', { cmd: 'INIT', id: request.id, data: { 'i.0.mute': 1 } })
		await sync
		assert.equal(context.connection.pendingWrites, 0)
		assert.equal(context.updates.at(-1).data['i.0.mute'], 1)
	} finally {
		context.connection.destroy()
	}
})

test('rejects unsupported keys and nonfinite values without partial writes', async () => {
	const context = fixture()
	try {
		await initialize(context)
		const count = context.sent.length
		for (const data of [{ 's.mute': 1 }, { 'm.solo': 1 }, { 'i.0.mix': NaN }, { 'i.0.mix': 0, cmd: 'RESET' }]) {
			context.connection.setStates(data)
		}
		assert.equal(context.sent.length, count)
	} finally {
		context.connection.destroy()
	}
})

test('matches response command and ID, times out and rejects on disconnect', async () => {
	const context = fixture()
	try {
		await initialize(context)
		const pending = context.connection.requestCommand('SNAP_LIST')
		const request = context.sent.at(-1)
		context.events.emit('message', { cmd: 'OTHER', id: request.id, data: [] })
		context.events.emit('message', { cmd: 'SNAP_LIST', id: request.id, data: ['Show'] })
		assert.deepEqual((await pending).data, ['Show'])
		assert.equal(context.connection.diagnostics.command_status, 'response_received')
		assert.equal(context.connection.diagnostics.snapshot_list, '["Show"]')
		await assert.rejects(context.connection.requestCommand('SNAP_LIST', undefined, 5), /No response/)
		assert.equal(context.connection.diagnostics.command_status, 'timeout')
		const interrupted = context.connection.requestCommand('SNAP_LIST')
		context.events.emit('disconnect', 'transport close')
		await assert.rejects(interrupted, /disconnected/)
		assert.equal(context.connection.diagnostics.command_status, 'interrupted')
	} finally {
		context.connection.destroy()
	}
})

test('a reconnect starts a new INIT even while the old synchronization is settling', async () => {
	const context = fixture()
	try {
		context.events.emit('connect')
		const old = context.sent.at(-1)
		context.events.emit('disconnect', 'transport close')
		context.events.emit('connect')
		const current = context.sent.at(-1)
		assert.notEqual(current.id, old.id)
		await Promise.resolve()
		await Promise.resolve()
		const count = context.sent.length
		const sync = context.connection.synchronize()
		assert.equal(context.sent.length, count)
		context.events.emit('message', { cmd: 'INIT', id: current.id, data: { 'i.0.mute': 0 } })
		await sync
		assert.equal(context.connection.ready, true)
	} finally {
		context.connection.destroy()
	}
})

test('older readback does not settle a newer write to the same key', async () => {
	const context = fixture()
	try {
		await initialize(context)
		context.connection.setState('i.0.mute', 1)
		const sync = context.connection.synchronize()
		const request = context.sent.at(-1)
		context.connection.setState('i.0.mute', 0)
		context.events.emit('message', { cmd: 'INIT', id: request.id, data: { 'i.0.mute': 1 } })
		await sync
		assert.equal(context.connection.pendingWrites, 1)
	} finally {
		context.connection.destroy()
	}
})

test('invalid INIT does not release the readiness gate', async () => {
	const context = fixture()
	try {
		context.events.emit('connect')
		const request = context.sent.at(-1)
		for (const data of [null, [], {}]) context.events.emit('message', { cmd: 'INIT', id: request.id, data })
		assert.equal(context.connection.ready, false)
		assert.equal(context.updates.length, 0)
	} finally {
		context.connection.destroy()
	}
})
