import { useEffect, useRef, useState } from 'react'
import type { SoundGridPoint, ContourLine, SoundMonitoringPoint, WarningZone } from '@/types'

interface KrigingCanvasProps {
  gridPoints: SoundGridPoint[]
  contourLines: ContourLine[]
  monitoringPoints: SoundMonitoringPoint[]
  warningZones: WarningZone[]
  width: number
  height: number
  showGrid?: boolean
  showContours?: boolean
  showMonitoringPoints?: boolean
}

const getDecibelColor = (value: number): string => {
  if (value >= 90) return '#ff0000'
  if (value >= 80) return '#ff3333'
  if (value >= 70) return '#ff6600'
  if (value >= 60) return '#ffaa00'
  if (value >= 50) return '#ccdd00'
  if (value >= 40) return '#88cc00'
  return '#00cc00'
}

const getDecibelColorRGBA = (value: number, alpha: number = 1): string => {
  const color = getDecibelColor(value)
  const hex = color.replace('#', '')
  const r = parseInt(hex.substring(0, 2), 16)
  const g = parseInt(hex.substring(2, 4), 16)
  const b = parseInt(hex.substring(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export const KrigingCanvas = ({
  gridPoints,
  contourLines,
  monitoringPoints,
  warningZones,
  width,
  height,
  showGrid = true,
  showContours = true,
  showMonitoringPoints = true,
}: KrigingCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hoveredPoint, setHoveredPoint] = useState<SoundMonitoringPoint | null>(null)
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, width, height)

    drawBackground(ctx, width, height)

    if (showGrid && gridPoints.length > 0) {
      drawGridHeatmap(ctx, gridPoints, width, height)
    }

    if (showContours && contourLines.length > 0) {
      drawContourLines(ctx, contourLines)
    }

    drawWarningZones(ctx, warningZones)

    if (showMonitoringPoints) {
      drawMonitoringPoints(ctx, monitoringPoints)
    }

    drawLegend(ctx, width, height)
  }, [gridPoints, contourLines, monitoringPoints, warningZones, width, height, showGrid, showContours, showMonitoringPoints])

  const drawBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h)
    gradient.addColorStop(0, '#1a1a2e')
    gradient.addColorStop(1, '#16213e')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)'
    ctx.lineWidth = 1

    for (let x = 0; x < w; x += 50) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }

    for (let y = 0; y < h; y += 50) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
  }

  const drawGridHeatmap = (
    ctx: CanvasRenderingContext2D, 
    points: SoundGridPoint[], 
    w: number, 
    h: number
  ) => {
    if (points.length === 0) return

    const resolution = points.length > 1 
      ? Math.min(points[1].x - points[0].x, points[1].y - points[0].y)
      : 10

    const imageData = ctx.createImageData(w, h)
    const data = imageData.data

    const gridMap = new Map<string, number>()
    points.forEach(p => {
      gridMap.set(`${p.x},${p.y}`, p.value)
    })

    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const gridX = Math.round(x / resolution) * resolution
        const gridY = Math.round(y / resolution) * resolution
        
        const value = gridMap.get(`${gridX},${gridY}`)
        
        if (value !== undefined) {
          const color = getDecibelColor(value)
          const hex = color.replace('#', '')
          
          const idx = (y * w + x) * 4
          data[idx] = parseInt(hex.substring(0, 2), 16)
          data[idx + 1] = parseInt(hex.substring(2, 4), 16)
          data[idx + 2] = parseInt(hex.substring(4, 6), 16)
          data[idx + 3] = 180
        }
      }
    }

    ctx.putImageData(imageData, 0, 0)
  }

  const drawContourLines = (ctx: CanvasRenderingContext2D, lines: ContourLine[]) => {
    lines.forEach(line => {
      if (line.points.length < 2) return

      ctx.beginPath()
      ctx.strokeStyle = line.color
      ctx.lineWidth = 2
      ctx.shadowColor = line.color
      ctx.shadowBlur = 4

      ctx.moveTo(line.points[0].x, line.points[0].y)
      
      for (let i = 1; i < line.points.length; i++) {
        ctx.lineTo(line.points[i].x, line.points[i].y)
      }

      ctx.stroke()
      ctx.shadowBlur = 0

      if (line.points.length > 5) {
        const labelIndex = Math.floor(line.points.length / 2)
        const labelPoint = line.points[labelIndex]
        
        ctx.fillStyle = '#fff'
        ctx.font = 'bold 10px Arial'
        ctx.textAlign = 'center'
        ctx.fillText(`${line.level} dB`, labelPoint.x, labelPoint.y - 5)
      }
    })
  }

  const drawWarningZones = (ctx: CanvasRenderingContext2D, zones: WarningZone[]) => {
    zones.forEach(zone => {
      const gradient = ctx.createRadialGradient(
        zone.center.x, zone.center.y, 0,
        zone.center.x, zone.center.y, zone.radius
      )

      if (zone.status === 'danger') {
        gradient.addColorStop(0, 'rgba(255, 0, 0, 0.4)')
        gradient.addColorStop(0.7, 'rgba(255, 0, 0, 0.2)')
        gradient.addColorStop(1, 'rgba(255, 0, 0, 0)')
      } else if (zone.status === 'warning') {
        gradient.addColorStop(0, 'rgba(255, 136, 0, 0.4)')
        gradient.addColorStop(0.7, 'rgba(255, 136, 0, 0.2)')
        gradient.addColorStop(1, 'rgba(255, 136, 0, 0)')
      } else {
        gradient.addColorStop(0, 'rgba(0, 204, 0, 0.3)')
        gradient.addColorStop(0.7, 'rgba(0, 204, 0, 0.1)')
        gradient.addColorStop(1, 'rgba(0, 204, 0, 0)')
      }

      ctx.beginPath()
      ctx.arc(zone.center.x, zone.center.y, zone.radius, 0, Math.PI * 2)
      ctx.fillStyle = gradient
      ctx.fill()

      ctx.beginPath()
      ctx.arc(zone.center.x, zone.center.y, zone.radius, 0, Math.PI * 2)
      ctx.strokeStyle = zone.status === 'danger' 
        ? '#ff0000' 
        : zone.status === 'warning' 
          ? '#ff8800' 
          : '#00cc00'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.stroke()
      ctx.setLineDash([])
    })
  }

  const drawMonitoringPoints = (
    ctx: CanvasRenderingContext2D, 
    points: SoundMonitoringPoint[]
  ) => {
    points.forEach(point => {
      const color = getDecibelColor(point.decibel)
      
      const gradient = ctx.createRadialGradient(
        point.x, point.y, 0,
        point.x, point.y, 20
      )
      gradient.addColorStop(0, getDecibelColorRGBA(point.decibel, 0.6))
      gradient.addColorStop(1, getDecibelColorRGBA(point.decibel, 0))

      ctx.beginPath()
      ctx.arc(point.x, point.y, 20, 0, Math.PI * 2)
      ctx.fillStyle = gradient
      ctx.fill()

      ctx.beginPath()
      ctx.arc(point.x, point.y, 8, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.fillStyle = '#fff'
      ctx.font = 'bold 10px Arial'
      ctx.textAlign = 'center'
      ctx.fillText(`${point.decibel.toFixed(0)} dB`, point.x, point.y - 15)
    })
  }

  const drawLegend = (ctx: CanvasRenderingContext2D, w: number, _h: number) => {
    const legendX = w - 120
    const legendY = 20
    const levels = [30, 40, 50, 60, 70, 80, 90, 100]

    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
    ctx.fillRect(legendX - 10, legendY - 10, 110, levels.length * 20 + 30)

    ctx.fillStyle = '#fff'
    ctx.font = 'bold 12px Arial'
    ctx.textAlign = 'left'
    ctx.fillText('声压级 (dB)', legendX, legendY + 5)

    levels.forEach((level, index) => {
      const y = legendY + 25 + index * 18
      
      ctx.fillStyle = getDecibelColor(level)
      ctx.fillRect(legendX, y, 15, 12)
      
      ctx.fillStyle = '#fff'
      ctx.font = '10px Arial'
      ctx.fillText(`≥ ${level}`, legendX + 22, y + 10)
    })
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    setMousePos({ x, y })

    const foundPoint = monitoringPoints.find(point => {
      const distance = Math.sqrt(Math.pow(point.x - x, 2) + Math.pow(point.y - y, 2))
      return distance < 15
    })

    setHoveredPoint(foundPoint || null)
  }

  return (
    <div style={{ position: 'relative' }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ 
          borderRadius: 8,
          cursor: 'crosshair',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredPoint(null)}
      />
      
      {hoveredPoint && (
        <div
          style={{
            position: 'absolute',
            left: mousePos.x + 15,
            top: mousePos.y + 15,
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            color: '#fff',
            padding: 10,
            borderRadius: 8,
            fontSize: 12,
            pointerEvents: 'none',
            zIndex: 100,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
          }}
        >
          <div style={{ fontWeight: 'bold', marginBottom: 5 }}>
            {hoveredPoint.name}
          </div>
          <div>声压级: <span style={{ color: getDecibelColor(hoveredPoint.decibel) }}>
            {hoveredPoint.decibel.toFixed(1)} dB
          </span></div>
          <div>位置: ({hoveredPoint.x.toFixed(0)}, {hoveredPoint.y.toFixed(0)})</div>
          {hoveredPoint.latitude !== undefined && hoveredPoint.longitude !== undefined && (
            <div>坐标: ({hoveredPoint.latitude.toFixed(4)}, {hoveredPoint.longitude.toFixed(4)})</div>
          )}
        </div>
      )}
    </div>
  )
}
