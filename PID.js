import React, { useState, useEffect, useRef } from 'react';
import { useSpring, animated } from 'react-spring';

const ROBOT_SIZE = 28;
const SENSOR_RADIUS = 4;
const WHEEL_BASE = 60;
const SENSOR_COUNT = 8;
const SENSOR_WEIGHTS = [-4, -3, -2, -1, 1, 2, 3, 4];

const App = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [robot, setRobot] = useState({ x: 0, y: 0, angle: 0 });
  const [lapTime, setLapTime] = useState(0);
  const [lapCount, setLapCount] = useState(0);
  const [lapTimes, setLapTimes] = useState([]);
  const [checkpointProgress, setCheckpointProgress] = useState(0);
  const [status, setStatus] = useState('พร้อม');

  // PID and other settings
  const [baseSpeed, setBaseSpeed] = useState(100);
  const [kp, setKp] = useState(0.3);
  const [kd, setKd] = useState(0.02);
  const [sensorSpacing, setSensorSpacing] = useState(5);
  const [trackScale, setTrackScale] = useState(100);

  const canvasRef = useRef(null);
  const trackImageRef = useRef(null);
  const animationRef = useRef();
  const lastTimeRef = useRef(null);
  const integralRef = useRef(0);
  const lastErrorRef = useRef(0);

  // Constants for colors
  const trackColors = {
    black: [0, 0, 0],
    pink: [255, 0, 255],
    orange: [255, 128, 0],
    blue: [0, 0, 255],
  };

  const trackCheckpoints = [
    { color: trackColors.pink, reached: false },
    { color: trackColors.orange, reached: false },
  ];

  const sidebarAnimation = useSpring({
    transform: isSidebarOpen ? 'translateX(0%)' : 'translateX(-100%)',
    config: { tension: 200, friction: 20 },
  });

  // Load default track
  useEffect(() => {
    const defaultCanvas = document.createElement('canvas');
    const defaultCtx = defaultCanvas.getContext('2d');
    defaultCanvas.width = 800;
    defaultCanvas.height = 800;
    defaultCtx.fillStyle = 'white';
    defaultCtx.fillRect(0, 0, 800, 800);
    defaultCtx.strokeStyle = 'black';
    defaultCtx.lineWidth = 40;
    defaultCtx.lineCap = 'round';

    defaultCtx.beginPath();
    defaultCtx.moveTo(200, 200);
    defaultCtx.lineTo(200, 600);
    defaultCtx.arc(400, 600, 200, Math.PI, 0, true);
    defaultCtx.lineTo(600, 200);
    defaultCtx.arc(400, 200, 200, 0, Math.PI, true);
    defaultCtx.closePath();
    defaultCtx.stroke();

    // Checkpoints and finish line
    defaultCtx.strokeStyle = `rgb(${trackColors.pink[0]}, ${trackColors.pink[1]}, ${trackColors.pink[2]})`;
    defaultCtx.lineWidth = 10;
    defaultCtx.beginPath();
    defaultCtx.moveTo(200, 400);
    defaultCtx.lineTo(250, 400);
    defaultCtx.stroke();

    defaultCtx.strokeStyle = `rgb(${trackColors.orange[0]}, ${trackColors.orange[1]}, ${trackColors.orange[2]})`;
    defaultCtx.lineWidth = 10;
    defaultCtx.beginPath();
    defaultCtx.moveTo(400, 200);
    defaultCtx.lineTo(400, 250);
    defaultCtx.stroke();
    
    defaultCtx.strokeStyle = `rgb(${trackColors.blue[0]}, ${trackColors.blue[1]}, ${trackColors.blue[2]})`;
    defaultCtx.lineWidth = 10;
    defaultCtx.beginPath();
    defaultCtx.moveTo(150, 600);
    defaultCtx.lineTo(250, 600);
    defaultCtx.stroke();

    trackImageRef.current = new Image();
    trackImageRef.current.src = defaultCanvas.toDataURL();
    trackImageRef.current.onload = () => {
      resetGame();
    };
  }, []);

  // Main game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const gameLoop = (timestamp) => {
      if (!isRunning) {
        lastTimeRef.current = null;
        return;
      }
      
      if (!lastTimeRef.current) {
        lastTimeRef.current = timestamp;
      }
      const deltaTime = (timestamp - lastTimeRef.current) / 1000;
      lastTimeRef.current = timestamp;

      // Update lap time
      setLapTime(prevTime => prevTime + deltaTime);

      const robotX = robot.x + (ROBOT_SIZE / 2);
      const robotY = robot.y + (ROBOT_SIZE / 2);

      // Get sensor values
      const sensorValues = [];
      let onLineCount = 0;
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const getPixelColor = (x, y) => {
        const data = imageData.data;
        const index = (Math.floor(y) * canvas.width + Math.floor(x)) * 4;
        return [data[index], data[index + 1], data[index + 2]];
      };

      for (let i = 0; i < SENSOR_COUNT; i++) {
        const offset = (i - (SENSOR_COUNT - 1) / 2) * sensorSpacing;
        const sensorX = robotX + Math.cos(robot.angle) * offset - Math.sin(robot.angle) * (ROBOT_SIZE / 2);
        const sensorY = robotY + Math.sin(robot.angle) * offset + Math.cos(robot.angle) * (ROBOT_SIZE / 2);
        const [r, g, b] = getPixelColor(sensorX, sensorY);
        const isBlack = r < 50 && g < 50 && b < 50;

        if (isBlack) {
          sensorValues.push(SENSOR_WEIGHTS[i]);
          onLineCount++;
        }
      }

      // Check for line out
      if (onLineCount === 0) {
        setIsRunning(false);
        setStatus('หลุดเส้น! ต้องรีเซ็ต');
      }

      // PID calculation
      const error = sensorValues.reduce((sum, val) => sum + val, 0);
      integralRef.current += error * deltaTime;
      const derivative = (error - lastErrorRef.current) / deltaTime;
      const turn = (kp * error) + (kd * derivative);
      lastErrorRef.current = error;

      // Update robot position
      const newAngle = robot.angle + turn * 0.005;
      const newX = robot.x + (baseSpeed * deltaTime * Math.sin(newAngle));
      const newY = robot.y + (baseSpeed * deltaTime * Math.cos(newAngle));

      // Check for checkpoints and finish line
      const robotPixel = getPixelColor(robotX, robotY);
      const isFinishLine = robotPixel[0] === trackColors.blue[0] && robotPixel[1] === trackColors.blue[1] && robotPixel[2] === trackColors.blue[2];
      const isCheckpoint1 = robotPixel[0] === trackColors.pink[0] && robotPixel[1] === trackColors.pink[1] && robotPixel[2] === trackColors.pink[2];
      const isCheckpoint2 = robotPixel[0] === trackColors.orange[0] && robotPixel[1] === trackColors.orange[1] && robotPixel[2] === trackColors.orange[2];

      if (isCheckpoint1) {
        trackCheckpoints[0].reached = true;
      }
      if (isCheckpoint2) {
        trackCheckpoints[1].reached = true;
      }
      setCheckpointProgress((trackCheckpoints[0].reached + trackCheckpoints[1].reached) / trackCheckpoints.length);

      if (isFinishLine && trackCheckpoints.every(cp => cp.reached)) {
        setIsRunning(false);
        setLapCount(prevCount => prevCount + 1);
        setLapTimes(prevTimes => [...prevTimes, lapTime.toFixed(2)]);
        setStatus(`เข้าเส้นชัย! เวลา ${lapTime.toFixed(2)} วินาที`);
      }

      setRobot({ x: newX, y: newY, angle: newAngle });

      drawRobot(ctx);
      animationRef.current = requestAnimationFrame(gameLoop);
    };

    const drawRobot = (ctx) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(trackImageRef.current, 0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(robot.x + ROBOT_SIZE / 2, robot.y + ROBOT_SIZE / 2);
      ctx.rotate(robot.angle);

      // Draw robot body
      ctx.fillStyle = '#1e90ff';
      ctx.fillRect(-ROBOT_SIZE / 2, -ROBOT_SIZE / 2, ROBOT_SIZE, ROBOT_SIZE);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-ROBOT_SIZE / 2, -ROBOT_SIZE / 2, ROBOT_SIZE, ROBOT_SIZE);

      // Draw sensors
      for (let i = 0; i < SENSOR_COUNT; i++) {
        const offset = (i - (SENSOR_COUNT - 1) / 2) * sensorSpacing;
        ctx.beginPath();
        ctx.arc(offset, ROBOT_SIZE / 2, SENSOR_RADIUS, 0, 2 * Math.PI);
        ctx.fillStyle = '#00ff7f';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }

      ctx.restore();
    };

    if (isRunning) {
      animationRef.current = requestAnimationFrame(gameLoop);
    } else {
      drawRobot(ctx);
    }

    return () => cancelAnimationFrame(animationRef.current);
  }, [isRunning, robot, baseSpeed, kp, kd, sensorSpacing, trackScale]);

  const resetGame = () => {
    setIsRunning(false);
    setRobot({ x: (canvasRef.current.width / 2) - (ROBOT_SIZE / 2), y: canvasRef.current.height - 100, angle: Math.PI });
    setLapTime(0);
    setLapCount(0);
    integralRef.current = 0;
    lastErrorRef.current = 0;
    setStatus('พร้อม');
    trackCheckpoints.forEach(cp => cp.reached = false);
    setCheckpointProgress(0);
  };

  const startPauseGame = () => {
    setIsRunning(!isRunning);
    if (!isRunning) {
      setStatus('กำลังวิ่ง...');
    } else {
      setStatus('หยุดชั่วคราว');
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen bg-gray-800 text-white font-inter">
      {/* Sidebar */}
      <animated.div style={sidebarAnimation} className={`fixed top-0 left-0 h-full w-64 bg-gray-900 shadow-lg p-6 transform ${isSidebarOpen ? '' : '-translate-x-full'}`}>
        <button className="text-white text-2xl absolute top-4 right-4" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>×</button>
        <div className="flex flex-col gap-6">
          <h2 className="text-xl font-bold">PDSIMBOT</h2>
          
          <label className="block">
            <span className="text-gray-400">เลือกสนาม</span>
            <select className="mt-1 block w-full rounded-md bg-gray-700 border-transparent focus:border-gray-500 focus:bg-gray-600 focus:ring-0">
              <option>NPS Track1</option>
            </select>
          </label>
          
          <label className="block">
            <span className="text-gray-400">หรืออัปโหลดไฟล์ PNG</span>
            <input type="file" className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100" />
          </label>

          <label className="block">
            <span className="text-gray-400">Display scale (%)</span>
            <input type="range" min="40" max="200" value={trackScale} onChange={(e) => setTrackScale(e.target.value)} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer" />
            <span className="text-sm text-gray-400">{trackScale}</span>
          </label>

          <label className="block">
            <span className="text-gray-400">Sensor spacing (px)</span>
            <input type="range" min="0" max="30" value={sensorSpacing} onChange={(e) => setSensorSpacing(e.target.value)} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer" />
            <span className="text-sm text-gray-400">{sensorSpacing}</span>
          </label>

          <label className="block">
            <span className="text-gray-400">Kp - Proportional</span>
            <input type="range" min="0" max="1" step="0.001" value={kp} onChange={(e) => setKp(e.target.value)} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer" />
            <span className="text-sm text-gray-400">{kp.toFixed(3)}</span>
          </label>

          <label className="block">
            <span className="text-gray-400">Kd - Derivative</span>
            <input type="range" min="0" max="0.2" step="0.001" value={kd} onChange={(e) => setKd(e.target.value)} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer" />
            <span className="text-sm text-gray-400">{kd.toFixed(3)}</span>
          </label>

          <label className="block">
            <span className="text-gray-400">Base speed (px/s)</span>
            <input type="range" min="20" max="255" value={baseSpeed} onChange={(e) => setBaseSpeed(e.target.value)} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer" />
            <span className="text-sm text-gray-400">{baseSpeed}</span>
          </label>

          <div className="mt-4">
            <h3 className="font-bold">Lap Times</h3>
            <ul className="list-disc list-inside">
              {lapTimes.map((time, index) => (
                <li key={index}>{`Lap ${index + 1}: ${time} s`}</li>
              ))}
            </ul>
          </div>
        </div>
      </animated.div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 space-y-8">
        <div className="absolute top-4 left-4 md:hidden">
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="text-white text-3xl">☰</button>
        </div>

        <h1 className="text-3xl font-bold">NPS ROBOTICS PD Line-Follower</h1>
        
        <div className="relative">
          <canvas ref={canvasRef} width={800 * (trackScale / 100)} height={800 * (trackScale / 100)} className="rounded-lg shadow-lg" />
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {/* You can add text overlays here if needed */}
          </div>
        </div>
        
        <div className="flex space-x-4">
          <button onClick={startPauseGame} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-full shadow-lg transition-colors">
            {isRunning ? '⏸ Pause' : '▶️ Start'}
          </button>
          <button onClick={resetGame} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-6 rounded-full shadow-lg transition-colors">
            🔄 Reset
          </button>
        </div>
        
        <div className="w-full max-w-lg">
          <h3 className="font-bold">สถานะ</h3>
          <p>{status}</p>
          <div className="w-full bg-gray-700 rounded-full h-2.5 mt-2">
            <div className="bg-blue-600 h-2.5 rounded-full" style={{ width: `${checkpointProgress * 100}%` }}></div>
          </div>
          <p className="text-sm text-right mt-1">Checkpoint: {`${Math.round(checkpointProgress * 2)}/2`}</p>
        </div>
        
        <div className="w-full max-w-lg text-lg">
          <p>เวลา: {lapTime.toFixed(2)} วินาที</p>
          <p>จำนวนรอบ: {lapCount}</p>
        </div>
      </div>
    </div>
  );
};

export default App;
