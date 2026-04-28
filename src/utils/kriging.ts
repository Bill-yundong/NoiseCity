import type { SoundGridPoint, KrigingConfig, SoundMonitoringPoint, ContourLine } from '@/types'

const distance = (x1: number, y1: number, x2: number, y2: number): number => {
  return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2))
}

export const idwInterpolate = (
  monitoringPoints: SoundMonitoringPoint[],
  gridWidth: number,
  gridHeight: number,
  resolution: number,
  power: number = 2
): SoundGridPoint[] => {
  const n = monitoringPoints.length
  if (n === 0) return []
  
  if (n === 1) {
    const gridPoints: SoundGridPoint[] = []
    const value = monitoringPoints[0].decibel
    for (let x = 0; x < gridWidth; x += resolution) {
      for (let y = 0; y < gridHeight; y += resolution) {
        gridPoints.push({ x, y, value })
      }
    }
    return gridPoints
  }

  const gridPoints: SoundGridPoint[] = []
  const epsilon = 1e-10

  for (let x = 0; x < gridWidth; x += resolution) {
    for (let y = 0; y < gridHeight; y += resolution) {
      let weightSum = 0
      let weightedValueSum = 0
      
      for (const point of monitoringPoints) {
        const d = distance(x, y, point.x, point.y)
        
        if (d < epsilon) {
          weightedValueSum = point.decibel
          weightSum = 1
          break
        }
        
        const weight = 1 / Math.pow(d, power)
        weightSum += weight
        weightedValueSum += weight * point.decibel
      }
      
      let estimatedValue = weightedValueSum / weightSum
      if (isNaN(estimatedValue) || !isFinite(estimatedValue)) {
        estimatedValue = 50
      }
      
      gridPoints.push({
        x,
        y,
        value: Math.max(30, Math.min(100, estimatedValue)),
      })
    }
  }
  
  return gridPoints
}

const variogram = (h: number, config: KrigingConfig): number => {
  const { variogramModel, range, sill, nugget } = config
  
  if (h === 0) return 0
  
  const normalizedH = h / range
  
  switch (variogramModel) {
    case 'gaussian':
      return nugget + (sill - nugget) * (1 - Math.exp(-Math.pow(normalizedH, 2)))
    case 'spherical':
      if (normalizedH <= 1) {
        return nugget + (sill - nugget) * (1.5 * normalizedH - 0.5 * Math.pow(normalizedH, 3))
      }
      return sill
    case 'exponential':
      return nugget + (sill - nugget) * (1 - Math.exp(-normalizedH))
    default:
      return nugget + (sill - nugget) * (1 - Math.exp(-Math.pow(normalizedH, 2)))
  }
}

const solveLinearSystem = (A: number[][], b: number[]): number[] => {
  const n = A.length
  const augmented = A.map((row, i) => [...row, b[i]])
  
  for (let i = 0; i < n; i++) {
    let maxRow = i
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(augmented[j][i]) > Math.abs(augmented[maxRow][i])) {
        maxRow = j
      }
    }
    ;[augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]]
    
    const pivot = augmented[i][i]
    if (Math.abs(pivot) < 1e-10) {
      return Array(n).fill(0)
    }
    
    for (let j = i; j <= n; j++) {
      augmented[i][j] /= pivot
    }
    
    for (let j = 0; j < n; j++) {
      if (j !== i && Math.abs(augmented[j][i]) > 1e-10) {
        const factor = augmented[j][i]
        for (let k = i; k <= n; k++) {
          augmented[j][k] -= factor * augmented[i][k]
        }
      }
    }
  }
  
  const result = augmented.map(row => row[n])
  
  for (const val of result) {
    if (isNaN(val) || !isFinite(val)) {
      return Array(n).fill(0)
    }
  }
  
  return result
}

export const createVariogramModel = (points: SoundMonitoringPoint[]): KrigingConfig => {
  if (points.length < 2) {
    return {
      variogramModel: 'gaussian',
      range: 100,
      sill: 50,
      nugget: 5,
    }
  }

  const distances: number[] = []
  const semivariances: number[] = []
  
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = distance(points[i].x, points[i].y, points[j].x, points[j].y)
      const semivar = Math.pow(points[i].decibel - points[j].decibel, 2) / 2
      distances.push(d)
      semivariances.push(semivar)
    }
  }
  
  if (distances.length === 0) {
    return {
      variogramModel: 'gaussian',
      range: 100,
      sill: 50,
      nugget: 5,
    }
  }
  
  const maxDistance = Math.max(...distances)
  const avgSemivariance = semivariances.length > 0 
    ? semivariances.reduce((a, b) => a + b, 0) / semivariances.length 
    : 50
  
  return {
    variogramModel: 'gaussian',
    range: maxDistance * 0.6,
    sill: avgSemivariance * 2,
    nugget: avgSemivariance * 0.1,
  }
}

