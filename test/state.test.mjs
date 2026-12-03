import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DlzState } from '../dist/state.js'
import { ModelType } from '../dist/constants.js'

const createState = () => new DlzState({ log() {} })

test('only INIT initializes state and snapshots remove stale keys', () => {
	const state = createState()
	state.update(Object.fromEntries(Array.from({ length: 20 }, (_, index) => [`key${index}`, index])))
	assert.equal(state.initialized, false)
	const changed = state.update({ cmd: 'INIT', data: { 'i.0.mute': false, 'settings.ndi.devicename': 'Creator XS' } })
	assert.equal(state.initialized, true)
	assert.equal(state.model, ModelType.DlzCreatorXS)
	assert.equal(state.get('key0'), undefined)
	assert.ok(changed.includes('key0'))
	assert.equal(state.get('i.0.mute'), 0)
})

test('disconnection invalidates state while preserving model and explicit overrides', () => {
	const state = createState()
	state.setModelOverride('dlz-creator-xs')
	state.update({ cmd: 'INIT', data: { 'i.0.mix': 0 } })
	state.setAvailable(true)
	assert.equal(state.available, true)
	state.setAvailable(false)
	assert.equal(state.initialized, false)
	assert.equal(state.get('i.0.mix'), undefined)
	assert.equal(state.model, ModelType.DlzCreatorXS)
})

test('ignores malformed snapshots and non-scalar state values', () => {
	const state = createState()
	state.update({ cmd: 'INIT', data: [] })
	assert.equal(state.initialized, false)
	state.update({ invalid: {}, badNumber: Infinity, valid: '0' })
	assert.equal(state.get('invalid'), undefined)
	assert.equal(state.get('badNumber'), undefined)
	assert.equal(state.getBool('valid'), false)
})

test('model detection prefers channel structure over a user-editable device name', () => {
	const state = createState()
	state.update({ cmd: 'INIT', data: { 'v.0.mix': 0, 'settings.ndi.devicename': 'Podcast' } })
	assert.equal(state.model, ModelType.DlzCreatorXS)
	state.update({ cmd: 'INIT', data: { 'i.2.gain': 0, 'settings.ndi.devicename': 'My XS desk' } })
	assert.equal(state.model, ModelType.DlzCreator)
})
