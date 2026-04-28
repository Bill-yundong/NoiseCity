export interface SoundMonitoringPoint {
  id: string
  name: string
  x: number
  y: number
  decibel: number
  timestamp: number
  latitude?: number
  longitude?: number
}

export interface SoundGridPoint {
  x: number
  y: number
  value: number
}

export interface ContourLine {
  level: number
  points: { x: number; y: number }[]
  color: string
}

export interface SoundWaveEvent {
  id: string
  x: number
  y: number
  intensity: number
  timestamp: number
  type: 'pulse' | 'warning'
}

export interface WarningZone {
  id: string
  name: string
  center: { x: number; y: number }
  radius: number
  avgDecibel: number
  status: 'normal' | 'warning' | 'danger'
  lastUpdated: number
}

export interface HistoryRecord {
  id: string
  timestamp: number
  monitoringPoints: SoundMonitoringPoint[]
  contourData?: SoundGridPoint[]
}

export interface KrigingConfig {
  variogramModel: 'gaussian' | 'spherical' | 'exponential'
  range: number
  sill: number
  nugget: number
}

export interface PredictionResult {
  gridPoints: SoundGridPoint[]
  contourLines: ContourLine[]
  warningZones: WarningZone[]
  timestamp: number
  predictionTime: number
}

export interface WorkerMessage {
  type: 'predict' | 'interpolate' | 'clear'
  data?: {
    monitoringPoints?: SoundMonitoringPoint[]
    config?: KrigingConfig
    gridSize?: { width: number; height: number }
    resolution?: number
  }
}

export interface WorkerResponse {
  type: 'progress' | 'result' | 'error'
  data?: unknown
  message?: string
}

export interface WindField {
  direction: number
  speed: number
  gustFactor: number
  turbulence: number
}

export type WindDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'Calm'

export const WIND_DIRECTION_ANGLES: Record<WindDirection, number> = {
  'N': 0,
  'NE': 45,
  'E': 90,
  'SE': 135,
  'S': 180,
  'SW': 225,
  'W': 270,
  'NW': 315,
  'Calm': 0,
}

export const WIND_DIRECTION_NAMES: Record<WindDirection, string> = {
  'N': '北风',
  'NE': '东北风',
  'E': '东风',
  'SE': '东南风',
  'S': '南风',
  'SW': '西南风',
  'W': '西风',
  'NW': '西北风',
  'Calm': '无风',
}

export type WindSpeedLevel = 'Calm' | 'Light' | 'Moderate' | 'Strong' | 'Storm'

export const WIND_SPEED_VALUES: Record<WindSpeedLevel, number> = {
  'Calm': 0,
  'Light': 2,
  'Moderate': 5,
  'Strong': 10,
  'Storm': 20,
}

export const WIND_SPEED_NAMES: Record<WindSpeedLevel, string> = {
  'Calm': '无风',
  'Light': '微风',
  'Moderate': '中风',
  'Strong': '强风',
  'Storm': '暴风',
}

export interface WindVector {
  u: number
  v: number
}

export interface WindParticle {
  x: number
  y: number
  speed: number
  angle: number
  size: number
  opacity: number
}
