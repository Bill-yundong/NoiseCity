import type { WorkerMessage, WorkerResponse, SoundMonitoringPoint, PredictionResult, WarningZone } from '@/types'
import { krigingInterpolate, generateContourLines } from '@/utils/kriging'

const predictSoundField = (
  monitoringPoints: SoundMonitoringPoint[],
  gridWidth: number,
  gridHeight: number,
  resolution: number
): PredictionResult => {
  const startTime = performance.now()
  
  self.postMessage({
    type: 'progress',
    data: { progress: 0.2, message: '计算克里金插值...' }
  } as WorkerResponse)
  
  const gridPoints = krigingInterpolate(
    monitoringPoints,
    gridWidth,
    gridHeight,
    resolution
  )
  
  self.postMessage({
    type: 'progress',
    data: { progress: 0.6, message: '生成等高线...' }
  } as WorkerResponse)
  
  const contourLines = generateContourLines(gridPoints)
  
  self.postMessage({
    type: 'progress',
    data: { progress: 0.8, message: '分析预警区域...' }
  } as WorkerResponse)
  
  const warningZones = detectWarningZones(monitoringPoints, gridPoints)
  
  const endTime = performance.now()
  
  self.postMessage({
    type: 'progress',
    data: { progress: 1.0, message: '预测完成' }
  } as WorkerResponse)
  
  return {
    gridPoints,
    contourLines,
    warningZones,
    timestamp: Date.now(),
    predictionTime: endTime - startTime
  }
}

const detectWarningZones = (
  monitoringPoints: SoundMonitoringPoint[],
  _gridPoints: { x: number; y: number; value: number }[]
): WarningZone[] => {
  const zones: WarningZone[] = []
  
  const highDecibelPoints = monitoringPoints.filter(p => p.decibel >= 70)
  
  const clusteredPoints: SoundMonitoringPoint[][] = []
  const processed = new Set<string>()
  
  for (const point of highDecibelPoints) {
    if (processed.has(point.id)) continue
    
    const cluster: SoundMonitoringPoint[] = [point]
    processed.add(point.id)
    
    const queue = [point]
    while (queue.length > 0) {
      const current = queue.shift()!
      
      for (const other of highDecibelPoints) {
        if (processed.has(other.id)) continue
        
        const distance = Math.sqrt(
          Math.pow(other.x - current.x, 2) + 
          Math.pow(other.y - current.y, 2)
        )
        
        if (distance < 100) {
          cluster.push(other)
          processed.add(other.id)
          queue.push(other)
        }
      }
    }
    
    clusteredPoints.push(cluster)
  }
  
  clusteredPoints.forEach((cluster, index) => {
    const centerX = cluster.reduce((sum, p) => sum + p.x, 0) / cluster.length
    const centerY = cluster.reduce((sum, p) => sum + p.y, 0) / cluster.length
    const avgDecibel = cluster.reduce((sum, p) => sum + p.decibel, 0) / cluster.length
    
    const maxDistance = Math.max(...cluster.map(p => 
      Math.sqrt(Math.pow(p.x - centerX, 2) + Math.pow(p.y - centerY, 2))
    ))
    
    const radius = Math.max(maxDistance + 30, 50)
    
    let status: 'normal' | 'warning' | 'danger' = 'normal'
    if (avgDecibel >= 85) {
      status = 'danger'
    } else if (avgDecibel >= 75) {
      status = 'warning'
    }
    
    zones.push({
      id: `zone-${index}`,
      name: `预警区域 ${index + 1}`,
      center: { x: centerX, y: centerY },
      radius,
      avgDecibel,
      status,
      lastUpdated: Date.now()
    })
  })
  
  return zones
}

self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const message = e.data
  
  try {
    switch (message.type) {
      case 'predict': {
        if (!message.data?.monitoringPoints) {
          self.postMessage({
            type: 'error',
            message: '缺少监测点数据'
          } as WorkerResponse)
          return
        }
        
        const result = predictSoundField(
          message.data.monitoringPoints,
          message.data.gridSize?.width || 800,
          message.data.gridSize?.height || 600,
          message.data.resolution || 20
        )
        
        self.postMessage({
          type: 'result',
          data: result
        } as WorkerResponse)
        break
      }
      
      case 'interpolate': {
        if (!message.data?.monitoringPoints) {
          self.postMessage({
            type: 'error',
            message: '缺少监测点数据'
          } as WorkerResponse)
          return
        }
        
        const gridPoints = krigingInterpolate(
          message.data.monitoringPoints,
          message.data.gridSize?.width || 800,
          message.data.gridSize?.height || 600,
          message.data.resolution || 20
        )
        
        self.postMessage({
          type: 'result',
          data: { gridPoints }
        } as WorkerResponse)
        break
      }
      
      case 'clear': {
        self.postMessage({
          type: 'result',
          data: { cleared: true }
        } as WorkerResponse)
        break
      }
      
      default: {
        self.postMessage({
          type: 'error',
          message: `未知的消息类型: ${message.type}`
        } as WorkerResponse)
      }
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : '未知错误'
    } as WorkerResponse)
  }
}

export {}
