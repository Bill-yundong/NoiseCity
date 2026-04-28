import { useState, useEffect, useCallback, useRef } from 'react'
import type { 
  SoundMonitoringPoint, 
  SoundWaveEvent, 
  SoundGridPoint, 
  ContourLine, 
  WarningZone,
  HistoryRecord,
  WindField
} from '@/types'
import { 
  generateMonitoringPoints, 
  generateSoundWaveEvent,
  generateHistoryRecords,
  updateMonitoringPoints,
  formatTimestamp
} from '@/utils/dataGenerator'
import { krigingInterpolate, generateContourLines } from '@/utils/kriging'
import { createDefaultWindField } from '@/utils/windField'
import { KrigingCanvas } from '@/components/KrigingCanvas'
import { SoundWavePulse } from '@/components/SoundWavePulse'
import { HistoryPlayer } from '@/components/HistoryPlayer'
import { WindControlPanel } from '@/components/WindControlPanel'
import { indexedDBService } from '@/services/indexedDB'
import './App.css'

const CANVAS_WIDTH = 900
const CANVAS_HEIGHT = 600

const detectWarningZones = (points: SoundMonitoringPoint[]): WarningZone[] => {
  const zones: WarningZone[] = []
  const highDecibelPoints = points.filter(p => p.decibel >= 70)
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
          Math.pow(other.x - current.x, 2) + Math.pow(other.y - current.y, 2)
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
    if (avgDecibel >= 85) status = 'danger'
    else if (avgDecibel >= 75) status = 'warning'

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

function App() {
  const [monitoringPoints, setMonitoringPoints] = useState<SoundMonitoringPoint[]>([])
  const [gridPoints, setGridPoints] = useState<SoundGridPoint[]>([])
  const [contourLines, setContourLines] = useState<ContourLine[]>([])
  const [warningZones, setWarningZones] = useState<WarningZone[]>([])
  const [soundEvents, setSoundEvents] = useState<SoundWaveEvent[]>([])
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([])
  const [isHistoryMode, setIsHistoryMode] = useState(false)
  const [isHistoryPlaying, setIsHistoryPlaying] = useState(false)
  const [isRealTimeActive, setIsRealTimeActive] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  const [showContours, setShowContours] = useState(true)
  const [showMonitoringPoints, setShowMonitoringPoints] = useState(true)
  const [predictionTime, setPredictionTime] = useState<number>(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [savedCount, setSavedCount] = useState(0)
  const [windField, setWindField] = useState<WindField>(createDefaultWindField())

  const updateIntervalRef = useRef<number | null>(null)
  const eventIntervalRef = useRef<number | null>(null)

  const updateKrigingData = useCallback((points: SoundMonitoringPoint[]) => {
    setIsProcessing(true)
    const startTime = performance.now()

    try {
      const newGridPoints = krigingInterpolate(
        points,
        CANVAS_WIDTH,
        CANVAS_HEIGHT,
        30
      )

      const newContourLines = generateContourLines(newGridPoints)
      const newWarningZones = detectWarningZones(points)

      setGridPoints(newGridPoints)
      setContourLines(newContourLines)
      setWarningZones(newWarningZones)
      
      const endTime = performance.now()
      setPredictionTime(endTime - startTime)
      setIsProcessing(false)
    } catch (error) {
      console.error('Error updating kriging data:', error)
      setIsProcessing(false)
    }
  }, [])

  useEffect(() => {
    const initialPoints = generateMonitoringPoints(20, CANVAS_WIDTH, CANVAS_HEIGHT)
    setMonitoringPoints(initialPoints)
    updateKrigingData(initialPoints)

    const records = generateHistoryRecords(50, CANVAS_WIDTH, CANVAS_HEIGHT)
    setHistoryRecords(records)

    indexedDBService.init().catch(console.error)

    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current)
      }
      if (eventIntervalRef.current) {
        clearInterval(eventIntervalRef.current)
      }
    }
  }, [updateKrigingData])

  useEffect(() => {
    if (!isRealTimeActive || isHistoryMode) {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current)
        updateIntervalRef.current = null
      }
      if (eventIntervalRef.current) {
        clearInterval(eventIntervalRef.current)
        eventIntervalRef.current = null
      }
      return
    }

    updateIntervalRef.current = window.setInterval(() => {
      setMonitoringPoints(prev => {
        const updated = updateMonitoringPoints(prev, 3)
        updateKrigingData(updated)
        
        indexedDBService.saveRecord({
          id: `record-${Date.now()}`,
          timestamp: Date.now(),
          monitoringPoints: updated,
        }).then(() => {
          setSavedCount(prev => prev + 1)
        }).catch(console.error)
        
        return updated
      })
    }, 2000)

    eventIntervalRef.current = window.setInterval(() => {
      if (Math.random() > 0.6) {
        const newEvent = generateSoundWaveEvent(CANVAS_WIDTH, CANVAS_HEIGHT)
        setSoundEvents(prev => [...prev, newEvent])
      }
    }, 3000)

    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current)
      }
      if (eventIntervalRef.current) {
        clearInterval(eventIntervalRef.current)
      }
    }
  }, [isRealTimeActive, isHistoryMode, updateKrigingData])

  const handleHistoryRecordChange = useCallback((data: {
    monitoringPoints: SoundMonitoringPoint[]
    gridPoints: SoundGridPoint[]
    contourLines: ContourLine[]
    warningZones: WarningZone[]
  } | null) => {
    if (data) {
      setMonitoringPoints(data.monitoringPoints)
      setGridPoints(data.gridPoints)
      setContourLines(data.contourLines)
      setWarningZones(data.warningZones)
    }
  }, [])

  const toggleMode = () => {
    if (isHistoryMode) {
      setIsHistoryMode(false)
      setIsHistoryPlaying(false)
      const newPoints = generateMonitoringPoints(20, CANVAS_WIDTH, CANVAS_HEIGHT)
      setMonitoringPoints(newPoints)
      updateKrigingData(newPoints)
    } else {
      setIsHistoryMode(true)
    }
  }

  const addRandomEvent = () => {
    const intensity = 60 + Math.random() * 35
    const newEvent = generateSoundWaveEvent(CANVAS_WIDTH, CANVAS_HEIGHT, intensity)
    setSoundEvents(prev => [...prev, newEvent])
  }

  const stats = {
    avgDecibel: monitoringPoints.length > 0 
      ? monitoringPoints.reduce((sum, p) => sum + p.decibel, 0) / monitoringPoints.length 
      : 0,
    maxDecibel: monitoringPoints.length > 0 
      ? Math.max(...monitoringPoints.map(p => p.decibel)) 
      : 0,
    minDecibel: monitoringPoints.length > 0 
      ? Math.min(...monitoringPoints.map(p => p.decibel)) 
      : 0,
    warningCount: warningZones.length,
    dangerCount: warningZones.filter(z => z.status === 'danger').length,
  }

  return (
    <div className="app">
      <header className="header">
        <h1>城市声环境态势监测系统</h1>
        <div className="header-info">
          <span className={`mode-badge ${isHistoryMode ? 'history-mode' : 'realtime-mode'}`}>
            {isHistoryMode ? '历史回放模式' : '实时监测模式'}
          </span>
          <span className="timestamp">{formatTimestamp(Date.now())}</span>
        </div>
      </header>

      <div className="main-content">
        <aside className="sidebar">
          <div className="control-panel">
            <h3>控制面板</h3>
            
            <div className="control-group">
              <button 
                className={`control-btn ${!isHistoryMode ? 'active' : ''}`}
                onClick={toggleMode}
              >
                实时监测
              </button>
              <button 
                className={`control-btn ${isHistoryMode ? 'active' : ''}`}
                onClick={toggleMode}
              >
                历史回放
              </button>
            </div>

            {!isHistoryMode && (
              <div className="control-group">
                <button 
                  className={`control-btn ${isRealTimeActive ? 'active' : ''}`}
                  onClick={() => setIsRealTimeActive(!isRealTimeActive)}
                >
                  {isRealTimeActive ? '暂停更新' : '开始更新'}
                </button>
                <button 
                  className="control-btn"
                  onClick={addRandomEvent}
                >
                  模拟噪声事件
                </button>
              </div>
            )}

            <div className="control-group">
              <h4>显示选项</h4>
              <label className="checkbox-label">
                <input 
                  type="checkbox" 
                  checked={showGrid}
                  onChange={(e) => setShowGrid(e.target.checked)}
                />
                热力图网格
              </label>
              <label className="checkbox-label">
                <input 
                  type="checkbox" 
                  checked={showContours}
                  onChange={(e) => setShowContours(e.target.checked)}
                />
                等高线
              </label>
              <label className="checkbox-label">
                <input 
                  type="checkbox" 
                  checked={showMonitoringPoints}
                  onChange={(e) => setShowMonitoringPoints(e.target.checked)}
                />
                监测点
              </label>
            </div>
          </div>

          <WindControlPanel 
            windField={windField}
            onWindFieldChange={setWindField}
          />

          <div className="stats-panel">
            <h3>统计信息</h3>
            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-value">{stats.avgDecibel.toFixed(1)}</div>
                <div className="stat-label">平均声压级 (dB)</div>
              </div>
              <div className="stat-item high">
                <div className="stat-value">{stats.maxDecibel.toFixed(1)}</div>
                <div className="stat-label">最高声压级 (dB)</div>
              </div>
              <div className="stat-item low">
                <div className="stat-value">{stats.minDecibel.toFixed(1)}</div>
                <div className="stat-label">最低声压级 (dB)</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{stats.warningCount}</div>
                <div className="stat-label">预警区域数</div>
              </div>
              {stats.dangerCount > 0 && (
                <div className="stat-item danger">
                  <div className="stat-value">{stats.dangerCount}</div>
                  <div className="stat-label">危险区域数</div>
                </div>
              )}
              <div className="stat-item">
                <div className="stat-value">{predictionTime.toFixed(0)}</div>
                <div className="stat-label">计算耗时 (ms)</div>
              </div>
            </div>
          </div>

          <div className="monitoring-list">
            <h3>监测点列表</h3>
            <div className="points-list">
              {monitoringPoints.map(point => (
                <div key={point.id} className="point-item">
                  <div className="point-name">{point.name}</div>
                  <div 
                    className="point-decibel"
                    style={{ 
                      color: point.decibel >= 75 ? '#ff4444' : 
                              point.decibel >= 60 ? '#ffaa00' : '#88cc00'
                    }}
                  >
                    {point.decibel.toFixed(1)} dB
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <main className="content-area">
          <div className="canvas-container">
            <div className="canvas-wrapper">
              <KrigingCanvas
                gridPoints={gridPoints}
                contourLines={contourLines}
                monitoringPoints={monitoringPoints}
                warningZones={warningZones}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                showGrid={showGrid}
                showContours={showContours}
                showMonitoringPoints={showMonitoringPoints}
              />
              
              {!isHistoryMode && (
                <div className="pulse-overlay">
                  <SoundWavePulse
                    events={soundEvents}
                    warningZones={warningZones}
                    canvasWidth={CANVAS_WIDTH}
                    canvasHeight={CANVAS_HEIGHT}
                    windField={windField}
                  />
                </div>
              )}
            </div>

            {isProcessing && (
              <div className="processing-overlay">
                <div className="processing-spinner"></div>
                <span>正在处理数据...</span>
              </div>
            )}
          </div>

          {isHistoryMode && (
            <div className="history-player-wrapper">
              <HistoryPlayer
                records={historyRecords}
                canvasWidth={CANVAS_WIDTH}
                canvasHeight={CANVAS_HEIGHT}
                isPlaying={isHistoryPlaying}
                onPlay={() => setIsHistoryPlaying(true)}
                onPause={() => setIsHistoryPlaying(false)}
                onRecordChange={handleHistoryRecordChange}
              />
            </div>
          )}
        </main>
      </div>

      <footer className="footer">
        <div className="tech-info">
          <span>React + TypeScript</span>
          <span>Framer Motion</span>
          <span>Canvas Kriging</span>
          <span>Web Worker</span>
          <span>IndexedDB</span>
        </div>
        <div className="status-info">
          <span>已保存记录: {savedCount}</span>
          <span>历史数据: {historyRecords.length} 条</span>
        </div>
      </footer>
    </div>
  )
}

export default App
