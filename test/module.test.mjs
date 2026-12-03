import assert from 'node:assert/strict'
import { test } from 'node:test'
import DlzCreatorInstance, { UpgradeScripts } from '../dist/main.js'

test('API 2 entrypoint registers object variables and structured presets with the host', async () => {
	const registered = {}
	let allFeedbackChecks = 0
	const context = {
		_isInstanceContext: true,
		id: 'test-module',
		label: 'dlzcreator',
		upgradeScripts: UpgradeScripts,
		sharedUdpSocketHandlers: new Map(),
		updateStatus() {},
		setActionDefinitions: (value) => {
			registered.actions = value
		},
		setFeedbackDefinitions: (value) => {
			registered.feedbacks = value
		},
		setVariableDefinitions: (value) => {
			assert.equal(Array.isArray(value), false)
			registered.variables = value
		},
		setVariableValues: (value) => {
			registered.values = value
		},
		setPresetDefinitions: (structure, presets) => {
			assert.ok(Array.isArray(structure))
			assert.ok(presets && typeof presets === 'object')
			registered.presets = presets
			registered.structure = structure
		},
		checkAllFeedbacks: () => {
			allFeedbackChecks++
		},
		checkFeedbacks: (ids) => {
			assert.ok(ids.length > 0)
		},
	}
	const instance = new DlzCreatorInstance(context)
	try {
		await instance.init({ host: '', port: 80, bonjourHost: null, model: 'auto' })
		assert.ok(registered.actions.channel_mute)
		assert.ok(registered.variables.i_0_name)
		assert.equal(registered.values.connection_ready, 0)
		assert.equal(registered.presets.pad_0.type, 'simple')
		assert.ok(registered.structure.length)
		await instance.configUpdated({ host: '', port: 80, bonjourHost: null, model: 'dlz-creator-xs' })
		assert.ok(registered.variables.v_0_name)
		assert.equal(registered.variables.i_2_name, undefined)
		assert.ok(allFeedbackChecks > 0)
	} finally {
		await instance.destroy()
	}
})
