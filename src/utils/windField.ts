import type { 
  WindField, 
  WindVector, 
  WindParticle,
  WindDirection,
  WindSpeedLevel
} from '@/types'

export const degreesToRadians = (degrees: number): number => {
  return degrees * Math.PI / 180
}

export const radiansToDegrees = (radians: number): number => {
  return radians * 180 / Math.PI
}

export const windDirectionToVector = (direction: number, speed: number): WindVector => {
  const radians = degreesToRadians(direction)
  return {
    u: speed * Math.sin(radians),
    v: -speed * Math.cos(radians),
  }
}

export const vectorToWindDirection = (u: number, v: number): { direction: number; speed: number } => {
  const speed = Math.sqrt(u * u + v * v)
  if (speed === 0) {
    return { direction: 0, speed: 0 }
  }
  
  let direction = radiansToDegrees(Math.atan2(u, -v))
  if (direction < 0) direction += 360
  
  return { direction, speed }
}

export const getWindDirectionName = (direction: number): string => {
  const directions: { angle: number; name: string }[] = [
    { angle: 0, name: '北风' },
    { angle: 45, name: '东北风' },
    { angle: 90, name: '东风' },
    { angle: 135, name: '东南风' },
    { angle: 180, name: '南风' },
    { angle: 225, name: '西南风' },
    { angle: 270, name: '西风' },
    { angle: 315, name: '西北风' },
  ]
  
  let minDiff = Infinity
  let closestName = '无风'
  
  for (const d of directions) {
    let diff = Math.abs(direction - d.angle)
    if (diff > 180) diff = 360 - diff
    if (diff < minDiff) {
      minDiff = diff
      closestName = d.name
    }
  }
  
  return closestName
}

export const getWindSpeedDescription = (speed: number): string => {
  if (speed < 0.5) return '无风'
  if (speed < 3) return '微风'
  if (speed < 8) return '中风'
  if (speed < 15) return '强风'
  return '暴风'
}

export const calculateSoundWaveOffset = (
  windField: WindField,
  time: number,
  baseIntensity: number
): { x: number; y: number; scaleX: number; scaleY: number } => {
  const { direction, speed, turbulence } = windField
  
  if (speed === 0) {
    return { x: 0, y: 0, scaleX: 1, scaleY: 1 }
  }
  
  const vector = windDirectionToVector(direction, speed)
  
  const noise = turbulence > 0 
    ? Math.sin(time * 0.01 + baseIntensity) * turbulence 
    : 0
  
  const offsetX = vector.u * time * 0.5 + noise * 10
  const offsetY = vector.v * time * 0.5 + noise * 10
  
  const baseScaleX = 1 + (Math.abs(vector.u) / 20)
  const baseScaleY = 1 + (Math.abs(vector.v) / 20)
  
  return {
    x: offsetX,
    y: offsetY,
    scaleX: baseScaleX,
    scaleY: baseScaleY,
  }
}

export const calculateWarningZoneOffset = (
  windField: WindField,
  _time: number
): { x: number; y: number; scaleX: number; scaleY: number } => {
  const { direction, speed } = windField
  
  if (speed === 0) {
    return { x: 0, y: 0, scaleX: 1, scaleY: 1 }
  }
  
  const vector = windDirectionToVector(direction, speed)
  const offsetMagnitude = speed * 0.3
  
  const radians = degreesToRadians(direction)
  const stretchDirection = Math.sin(radians)
  const stretchPerp = Math.cos(radians)
  
  const stretchFactor = 1 + speed / 8
  
  return {
    x: vector.u * offsetMagnitude,
    y: vector.v * offsetMagnitude,
    scaleX: 1 + Math.abs(stretchDirection) * (stretchFactor - 1),
    scaleY: 1 + Math.abs(stretchPerp) * (stretchFactor - 1),
  }
}

export const generateWindParticles = (
  width: number,
  height: number,
  windField: WindField,
  count: number = 50
): WindParticle[] => {
  const particles: WindParticle[] = []
  
  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 0.5 + Math.random() * windField.speed,
      angle: degreesToRadians(windField.direction),
      size: 1 + Math.random() * 3,
      opacity: 0.2 + Math.random() * 0.4,
    })
  }
  
  return particles
}

export const updateWindParticles = (
  particles: WindParticle[],
  windField: WindField,
  width: number,
  height: number,
  deltaTime: number
): WindParticle[] => {
  const { direction, speed, turbulence } = windField
  const baseVector = windDirectionToVector(direction, speed)
  
  return particles.map(particle => {
    const time = performance.now() * 0.001
    const turbulenceX = turbulence > 0 
      ? Math.sin(time * 2 + particle.x * 0.01) * turbulence 
      : 0
    const turbulenceY = turbulence > 0 
      ? Math.cos(time * 2 + particle.y * 0.01) * turbulence 
      : 0
    
    const moveX = (baseVector.u * particle.speed + turbulenceX) * deltaTime * 0.05
    const moveY = (baseVector.v * particle.speed + turbulenceY) * deltaTime * 0.05
    
    let newX = particle.x + moveX
    let newY = particle.y + moveY
    
    if (newX < -20) newX = width + 20
    if (newX > width + 20) newX = -20
    if (newY < -20) newY = height + 20
    if (newY > height + 20) newY = -20
    
    return {
      ...particle,
      x: newX,
      y: newY,
      angle: degreesToRadians(direction),
    }
  })
}

export const calculateSoundDecayFactor = (
  windField: WindField,
  directionToListener: number
): number => {
  const { direction, speed } = windField
  
  if (speed === 0) return 1
  
  const angleDiff = Math.abs(directionToListener - direction)
  const normalizedDiff = Math.min(angleDiff, 360 - angleDiff) / 180
  
  const windFactor = 1 + (speed / 20) * (1 - normalizedDiff * 2)
  
  return Math.max(0.5, Math.min(2, windFactor))
}

export const createDefaultWindField = (): WindField => ({
  direction: 90,
  speed: 3,
  gustFactor: 1,
  turbulence: 0.2,
})

export const createWindFieldFromDirection = (
  direction: WindDirection,
  speedLevel: WindSpeedLevel
): WindField => {
  const directionAngles: Record<string, number> = {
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
  
  const speedValues: Record<string, number> = {
    'Calm': 0,
    'Light': 2,
    'Moderate': 5,
    'Strong': 10,
    'Storm': 20,
  }
  
  return {
    direction: directionAngles[direction] || 0,
    speed: speedValues[speedLevel] || 0,
    gustFactor: 1,
    turbulence: 0.2,
  }
}
