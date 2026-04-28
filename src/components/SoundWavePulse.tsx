import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useState, useRef, useCallback } from 'react'
import type { SoundWaveEvent, WarningZone, WindField, WindParticle } from '@/types'
import { 
  calculateSoundWaveOffset, 
  calculateWarningZoneOffset,
  generateWindParticles,
  updateWindParticles,
  degreesToRadians
} from '@/utils/windField'

interface SoundWavePulseProps {
  events: SoundWaveEvent[]
  warningZones: WarningZone[]
  canvasWidth: number
  canvasHeight: number
  windField: WindField
  showWindParticles?: boolean
}

const getDecibelColor = (value: number): string => {
  if (value >= 85) return '#ff0000'
  if (value >= 75) return '#ff4444'
  if (value >= 65) return '#ff8800'
  if (value >= 55) return '#ffcc00'
  if (value >= 45) return '#88cc00'
  return '#00cc00'
}

interface PulseRingProps {
  event: SoundWaveEvent
  onComplete: (id: string) => void
  windField: WindField
}

const PulseRing = ({ 
  event, 
  onComplete,
  windField 
}: PulseRingProps) => {
  const [animationTime, setAnimationTime] = useState(0)
  const animationRef = useRef<number | null>(null)
  const startTimeRef = useRef<number>(performance.now())

  useEffect(() => {
    const animate = () => {
      const elapsed = (performance.now() - startTimeRef.current) / 1000
      setAnimationTime(elapsed)
      
      if (elapsed < 4) {
        animationRef.current = requestAnimationFrame(animate)
      } else {
        onComplete(event.id)
      }
    }
    
    animationRef.current = requestAnimationFrame(animate)
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [event.id, onComplete])

  const color = event.type === 'warning' 
    ? '#ff4444' 
    : getDecibelColor(event.intensity)
  
  const baseRadius = Math.min(200, event.intensity * 2)
  
  const windOffset = calculateSoundWaveOffset(windField, animationTime, event.intensity)
  
  const getRingAnimation = (index: number) => {
    const progress = Math.min(animationTime / (2 + index * 0.5), 1)
    const delayedProgress = Math.max(0, progress - index * 0.15)
    
    const windX = windOffset.x * delayedProgress
    const windY = windOffset.y * delayedProgress
    const scaleX = 1 + (windOffset.scaleX - 1) * delayedProgress
    const scaleY = 1 + (windOffset.scaleY - 1) * delayedProgress
    
    const baseScale = baseRadius * (1 + index * 0.3) * delayedProgress / 5
    
    return {
      x: windX,
      y: windY,
      scaleX: scaleX,
      scaleY: scaleY,
      baseScale,
      opacity: Math.max(0, 0.8 * (1 - delayedProgress)),
    }
  }

  return (
    <motion.div
      style={{
        position: 'absolute',
        left: event.x,
        top: event.y,
        pointerEvents: 'none',
        transform: 'translate(-50%, -50%)',
      }}
    >
      {[0, 1, 2].map((index) => {
        const anim = getRingAnimation(index)
        const delay = index * 0.3
        
        return (
          <motion.div
            key={index}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              border: `2px solid ${color}`,
              borderRadius: '50%',
              transformOrigin: 'center center',
            }}
            initial={{
              width: 10,
              height: 10,
              opacity: 0.8,
              x: 0,
              y: 0,
              scaleX: 1,
              scaleY: 1,
            }}
            animate={{
              width: baseRadius * (1 + index * 0.3) * anim.scaleX,
              height: baseRadius * (1 + index * 0.3) * anim.scaleY,
              x: anim.x,
              y: anim.y,
              opacity: Math.max(0, 0.8 - (animationTime - delay) / (2 + index * 0.3) * 0.8),
            }}
            transition={{
              duration: 2 + index * 0.5,
              delay: delay,
              ease: 'easeOut',
            }}
          />
        )
      })}
      
      <motion.div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: event.type === 'warning' ? 16 : 12,
          height: event.type === 'warning' ? 16 : 12,
          backgroundColor: color,
          borderRadius: '50%',
          transform: 'translate(-50%, -50%)',
          boxShadow: event.type === 'warning' 
            ? `0 0 20px ${color}, 0 0 40px ${color}` 
            : `0 0 10px ${color}`,
        }}
        animate={{
          scale: event.type === 'warning' ? [1, 1.3, 1] : [1, 1.2, 1],
          opacity: event.type === 'warning' ? [1, 0.7, 1] : [1, 0.8, 1],
        }}
        transition={{
          duration: event.type === 'warning' ? 0.5 : 1,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
      
      <motion.div
        style={{
          position: 'absolute',
          left: '50%',
          top: -30,
          transform: 'translateX(-50%)',
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          color: '#fff',
          padding: '4px 8px',
          borderRadius: 4,
          fontSize: 12,
          whiteSpace: 'nowrap',
        }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
      >
        {event.intensity.toFixed(1)} dB
      </motion.div>
    </motion.div>
  )
}

interface WarningZoneVisualProps {
  zone: WarningZone
  windField: WindField
}

const WarningZoneVisual = ({ zone, windField }: WarningZoneVisualProps) => {
  const [animationTime, setAnimationTime] = useState(0)
  
  useEffect(() => {
    const interval = setInterval(() => {
      setAnimationTime(t => t + 0.05)
    }, 50)
    return () => clearInterval(interval)
  }, [])

  const getZoneColor = (status: WarningZone['status']) => {
    switch (status) {
      case 'danger': return { fill: 'rgba(255, 0, 0, 0.2)', stroke: '#ff0000' }
      case 'warning': return { fill: 'rgba(255, 136, 0, 0.2)', stroke: '#ff8800' }
      default: return { fill: 'rgba(0, 204, 0, 0.1)', stroke: '#00cc00' }
    }
  }

  const colors = getZoneColor(zone.status)
  const windOffset = calculateWarningZoneOffset(windField, animationTime)

  const baseWidth = zone.radius * 2
  const baseHeight = zone.radius * 2
  
  const stretchX = windOffset.scaleX
  const stretchY = windOffset.scaleY

  return (
    <motion.div
      style={{
        position: 'absolute',
        left: zone.center.x,
        top: zone.center.y,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
      }}
    >
      <motion.div
        style={{
          position: 'absolute',
          width: baseWidth * stretchX,
          height: baseHeight * stretchY,
          borderRadius: '50%',
          backgroundColor: colors.fill,
          border: `3px solid ${colors.stroke}`,
          transformOrigin: 'center center',
          left: windOffset.x / 2,
          top: windOffset.y / 2,
        }}
        animate={{
          scale: zone.status === 'danger' ? [1, 1.05, 1] : [1, 1.02, 1],
          opacity: zone.status === 'danger' ? [0.8, 0.5, 0.8] : [0.6, 0.4, 0.6],
        }}
        transition={{
          duration: zone.status === 'danger' ? 1 : 2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
      
      {windField.speed > 0 && (
        <motion.div
          style={{
            position: 'absolute',
            width: baseWidth * stretchX * 1.3,
            height: baseHeight * stretchY * 0.6,
            borderRadius: '50%',
            background: `linear-gradient(${windField.direction - 90}deg, ${colors.stroke}22, transparent)`,
            left: windOffset.x,
            top: windOffset.y,
            transformOrigin: 'center center',
            transform: `rotate(${windField.direction}deg)`,
          }}
          animate={{
            opacity: [0.3, 0.6, 0.3],
            scaleX: [1, 1.1, 1],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      )}
      
      {zone.status !== 'normal' && (
        <motion.div
          style={{
            position: 'absolute',
            width: baseWidth * stretchX,
            height: baseHeight * stretchY,
            borderRadius: '50%',
            border: `2px dashed ${colors.stroke}`,
            transformOrigin: 'center center',
            left: windOffset.x / 2,
            top: windOffset.y / 2,
          }}
          animate={{
            rotate: 360,
          }}
          transition={{
            duration: 20,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      )}
      
      <motion.div
        style={{
          position: 'absolute',
          top: -zone.radius * stretchY - 50,
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: 'rgba(0, 0, 0, 0.9)',
          color: zone.status === 'danger' ? '#ff4444' : zone.status === 'warning' ? '#ff8800' : '#00cc00',
          padding: '8px 12px',
          borderRadius: 8,
          fontSize: 13,
          fontWeight: 'bold',
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
          marginLeft: windOffset.x,
        }}
      >
        <div>{zone.name}</div>
        <div style={{ fontSize: 11, marginTop: 2, fontWeight: 'normal' }}>
          平均声压级: {zone.avgDecibel.toFixed(1)} dB
        </div>
        {windField.speed > 0 && (
          <div style={{ fontSize: 10, marginTop: 2, color: '#88cc00' }}>
            风向偏移: {Math.round(windOffset.x)}, {Math.round(windOffset.y)}
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}

interface WindParticlesProps {
  width: number
  height: number
  windField: WindField
}

const WindParticles = ({ width, height, windField }: WindParticlesProps) => {
  const [particles, setParticles] = useState<WindParticle[]>([])
  const lastTimeRef = useRef<number>(performance.now())

  useEffect(() => {
    const initialParticles = generateWindParticles(width, height, windField, 40)
    setParticles(initialParticles)
  }, [width, height])

  useEffect(() => {
    if (windField.speed === 0) return

    const animate = () => {
      const now = performance.now()
      const deltaTime = now - lastTimeRef.current
      lastTimeRef.current = now

      setParticles(prev => {
        let updated = updateWindParticles(prev, windField, width, height, deltaTime)
        
        if (Math.random() < 0.05) {
          const angle = degreesToRadians(windField.direction)
          const startEdge = Math.floor(Math.random() * 4)
          let startX = 0, startY = 0
          
          switch (startEdge) {
            case 0:
              startX = Math.random() * width
              startY = -10
              break
            case 1:
              startX = width + 10
              startY = Math.random() * height
              break
            case 2:
              startX = Math.random() * width
              startY = height + 10
              break
            case 3:
              startX = -10
              startY = Math.random() * height
              break
          }
          
          updated = [...updated, {
            x: startX,
            y: startY,
            speed: 0.5 + Math.random() * windField.speed,
            angle: angle,
            size: 1 + Math.random() * 2,
            opacity: 0.2 + Math.random() * 0.3,
          }]
        }
        
        return updated.slice(-80)
      })
    }

    const interval = setInterval(animate, 30)
    return () => clearInterval(interval)
  }, [windField, width, height])

  if (windField.speed === 0) return null

  return (
    <div style={{
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      overflow: 'hidden',
    }}>
      {particles.map((particle, index) => (
        <motion.div
          key={index}
          style={{
            position: 'absolute',
            width: particle.size,
            height: particle.size,
            backgroundColor: 'rgba(100, 200, 255, 0.6)',
            borderRadius: '50%',
            left: particle.x,
            top: particle.y,
            opacity: particle.opacity,
            boxShadow: '0 0 4px rgba(100, 200, 255, 0.8)',
          }}
        />
      ))}
    </div>
  )
}

export const SoundWavePulse = ({ 
  events, 
  warningZones, 
  canvasWidth, 
  canvasHeight,
  windField,
  showWindParticles = true
}: SoundWavePulseProps) => {
  const [activeEvents, setActiveEvents] = useState<SoundWaveEvent[]>([])

  useEffect(() => {
    setActiveEvents(prev => {
      const existingIds = new Set(prev.map(e => e.id))
      const newEvents = events.filter(e => !existingIds.has(e.id))
      return [...prev, ...newEvents]
    })
  }, [events])

  const handleEventComplete = useCallback((id: string) => {
    setActiveEvents(prev => prev.filter(e => e.id !== id))
  }, [])

  return (
    <div 
      style={{ 
        position: 'relative', 
        width: canvasWidth, 
        height: canvasHeight,
        overflow: 'hidden',
      }}
    >
      {showWindParticles && (
        <WindParticles 
          width={canvasWidth} 
          height={canvasHeight} 
          windField={windField} 
        />
      )}
      
      <AnimatePresence>
        {warningZones.map(zone => (
          <WarningZoneVisual 
            key={zone.id} 
            zone={zone} 
            windField={windField}
          />
        ))}
      </AnimatePresence>
      
      <AnimatePresence>
        {activeEvents.map(event => (
          <PulseRing 
            key={event.id} 
            event={event} 
            onComplete={handleEventComplete}
            windField={windField}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}
