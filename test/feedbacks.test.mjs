import assert from 'node:assert/strict'
import { test } from 'node:test'
import { combineRgb } from '@companion-module/base'
import { DlzState } from '../dist/state.js'
import { GetFeedbacks } from '../dist/feedbacks.js'
import { GetPresets } from '../dist/presets.js'
import { GetVariableDefinitions, GetVariableValues } from '../dist/variables.js'
import { ModelType } from '../dist/constants.js'

test('feedbacks report unknown/disconnected states without stale active flags', () => {
	const state = new DlzState({ log() {} })
	const feedbacks = GetFeedbacks(state)
	state.update({ cmd: 'INIT', data: { 'i.0.mute': 1, usb: 1 } })
	assert.equal(feedbacks.channel_mute.callback({ options: { channel: 'i.0.' } }, {}), false)
	state.setAvailable(true)
	assert.equal(feedbacks.channel_mute.callback({ options: { channel: 'i.0.' } }, {}), true)
	assert.equal(feedbacks.storage_available.callback({ options: { medium: 'usb' } }, {}), true)
	state.setAvailable(false)
	assert.equal(feedbacks.storage_available.callback({ options: { medium: 'usb' } }, {}), false)
})

test('channel colors use one-based protocol indexes and zero means default', () => {
	const state = new DlzState({ log() {} })
	state.setAvailable(true)
	const feedbacks = GetFeedbacks(state)
	state.update({ 'i.0.color': 1 })
	assert.equal(feedbacks.channel_color.callback({ options: { channel: 'i.0.' } }, {}).bgcolor, combineRgb(234, 26, 91))
	assert.equal(GetVariableValues(state).i_0_color, 'Pink')
	state.update({ 'i.0.color': 0 })
	assert.equal(GetVariableValues(state).i_0_color, 'Default')
})

test('presets include pad release and all variable references follow the instance', () => {
	for (const model of Object.values(ModelType)) {
		const { structure, presets } = GetPresets(model)
		assert.equal(presets.pad_0.steps[0].up[0].actionId, 'pad_release')
		for (const preset of Object.values(presets)) {
			assert.equal(preset.type, 'simple')
			assert.equal('category' in preset, false)
			assert.doesNotMatch(preset.style.text, /\$\((dlzcreator|mackie-dlzcreator):/)
		}
		const referenced = structure.flatMap((section) => section.definitions)
		assert.deepEqual([...referenced].sort(), Object.keys(presets).sort())
		assert.equal(new Set(structure.map((section) => section.id)).size, structure.length)
		const ids = Object.keys(GetVariableDefinitions(model))
		assert.equal(ids.length, new Set(ids).size)
		assert.ok(ids.includes('command_status'))
	}
})

test('API 2 advanced feedbacks only modify declared properties in every connection state', () => {
	const state = new DlzState({ log() {} })
	const feedbacks = GetFeedbacks(state)
	for (const available of [false, true]) {
		state.setAvailable(available)
		for (const feedback of Object.values(feedbacks)) {
			if (feedback.type !== 'advanced') continue
			const result = feedback.callback({ options: { channel: 'i.0.' } }, {})
			for (const key of Object.keys(result)) assert.ok(feedback.affectedProperties.includes(key))
		}
	}
})
