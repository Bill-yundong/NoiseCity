import { useState, useEffect, useRef, useCallback } from 'react'
import type { HistoryRecord, SoundMonitoringPoint, SoundGridPoint, ContourLine, WarningZone } from '@/types'
import { formatTimestamp } from '@/utils/dataGenerator'
import { krigingInterpolate, generateContourLines } from '@/utils/kriging'

interface HistoryPlayerProps {
  records: HistoryRecord[]
  canvasWidth: number
  canvasHeight: number
  isPlaying: boolean
  onPlay: () => void
  onPause: () => void
  onRecordChange: (record: {
    monitoringPoints: SoundMonitoringPoint[]
    gridPoints: SoundGridPoint[]
    contourLines: ContourLine[]
    warningZones: WarningZone[]
  } | null) => void
  onTimeChange?: (currentIndex: number, totalRecords: number) => void
}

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

export const HistoryPlayer = ({
  records,
  canvasWidth,
  canvasHeight,
  isPlaying,
  onPlay,
  onPause,
  onRecordChange,
  onTimeChange,
}: HistoryPlayerProps) => {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [isProcessing, setIsProcessing] = useState(false)
  const animationRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)

  const processRecord = useCallback((index: number) => {
    if (index < 0 || index >= records.length) return

    const record = records[index]
    setIsProcessing(true)

    requestAnimationFrame(() => {
      const gridPoints = krigingInterpolate(
        record.monitoringPoints,
        canvasWidth,
        canvasHeight,
        30
      )

      const contourLines = generateContourLines(gridPoints)
      const warningZones = detectWarningZones(record.monitoringPoints)

      onRecordChange({
        monitoringPoints: record.monitoringPoints,
        gridPoints,
        contourLines,
        warningZones,
      })

      setCurrentIndex(index)
      setIsProcessing(false)

      if (onTimeChange) {
        onTimeChange(index, records.length)
      }
    })
  }, [records, canvasWidth, canvasHeight, onRecordChange, onTimeChange])

  useEffect(() => {
    if (!isPlaying || records.length === 0) {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
      return
    }

    const animate = (timestamp: number) => {
      if (lastTimeRef.current === 0) {
        lastTimeRef.current = timestamp
      }

      const elapsed = timestamp - lastTimeRef.current
      const frameInterval = 1000 / playbackSpeed

      if (elapsed >= frameInterval) {
        lastTimeRef.current = timestamp

        setCurrentIndex(prev => {
          const nextIndex = (prev + 1) % records.length
          processRecord(nextIndex)
          return nextIndex
        })
      }

      animationRef.current = requestAnimationFrame(animate)
    }

    animationRef.current = requestAnimationFrame(animate)

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [isPlaying, playbackSpeed, records.length, processRecord])

  useEffect(() => {
    if (records.length > 0 && !isPlaying) {
      processRecord(currentIndex)
    }
  }, [records])

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newIndex = parseInt(e.target.value, 10)
    processRecord(newIndex)
    lastTimeRef.current = 0
  }

  const handlePlayPause = () => {
    if (isPlaying) {
      onPause()
    } else {
      lastTimeRef.current = 0
      onPlay()
    }
  }

  const handleStepBackward = () => {
    const newIndex = Math.max(0, currentIndex - 1)
    processRecord(newIndex)
  }

  const handleStepForward = () => {
    const newIndex = Math.min(records.length - 1, currentIndex + 1)
    processRecord(newIndex)
  }

  const handleJumpToStart = () => {
    processRecord(0)
    setCurrentIndex(0)
  }

  const handleJumpToEnd = () => {
    const lastIndex = records.length - 1
    processRecord(lastIndex)
    setCurrentIndex(lastIndex)
  }

  if (records.length === 0) {
    return (
      <div style={{
        padding: 20,
        backgroundColor: '#1a1a2e',
        borderRadius: 8,
        textAlign: 'center',
        color: '#888',
      }}>
        暂无历史数据
      </div>
    )
  }

  const currentRecord = records[currentIndex]

  return (
    <div style={{
      backgroundColor: '#1a1a2e',
      borderRadius: 8,
      padding: 16,
      color: '#fff',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
      }}>
        <div style={{ fontSize: 14, fontWeight: 'bold' }}>
          历史数据回放
        </div>
        <div style={{ fontSize: 12, color: '#aaa' }}>
          {currentRecord ? formatTimestamp(currentRecord.timestamp) : '--'}
        </div>
      </div>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
      }}>
        <button
          onClick={handleJumpToStart}
          style={controlButtonStyle}
          title="跳到开始"
        >
          ⏮
        </button>
        
        <button
          onClick={handleStepBackward}
          style={controlButtonStyle}
          title="上一帧"
        >
          ⏪
        </button>
        
        <button
          onClick={handlePlayPause}
          style={{
            ...controlButtonStyle,
            backgroundColor: isPlaying ? '#ff4444' : '#4488ff',
            padding: '8px 20px',
          }}
        >
          {isPlaying ? '⏸ 暂停' : '▶ 播放'}
        </button>
        
        <button
          onClick={handleStepForward}
          style={controlButtonStyle}
          title="下一帧"
        >
          ⏩
        </button>
        
        <button
          onClick={handleJumpToEnd}
          style={controlButtonStyle}
          title="跳到结束"
        >
          ⏭
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, color: '#aaa' }}>速度:</span>
          {[0.5, 1, 2, 4].map(speed => (
            <button
              key={speed}
              onClick={() => setPlaybackSpeed(speed)}
              style={{
                padding: '4px 8px',
                borderRadius: 4,
                border: 'none',
                backgroundColor: playbackSpeed === speed ? '#4488ff' : '#2a2a4e',
                color: '#fff',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}>
        <span style={{ fontSize: 12, minWidth: 80, textAlign: 'center' }}>
          {currentIndex + 1} / {records.length}
        </span>
        <input
          type="range"
          min={0}
          max={records.length - 1}
          value={currentIndex}
          onChange={handleSliderChange}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: '#2a2a4e',
            outline: 'none',
            cursor: 'pointer',
            accentColor: '#4488ff',
          }}
        />
      </div>

      {isProcessing && (
        <div style={{
          marginTop: 8,
          textAlign: 'center',
          fontSize: 12,
          color: '#ffaa00',
        }}>
          正在处理数据...
        </div>
      )}
    </div>
  )
}

const controlButtonStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderRadius: 4,
  border: 'none',
  backgroundColor: '#2a2a4e',
  color: '#fff',
  fontSize: 14,
  cursor: 'pointer',
}
