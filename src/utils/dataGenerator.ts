import type { SoundMonitoringPoint, SoundWaveEvent, HistoryRecord } from '@/types'

const monitoringPointNames = [
  '市中心广场',
  '火车站',
  '商业步行街',
  '工业区',
  '居民小区A',
  '居民小区B',
  '学校',
  '医院',
  '公园',
  '交通枢纽',
  '市场',
  '体育场',
  '图书馆',
  '会展中心',
  '机场高速',
  '地铁站',
  '公交总站',
  '酒吧街',
  '购物中心',
  '写字楼区'
]

export const generateMonitoringPoints = (
  count: number,
  width: number,
  height: number,
  baseDecibel: number = 60
): SoundMonitoringPoint[] => {
  const points: SoundMonitoringPoint[] = []
  
  for (let i = 0; i < Math.min(count, monitoringPointNames.length); i++) {
    const x = 50 + Math.random() * (width - 100)
    const y = 50 + Math.random() * (height - 100)
    
    let decibel = baseDecibel + (Math.random() - 0.5) * 30
    
    if (i === 0 || i === 1 || i === 3 || i === 9 || i === 14 || i === 17) {
      decibel = 75 + Math.random() * 20
    } else if (i === 6 || i === 7 || i === 8 || i === 12) {
      decibel = 40 + Math.random() * 15
    }
    
    points.push({
      id: `point-${i}`,
      name: monitoringPointNames[i],
      x,
      y,
      decibel: Math.max(30, Math.min(100, decibel)),
      timestamp: Date.now(),
      latitude: 39.9042 + (Math.random() - 0.5) * 0.1,
      longitude: 116.4074 + (Math.random() - 0.5) * 0.1,
    })
  }
  
  return points
}

export const generateSoundWaveEvent = (
  width: number,
  height: number,
  intensity?: number
): SoundWaveEvent => {
  const x = Math.random() * width
  const y = Math.random() * height
  const eventIntensity = intensity ?? (50 + Math.random() * 40)
  const isWarning = eventIntensity >= 75
  
  return {
    id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    x,
    y,
    intensity: eventIntensity,
    timestamp: Date.now(),
    type: isWarning ? 'warning' : 'pulse',
  }
}

export const generateHistoryRecord = (
  width: number,
  height: number,
  timestamp?: number
): HistoryRecord => {
  const points = generateMonitoringPoints(20, width, height)
  
  return {
    id: `record-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    timestamp: timestamp ?? Date.now(),
    monitoringPoints: points,
  }
}

export const generateHistoryRecords = (
  count: number,
  width: number,
  height: number,
  startTimestamp?: number
): HistoryRecord[] => {
  const records: HistoryRecord[] = []
  const baseTime = startTimestamp ?? Date.now()
  
  for (let i = 0; i < count; i++) {
    const timestamp = baseTime - (count - i) * 300000
    
    const points = generateMonitoringPoints(20, width, height, 55 + Math.random() * 20)
    
    records.push({
      id: `record-${timestamp}-${i}`,
      timestamp,
      monitoringPoints: points,
    })
  }
  
  return records
}

export const updateMonitoringPoints = (
  points: SoundMonitoringPoint[],
  volatility: number = 5
): SoundMonitoringPoint[] => {
  return points.map(point => {
    const change = (Math.random() - 0.5) * volatility * 2
    const newDecibel = point.decibel + change
    
    return {
      ...point,
      decibel: Math.max(30, Math.min(100, newDecibel)),
      timestamp: Date.now(),
    }
  })
}

export const formatTimestamp = (timestamp: number): string => {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

export const getTimeDifference = (timestamp: number): string => {
  const diff = Date.now() - timestamp
  
  if (diff < 60000) {
    return '刚刚'
  }
  if (diff < 3600000) {
    return `${Math.floor(diff / 60000)} 分钟前`
  }
  if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)} 小时前`
  }
  return `${Math.floor(diff / 86400000)} 天前`
}