export const krigingInterpolate = (
  monitoringPoints: SoundMonitoringPoint[],
  gridWidth: number,
  gridHeight: number,
  resolution: number,
  config?: KrigingConfig
): SoundGridPoint[] => {
  try {
    const n = monitoringPoints.length
    if (n < 2) {
      return idwInterpolate(monitoringPoints, gridWidth, gridHeight, resolution)
    }
    
    const variogramConfig = config || createVariogramModel(monitoringPoints)
    
    const A: number[][] = []
    for (let i = 0; i < n; i++) {
      A[i] = []
      for (let j = 0; j < n; j++) {
        const d = distance(
          monitoringPoints[i].x, monitoringPoints[i].y,
          monitoringPoints[j].x, monitoringPoints[j].y
        )
        A[i][j] = variogram(d, variogramConfig)
      }
      A[i][n] = 1
    }
    A[n] = Array(n + 1).fill(1)
    A[n][n] = 0
    
    const gridPoints: SoundGridPoint[] = []
    
    for (let x = 0; x < gridWidth; x += resolution) {
      for (let y = 0; y < gridHeight; y += resolution) {
        const b: number[] = []
        for (let i = 0; i < n; i++) {
          const d = distance(
            x, y,
            monitoringPoints[i].x, monitoringPoints[i].y
          )
          b[i] = variogram(d, variogramConfig)
        }
        b[n] = 1
        
        const weights = solveLinearSystem(A, b)
        
        let estimatedValue = 0
        for (let i = 0; i < n; i++) {
          if (isNaN(weights[i]) || !isFinite(weights[i])) {
            return idwInterpolate(monitoringPoints, gridWidth, gridHeight, resolution)
          }
          estimatedValue += weights[i] * monitoringPoints[i].decibel
        }
        
        if (isNaN(estimatedValue) || !isFinite(estimatedValue) || estimatedValue < 0) {
          return idwInterpolate(monitoringPoints, gridWidth, gridHeight, resolution)
        }
        
        gridPoints.push({
          x,
          y,
          value: Math.max(30, Math.min(100, estimatedValue)),
        })
      }
    }
    
    return gridPoints
  } catch (error) {
    console.warn('Kriging interpolation failed, using IDW instead:', error)
    return idwInterpolate(monitoringPoints, gridWidth, gridHeight, resolution)
  }
}

const getDecibelColor = (value: number): string => {
  if (value >= 85) return '#ff0000'
  if (value >= 75) return '#ff4444'
  if (value >= 65) return '#ff8800'
  if (value >= 55) return '#ffcc00'
  if (value >= 45) return '#88cc00'
  return '#00cc00'
}

export const generateContourLines = (
  gridPoints: SoundGridPoint[],
  levels: number[] = [40, 50, 60, 70, 80, 90]
): ContourLine[] => {
  if (gridPoints.length === 0) return []
  
  try {
    const minX = Math.min(...gridPoints.map(p => p.x))
    const maxX = Math.max(...gridPoints.map(p => p.x))
    const minY = Math.min(...gridPoints.map(p => p.y))
    const maxY = Math.max(...gridPoints.map(p => p.y))
    
    if (!isFinite(minX) || !isFinite(maxX) || !isFinite(minY) || !isFinite(maxY)) {
      return []
    }
    
    const resolution = gridPoints.length > 1 
      ? Math.min(gridPoints[1].x - gridPoints[0].x, gridPoints[1].y - gridPoints[0].y)
      : 10
    
    if (!isFinite(resolution) || resolution <= 0) {
      return []
    }
    
    const gridMap = new Map<string, number>()
    gridPoints.forEach(p => {
      if (isFinite(p.x) && isFinite(p.y) && isFinite(p.value)) {
        gridMap.set(`${p.x},${p.y}`, p.value)
      }
    })
    
    const contourLines: ContourLine[] = []
    
    for (const level of levels) {
      const segments: { start: { x: number; y: number }; end: { x: number; y: number } }[] = []
      
      for (let x = minX; x < maxX; x += resolution) {
        for (let y = minY; y < maxY; y += resolution) {
          const v00 = gridMap.get(`${x},${y}`)
          const v10 = gridMap.get(`${x + resolution},${y}`)
          const v01 = gridMap.get(`${x},${y + resolution}`)
          const v11 = gridMap.get(`${x + resolution},${y + resolution}`)
          
          if (v00 === undefined || v10 === undefined || v01 === undefined || v11 === undefined) continue
          
          const interpolate = (x1: number, y1: number, v1: number, x2: number, y2: number, v2: number) => {
            if (Math.abs(v2 - v1) < 0.001) return null
            const t = (level - v1) / (v2 - v1)
            if (t < 0 || t > 1) return null
            return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) }
          }
          
          const edge00_10 = interpolate(x, y, v00, x + resolution, y, v10)
          const edge10_11 = interpolate(x + resolution, y, v10, x + resolution, y + resolution, v11)
          const edge01_11 = interpolate(x, y + resolution, v01, x + resolution, y + resolution, v11)
          const edge00_01 = interpolate(x, y, v00, x, y + resolution, v01)
          
          const intersections = [edge00_10, edge10_11, edge01_11, edge00_01].filter(
            (p): p is { x: number; y: number } => p !== null
          )
          
          if (intersections.length >= 2) {
            segments.push({
              start: intersections[0],
              end: intersections[1],
            })
          }
        }
      }
      
      const points: { x: number; y: number }[] = []
      segments.forEach(s => {
        if (points.length === 0 || 
            distance(points[points.length - 1].x, points[points.length - 1].y, s.start.x, s.start.y) >
            distance(points[points.length - 1].x, points[points.length - 1].y, s.end.x, s.end.y)) {
          points.push(s.start, s.end)
        } else {
          points.push(s.end, s.start)
        }
      })
      
      if (points.length > 0) {
        contourLines.push({
          level,
          points,
          color: getDecibelColor(level),
        })
      }
    }
    
    return contourLines
  } catch (error) {
    console.warn('Contour line generation failed:', error)
    return []
  }
}
