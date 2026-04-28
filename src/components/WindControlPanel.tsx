import { motion } from 'framer-motion'
import type { WindField, WindDirection, WindSpeedLevel } from '@/types'
import { getWindDirectionName } from '@/utils/windField'

interface WindControlPanelProps {
  windField: WindField
  onWindFieldChange: (windField: WindField) => void
}

const WIND_DIRECTIONS: { value: WindDirection; label: string; angle: number }[] = [
  { value: 'N', label: '北', angle: 0 },
  { value: 'NE', label: '东北', angle: 45 },
  { value: 'E', label: '东', angle: 90 },
  { value: 'SE', label: '东南', angle: 135 },
  { value: 'S', label: '南', angle: 180 },
  { value: 'SW', label: '西南', angle: 225 },
  { value: 'W', label: '西', angle: 270 },
  { value: 'NW', label: '西北', angle: 315 },
]

const WIND_SPEEDS: { value: WindSpeedLevel; label: string; speed: number }[] = [
  { value: 'Calm', label: '无风', speed: 0 },
  { value: 'Light', label: '微风', speed: 3 },
  { value: 'Moderate', label: '中风', speed: 6 },
  { value: 'Strong', label: '强风', speed: 12 },
  { value: 'Storm', label: '暴风', speed: 20 },
]

const WindDirectionArrow = ({ angle, size = 40 }: { angle: number; size?: number }) => {
  return (
    <motion.div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      animate={{ rotate: angle }}
      transition={{ duration: 0.5, ease: 'easeInOut' }}
    >
      <svg
        width={size - 8}
        height={size - 8}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 2L12 22M12 2L8 6M12 2L16 6"
          stroke="#4dabf7"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6 18L18 18M6 18L8 16M6 18L8 20"
          stroke="#888"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  )
}

const WindCompass = ({ 
  currentAngle
}: { 
  currentAngle: number
}) => {
  return (
    <div style={{
      position: 'relative',
      width: 120,
      height: 120,
      margin: '0 auto 16px',
    }}>
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        border: '2px solid rgba(255, 255, 255, 0.1)',
        background: 'rgba(255, 255, 255, 0.02)',
      }}>
        <div style={{
          position: 'absolute',
          top: 2,
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: 10,
          color: '#ff4444',
          fontWeight: 'bold',
        }}>N</div>
        <div style={{
          position: 'absolute',
          bottom: 2,
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: 10,
          color: '#888',
        }}>S</div>
        <div style={{
          position: 'absolute',
          top: '50%',
          right: 4,
          transform: 'translateY(-50%)',
          fontSize: 10,
          color: '#888',
        }}>E</div>
        <div style={{
          position: 'absolute',
          top: '50%',
          left: 4,
          transform: 'translateY(-50%)',
          fontSize: 10,
          color: '#888',
        }}>W</div>
      </div>
      
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      }}>
        <WindDirectionArrow angle={currentAngle} size={80} />
      </div>
      
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 8,
        height: 8,
        borderRadius: '50%',
        backgroundColor: '#4dabf7',
        boxShadow: '0 0 10px rgba(77, 171, 247, 0.5)',
      }} />
    </div>
  )
}

