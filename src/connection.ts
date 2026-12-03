import { InstanceStatus, type InstanceBase } from '@companion-module/base'
import { io, Socket } from 'socket.io-client'
import { SOCKET_EVENT, RECONNECT_INTERVAL } from './constants.js'
import type { ModuleConfig } from './config.js'

export type StateUpdateCallback = (data: Record<string, any>) => void

type PendingRequest = {
	command: string
	resolve: (data: any) => void
	reject: (error: Error) => void
	timer: ReturnType<typeof setTimeout>
}

function isRecord(value: unknown): value is Record<string, any> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Manages the Socket.io connection to a DLZ Creator mixer.
 */
export class DlzConnection {
	private socket: Socket | null = null
	private instance: InstanceBase<ModuleConfig>
	private onStateUpdate: StateUpdateCallback
	private _connected = false
	private _ready = false
	private nextId = 1
	private requests = new Map<number, PendingRequest>()
	private writes = new Map<string, { value: string | number; revision: number }>()
	private revision = 0
	private syncTimer: ReturnType<typeof setTimeout> | null = null
	private syncPromise: Promise<void> | null = null
	private generation = 0
	private _lastSync = ''
	private _lastCommand = ''
	private _commandStatus = 'idle'
	private _commandResult = ''
	private _commandError = ''
	private _snapshots = ''
	private _presets = ''
	private _mediaDirectory = ''
	private latestCommandId = 0

	get diagnostics(): Record<string, string | number> {
		return {
			connection_ready: Number(this._ready),
			pending_writes: this.writes.size,
			last_sync: this._lastSync,
			last_command: this._lastCommand,
			command_status: this._commandStatus,
			command_result: this._commandResult,
			command_error: this._commandError,
			snapshot_list: this._snapshots,
			preset_list: this._presets,
			media_directory: this._mediaDirectory,
		}
	}

	constructor(
		instance: InstanceBase<ModuleConfig>,
		onStateUpdate: StateUpdateCallback,
		private onAvailabilityChange: (ready: boolean) => void = () => {},
		private createSocket: typeof io = io,
	) {
		this.instance = instance
		this.onStateUpdate = onStateUpdate
	}

	get connected(): boolean {
		return this._connected
	}

	get ready(): boolean {
		return this._ready
	}

	get pendingWrites(): number {
		return this.writes.size
	}

	get session(): number {
		return this.generation
	}

	connect(host: string, port: number): void {
		this.disconnect()

		const url = `http://${host}:${port}`
		this.instance.log('debug', `Connecting to ${url}`)

		this.socket = this.createSocket(url, {
			transports: ['websocket'],
			reconnection: true,
			reconnectionDelay: RECONNECT_INTERVAL,
			reconnectionDelayMax: RECONNECT_INTERVAL * 2,
			timeout: 10000,
		})

		this.socket.on('connect', () => {
			this.instance.log('info', `Connected to DLZ Creator at ${url}`)
			this._connected = true
			this.instance.updateStatus(InstanceStatus.Connecting, 'Synchronizing mixer state')
			void this.synchronize().catch(() => {})
		})

		this.socket.on('disconnect', (reason: string) => {
			this.instance.log('warn', `Disconnected: ${reason}`)
			this.reset('Mixer disconnected')
			this.instance.updateStatus(InstanceStatus.Disconnected)
		})

		this.socket.on('connect_error', (err: Error) => {
			this.instance.log('error', `Connection error: ${err.message}`)
			this.reset('Mixer connection failed')
			this.instance.updateStatus(InstanceStatus.ConnectionFailure)
		})

		this.socket.on(SOCKET_EVENT, (data: any) => {
			this.receive(data)
		})
	}

	private receive(data: unknown): void {
		if (Array.isArray(data)) {
			for (const message of data) this.receive(message)
			return
		}
		if (!isRecord(data)) return
		if (data.cmd === 'INIT') {
			if (!isRecord(data.data) || Object.keys(data.data).length === 0) return
			this.onStateUpdate(data)
		} else if (this._ready) {
			this.onStateUpdate(data)
		}
		const request = typeof data.id === 'number' ? this.requests.get(data.id) : undefined
		if (request && request.command === data.cmd) {
			clearTimeout(request.timer)
			this.requests.delete(data.id)
			if (data.cmd !== 'INIT') {
				const result = JSON.stringify(data.data ?? data).slice(0, 32000)
				if (data.cmd === 'SNAP_LIST') this._snapshots = result
				if (data.cmd === 'PRESET_LIST') this._presets = result
				if (data.cmd === 'MEDIA_DIR') this._mediaDirectory = result
				if (data.id === this.latestCommandId) {
					const error =
						data.data === false
							? `${data.cmd} returned false`
							: isRecord(data.data) && typeof data.data.msg === 'string'
								? data.data.msg
								: ''
					this._commandStatus = error ? 'rejected' : 'response_received'
					this._commandResult = result
					this._commandError = error
				}
				this.onAvailabilityChange(this._ready)
			}
			request.resolve(data)
		}
	}

	private reset(reason: string): void {
		this.generation++
		this._connected = false
		this._ready = false
		if (this.syncTimer) clearTimeout(this.syncTimer)
		this.syncTimer = null
		this.syncPromise = null
		this.writes.clear()
		this._lastSync = ''
		this._snapshots = ''
		this._presets = ''
		this._mediaDirectory = ''
		if (this._commandStatus === 'waiting' || this._commandStatus === 'sent') {
			this._commandStatus = 'interrupted'
			this._commandError = reason
		}
		for (const request of this.requests.values()) {
			clearTimeout(request.timer)
			request.reject(new Error(reason))
		}
		this.requests.clear()
		this.onAvailabilityChange(false)
	}