export const WindControlPanel = ({ 
  windField, 
  onWindFieldChange 
}: WindControlPanelProps) => {
  const handleDirectionClick = (angle: number) => {
    onWindFieldChange({
      ...windField,
      direction: angle,
    })
  }

  const handleSpeedClick = (speed: number) => {
    onWindFieldChange({
      ...windField,
      speed,
    })
  }

  const handleTurbulenceChange = (turbulence: number) => {
    onWindFieldChange({
      ...windField,
      turbulence,
    })
  }

  const getCurrentSpeedLevel = () => {
    if (windField.speed === 0) return 'Calm'
    if (windField.speed < 4) return 'Light'
    if (windField.speed < 8) return 'Moderate'
    if (windField.speed < 15) return 'Strong'
    return 'Storm'
  }

  const currentSpeedLevel = getCurrentSpeedLevel()

  return (
    <div style={{
      backgroundColor: 'rgba(255, 255, 255, 0.03)',
      borderRadius: 12,
      padding: 16,
      border: '1px solid rgba(255, 255, 255, 0.08)',
    }}>
      <h3 style={{
        fontSize: 14,
        fontWeight: 600,
        color: '#aaa',
        marginBottom: 12,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        <span style={{ fontSize: 16 }}>🌬️</span>
        风场控制
      </h3>
      
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        padding: '8px 12px',
        backgroundColor: 'rgba(77, 171, 247, 0.1)',
        borderRadius: 8,
        border: '1px solid rgba(77, 171, 247, 0.2)',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 11, color: '#888' }}>风向</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#4dabf7' }}>
            {getWindDirectionName(windField.direction)}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-end' }}>
          <span style={{ fontSize: 11, color: '#888' }}>风速</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#4dabf7' }}>
            {windField.speed.toFixed(1)} m/s
          </span>
        </div>
      </div>
      
      <WindCompass 
        currentAngle={windField.direction} 
      />
      
      <div style={{ marginBottom: 16 }}>
        <div style={{ 
          fontSize: 12, 
          color: '#888', 
          marginBottom: 8 
        }}>
          风向选择
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 6,
        }}>
          {WIND_DIRECTIONS.map((dir) => (
            <motion.button
              key={dir.value}
              onClick={() => handleDirectionClick(dir.angle)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              style={{
                padding: '8px 6px',
                border: `1px solid ${windField.direction === dir.angle ? 'rgba(77, 171, 247, 0.5)' : 'rgba(255, 255, 255, 0.1)'}`,
                backgroundColor: windField.direction === dir.angle 
                  ? 'rgba(77, 171, 247, 0.2)' 
                  : 'rgba(255, 255, 255, 0.03)',
                borderRadius: 6,
                color: windField.direction === dir.angle ? '#4dabf7' : '#ccc',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              {dir.label}
            </motion.button>
          ))}
        </div>
      </div>
      
      <div style={{ marginBottom: 16 }}>
        <div style={{ 
          fontSize: 12, 
          color: '#888', 
          marginBottom: 8 
        }}>
          风速等级
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 4,
        }}>
          {WIND_SPEEDS.map((speed) => (
            <motion.button
              key={speed.value}
              onClick={() => handleSpeedClick(speed.speed)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              style={{
                padding: '8px 4px',
                border: `1px solid ${currentSpeedLevel === speed.value ? 'rgba(77, 171, 247, 0.5)' : 'rgba(255, 255, 255, 0.1)'}`,
                backgroundColor: currentSpeedLevel === speed.value 
                  ? 'rgba(77, 171, 247, 0.2)' 
                  : 'rgba(255, 255, 255, 0.03)',
                borderRadius: 6,
                color: currentSpeedLevel === speed.value ? '#4dabf7' : '#ccc',
                fontSize: 10,
                cursor: 'pointer',
              }}
            >
              {speed.label}
            </motion.button>
          ))}
        </div>
      </div>
      
      <div style={{ marginBottom: 8 }}>
        <div style={{ 
          fontSize: 12, 
          color: '#888', 
          marginBottom: 8 
        }}>
          精确风速: {windField.speed.toFixed(1)} m/s
        </div>
        <input
          type="range"
          min={0}
          max={25}
          step={0.5}
          value={windField.speed}
          onChange={(e) => handleSpeedClick(parseFloat(e.target.value))}
          style={{
            width: '100%',
            height: 6,
            borderRadius: 3,
            background: 'rgba(255, 255, 255, 0.1)',
            outline: 'none',
            cursor: 'pointer',
            accentColor: '#4dabf7',
          }}
        />
      </div>
      
      <div>
        <div style={{ 
          fontSize: 12, 
          color: '#888', 
          marginBottom: 8 
        }}>
          湍流强度: {windField.turbulence.toFixed(1)}
        </div>
        <input
          type="range"
          min={0}
          max={2}
          step={0.1}
          value={windField.turbulence}
          onChange={(e) => handleTurbulenceChange(parseFloat(e.target.value))}
          style={{
            width: '100%',
            height: 6,
            borderRadius: 3,
            background: 'rgba(255, 255, 255, 0.1)',
            outline: 'none',
            cursor: 'pointer',
            accentColor: '#4dabf7',
          }}
        />
      </div>
    </div>
  )
}