	disconnect(): void {
		this.reset('Connection closed')
		if (this.socket) {
			this.socket.removeAllListeners()
			this.socket.disconnect()
			this.socket = null
			this._connected = false
		}
	}

	/**
	 * Send a message to the mixer.
	 * For state changes: send { "key": value }
	 * For commands: send { cmd: "CMD_NAME", args: { ... } }
	 */
	send(data: Record<string, any>): void {
		if (this.socket && this._connected) {
			this.socket.emit(SOCKET_EVENT, data)
		}
	}

	setState(key: string, value: string | number | boolean): void {
		this.setStates({ [key]: value })
	}

	setStates(data: Record<string, any>): void {
		if (!this._ready) {
			this.instance.log('warn', 'State change ignored: mixer is not synchronized')
			return
		}
		const payload: Record<string, string | number> = {}
		for (const [key, raw] of Object.entries(data)) {
			const value = typeof raw === 'boolean' ? Number(raw) : raw
			if (
				!key ||
				['cmd', 'id', '__proto__', 'constructor', 'prototype', 'm.solo', 's.mute'].includes(key) ||
				(typeof value !== 'string' && typeof value !== 'number') ||
				(typeof value === 'number' && !Number.isFinite(value))
			) {
				this.instance.log('warn', `Invalid or unsupported state write: ${key}`)
				return
			}
			payload[key] = value
		}
		if (!Object.keys(payload).length) return
		for (const [key, value] of Object.entries(payload)) this.writes.set(key, { value, revision: ++this.revision })
		this.send(payload)
		this.onAvailabilityChange(true)
		this.scheduleSync()
	}

	private scheduleSync(): void {
		if (this.syncTimer) return
		this.syncTimer = setTimeout(() => {
			this.syncTimer = null
			void this.synchronize().catch(() => {})
		}, 150)
	}

	async synchronize(): Promise<void> {
		if (this.syncPromise) return this.syncPromise
		if (this.syncTimer) clearTimeout(this.syncTimer)
		this.syncTimer = null
		const revision = this.revision
		const socket = this.socket
		const generation = this.generation
		this.syncPromise = this.requestCommand('INIT')
			.then((response) => {
				if (generation !== this.generation || socket !== this.socket || !this._connected) return
				for (const [key, write] of this.writes) {
					if (write.revision > revision) continue
					if (response.data[key] !== write.value)
						this.instance.log('warn', `Mixer state differs from requested value: ${key}`)
					this.writes.delete(key)
				}
				this._ready = true
				this._lastSync = new Date().toISOString()
				this.onAvailabilityChange(true)
				this.instance.updateStatus(InstanceStatus.Ok)
			})
			.catch((error: unknown) => {
				if (generation === this.generation && socket === this.socket && this._connected) {
					this._ready = false
					this.onAvailabilityChange(false)
					this.instance.updateStatus(InstanceStatus.ConnectionFailure, String(error))
				}
				throw error
			})
			.finally(() => {
				if (generation === this.generation && socket === this.socket) {
					this.syncPromise = null
					if (this._ready && this.writes.size) this.scheduleSync()
					else if (this._connected && !this._ready) {
						this.syncTimer = setTimeout(() => {
							this.syncTimer = null
							void this.synchronize().catch(() => {})
						}, RECONNECT_INTERVAL)
					}
				}
			})
		return this.syncPromise
	}

	async requestCommand(cmd: string, args?: Record<string, any>, timeout = 10000): Promise<Record<string, any>> {
		if (!this._connected || (cmd !== 'INIT' && !this._ready))
			return Promise.reject(new Error('Mixer is not synchronized'))
		const id = this.nextId++
		if (cmd !== 'INIT') this.trackCommand(cmd, id, 'waiting')
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.requests.delete(id)
				if (cmd !== 'INIT' && id === this.latestCommandId) {
					this._commandStatus = 'timeout'
					this._commandError = `No response to ${cmd} within ${timeout} ms`
					this.onAvailabilityChange(this._ready)
				}
				reject(new Error(`No response to ${cmd} within ${timeout} ms`))
			}, timeout)
			this.requests.set(id, { command: cmd, resolve, reject, timer })
			this.send({ cmd, id, ...(args ? { args } : {}) })
		})
	}

	private trackCommand(command: string, id: number, status: string): void {
		this.latestCommandId = id
		this._lastCommand = command
		this._commandStatus = status
		this._commandResult = ''
		this._commandError = ''
		this.onAvailabilityChange(this._ready)
	}

	/**
	 * Send a command to the mixer.
	 */
	sendCommand(cmd: string, args?: Record<string, any>): void {
		if (!this._ready) {
			this.instance.log('warn', `Command ignored while mixer is not synchronized: ${cmd}`)
			return
		}
		if (
			[
				'SNAP_SAVE',
				'SNAP_LOAD',
				'SNAP_DEFAULT_LOAD',
				'SNAP_LIST',
				'PRESET_READ',
				'PRESET_LIST',
				'PRESET_WRITE',
			].includes(cmd)
		) {
			void this.requestCommand(cmd, args)
				.then(() => this.scheduleSync())
				.catch((error: unknown) => this.instance.log('warn', String(error)))
			return
		}
		const id = this.nextId++
		const payload: Record<string, any> = { cmd, id }
		this.trackCommand(cmd, id, 'sent')
		if (args) payload.args = args
		this.send(payload)
		this.scheduleSync()
	}

	destroy(): void {
		this.disconnect()
	}
}
