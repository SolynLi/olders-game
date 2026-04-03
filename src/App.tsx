import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Activity, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCcw, 
  Info,
  ChevronRight,
  Brain,
  Hand
} from 'lucide-react';

// --- Types ---
interface Pill {
  id: string;
  name: string;
  type: 'red' | 'blue' | 'white' | 'yellow';
  target: string;
  isDistractor?: boolean;
}

interface Stats {
  startTime: number;
  endTime: number;
  dragStarts: number;
  correctDrops: number;
  wrongDrops: number;
  totalDistance: number;
  reactionTimes: { pill: string; duration: number }[];
  pathSequence: { pill: string; target: string; time: number }[];
  ruleChangeTime: number;
  adaptationTime: number;
  isRuleChanged: boolean;
}

// --- Constants ---
const PILLS: Pill[] = [
  { id: 'p1', name: '红色圆片', type: 'red', target: 'breakfast' },
  { id: 'p2', name: '蓝色胶囊', type: 'blue', target: 'dinner' },
  { id: 'p3', name: '白色方片A', type: 'white', target: 'lunch' },
  { id: 'p4', name: '黄色维生素', type: 'yellow', target: 'bedtime' },
  { id: 'd1', name: '白色方片B', type: 'white', target: 'none', isDistractor: true },
  { id: 'd2', name: '干扰物B', type: 'red', target: 'none', isDistractor: true }
];

const BOXES = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'bedtime', label: '睡前' }
];

export default function App() {
  const [phase, setPhase] = useState<'welcome' | 'memory' | 'training' | 'report'>('welcome');
  const [memoryTimer, setMemoryTimer] = useState(10);
  const [gameTimer, setGameTimer] = useState(0);
  const [completedPills, setCompletedPills] = useState<string[]>([]);
  const [isRuleChanged, setIsRuleChanged] = useState(false);
  const [showAlert, setShowAlert] = useState(false);
  const [stats, setStats] = useState<Stats>({
    startTime: 0,
    endTime: 0,
    dragStarts: 0,
    correctDrops: 0,
    wrongDrops: 0,
    totalDistance: 0,
    reactionTimes: [],
    pathSequence: [],
    ruleChangeTime: 0,
    adaptationTime: 0,
    isRuleChanged: false
  });

  const lastPos = useRef({ x: 0, y: 0 });
  const dragStartTime = useRef<number>(0);
  const gameInterval = useRef<number | null>(null);

  // --- Helpers ---
  const translateTime = (t: string) => {
    const map: Record<string, string> = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', bedtime: '睡前', none: '不服用' };
    return map[t] || t;
  };

  // --- Handlers ---
  const startMemoryPhase = () => {
    setPhase('memory');
    let count = 10;
    const timer = setInterval(() => {
      count--;
      setMemoryTimer(count);
      if (count <= 0) {
        clearInterval(timer);
        startTrainingPhase();
      }
    }, 1000);
  };

  const startTrainingPhase = () => {
    setPhase('training');
    setStats(prev => ({ ...prev, startTime: Date.now() }));
    gameInterval.current = window.setInterval(() => {
      setGameTimer(prev => prev + 1);
    }, 1000);
  };

  const handleDragStart = (pillId: string) => {
    dragStartTime.current = Date.now();
    setStats(prev => ({ ...prev, dragStarts: prev.dragStarts + 1 }));
  };

  const handleDrag = (event: any, info: any) => {
    const { x, y } = info.point;
    if (lastPos.current.x !== 0) {
      const dist = Math.sqrt(Math.pow(x - lastPos.current.x, 2) + Math.pow(y - lastPos.current.y, 2));
      setStats(prev => ({ ...prev, totalDistance: prev.totalDistance + dist }));
    }
    lastPos.current = { x, y };
  };

  const handleDragEnd = (event: any, info: any, pill: Pill) => {
    const { x, y } = info.point;
    const boxes = document.querySelectorAll('.pill-box');
    let droppedInBoxId: string | null = null;

    boxes.forEach(box => {
      const rect = box.getBoundingClientRect();
      if (x > rect.left && x < rect.right && y > rect.top && y < rect.bottom) {
        droppedInBoxId = box.getAttribute('data-id');
      }
    });

    if (droppedInBoxId) {
      const isCorrect = droppedInBoxId === (pill.id === 'p2' && isRuleChanged ? 'lunch' : pill.target);
      if (isCorrect) {
        handleCorrect(pill, droppedInBoxId);
      } else {
        handleWrong();
      }
    }
    lastPos.current = { x: 0, y: 0 };
  };

  const handleCorrect = (pill: Pill, boxId: string) => {
    const now = Date.now();
    const duration = now - dragStartTime.current;
    
    setCompletedPills(prev => [...prev, pill.id]);
    setStats(prev => {
      const newPath = [...prev.pathSequence, { pill: pill.name, target: translateTime(boxId), time: now }];
      const newRT = [...prev.reactionTimes, { pill: pill.name, duration }];
      
      let adaptationTime = prev.adaptationTime;
      if (prev.isRuleChanged && adaptationTime === 0) {
        adaptationTime = (now - prev.ruleChangeTime) / 1000;
      }

      return {
        ...prev,
        correctDrops: prev.correctDrops + 1,
        pathSequence: newPath,
        reactionTimes: newRT,
        adaptationTime
      };
    });

    // Check for rule change
    if (completedPills.length + 1 === 2 && !isRuleChanged) {
      setIsRuleChanged(true);
      setShowAlert(true);
      setStats(prev => ({ ...prev, isRuleChanged: true, ruleChangeTime: Date.now() }));
      setTimeout(() => setShowAlert(false), 3000);
    }

    // Check for game over
    const totalRequired = PILLS.filter(p => !p.isDistractor).length;
    if (completedPills.length + 1 === totalRequired) {
      endGame();
    }
  };

  const handleWrong = () => {
    setStats(prev => ({ ...prev, wrongDrops: prev.wrongDrops + 1 }));
  };

  const endGame = () => {
    if (gameInterval.current) clearInterval(gameInterval.current);
    setPhase('report');
    setStats(prev => ({ ...prev, endTime: Date.now() }));
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // --- Renderers ---
  if (phase === 'welcome') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-2xl w-full bg-white rounded-3xl shadow-xl p-10 border border-slate-200"
        >
          <div className="flex items-center gap-4 mb-8">
            <div className="p-4 bg-blue-100 rounded-2xl">
              <Activity className="w-10 h-10 text-blue-600" />
            </div>
            <h1 className="text-3xl font-bold text-slate-800">MCI认知-运动双任务训练</h1>
          </div>
          
          <div className="space-y-6 text-lg text-slate-600 mb-10">
            <p className="flex items-start gap-3">
              <Info className="w-6 h-6 text-blue-500 mt-1 shrink-0" />
              这是一个帮助您锻炼大脑和手臂的练习。模拟真实的家庭服药场景。
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                <Brain className="w-6 h-6 text-purple-500 mb-2" />
                <h3 className="font-bold text-slate-800 mb-1">记忆阶段</h3>
                <p className="text-sm">记住3秒钟显示的服药顺序。</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                <Hand className="w-6 h-6 text-green-500 mb-2" />
                <h3 className="font-bold text-slate-800 mb-1">整理阶段</h3>
                <p className="text-sm">将药物拖拽到正确的药盒中。</p>
              </div>
            </div>
          </div>

          <button 
            onClick={startMemoryPhase}
            className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white text-xl font-bold rounded-2xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
          >
            开始训练 <ChevronRight className="w-6 h-6" />
          </button>
        </motion.div>
      </div>
    );
  }

  if (phase === 'memory') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="max-w-xl w-full bg-white rounded-3xl p-10 text-center"
        >
          <h2 className="text-2xl font-bold text-blue-600 mb-8">请记住以下服药规则</h2>
          <div className="space-y-4 mb-10">
            {PILLS.filter(p => !p.isDistractor).map(p => (
              <div key={p.id} className="text-2xl font-bold text-slate-700 flex items-center justify-between px-6 py-3 bg-slate-50 rounded-xl">
                <span>{p.name}</span>
                <span className="text-blue-500">→</span>
                <span>{translateTime(p.target)}</span>
              </div>
            ))}
          </div>
          <div className="text-slate-400">
            倒计时 <span className="text-4xl font-mono text-blue-600 font-bold mx-2">{memoryTimer}</span> 秒后开始
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="h-20 bg-white border-b border-slate-200 px-8 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center gap-3">
          <Activity className="w-6 h-6 text-blue-600" />
          <span className="text-xl font-bold text-slate-800">药盒管理训练</span>
        </div>
        
        <div className="flex-1 max-w-xl mx-10">
          <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
            <motion.div 
              className="h-full bg-green-500"
              initial={{ width: 0 }}
              animate={{ width: `${(completedPills.length / PILLS.filter(p => !p.isDistractor).length) * 100}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 text-slate-600 font-mono text-xl">
            <Clock className="w-5 h-5" />
            {formatTime(gameTimer)}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-4 gap-6 overflow-hidden">
        {/* Interaction Area */}
        <div className="lg:col-span-3 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col relative overflow-hidden">
          <AnimatePresence>
            {showAlert && (
              <motion.div 
                initial={{ y: -100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -100, opacity: 0 }}
                className="absolute top-6 left-1/2 -translate-x-1/2 bg-orange-500 text-white px-8 py-4 rounded-2xl shadow-xl z-50 flex items-center gap-3 font-bold text-xl"
              >
                <AlertCircle className="w-6 h-6" />
                规则更新：蓝色胶囊改为午餐服用！
              </motion.div>
            )}
          </AnimatePresence>

          {/* Boxes */}
          <div className="p-10 grid grid-cols-2 md:grid-cols-4 gap-6">
            {BOXES.map(box => (
              <div 
                key={box.id}
                data-id={box.id}
                className="pill-box h-48 border-4 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center gap-4 bg-slate-50 transition-colors"
              >
                <span className="text-2xl font-bold text-slate-400">{box.label}</span>
              </div>
            ))}
          </div>

          {/* Source Area */}
          <div className="flex-1 border-t border-slate-100 p-10 flex flex-wrap justify-center items-center gap-10">
            {PILLS.map(pill => (
              !completedPills.includes(pill.id) && (
                <motion.div
                  key={pill.id}
                  drag
                  dragSnapToOrigin
                  onDragStart={() => handleDragStart(pill.id)}
                  onDrag={handleDrag}
                  onDragEnd={(e, info) => handleDragEnd(e, info, pill)}
                  whileHover={{ scale: 1.1 }}
                  whileDrag={{ scale: 1.2, zIndex: 100 }}
                  className={`
                    w-28 h-28 flex items-center justify-center text-center p-2 font-bold text-white shadow-lg cursor-grab active:cursor-grabbing
                    ${pill.type === 'red' ? 'bg-red-500 rounded-full' : ''}
                    ${pill.type === 'blue' ? 'bg-blue-500 rounded-3xl h-20 w-32' : ''}
                    ${pill.type === 'white' ? 'bg-white border-2 border-slate-200 text-slate-600 rounded-xl' : ''}
                    ${pill.type === 'yellow' ? 'bg-yellow-400 rounded-full border-4 border-yellow-500 text-yellow-900' : ''}
                  `}
                >
                  {pill.name}
                </motion.div>
              )
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Info className="w-5 h-5 text-blue-500" />
              当前任务
            </h3>
            <p className="text-slate-600 leading-relaxed">
              {isRuleChanged 
                ? "⚠️ 规则已改变！请注意观察提示，将蓝色胶囊放入午餐盒。" 
                : "请按照记忆中的顺序，将药物拖入对应的药盒中。"}
            </p>
          </div>

          <div className="bg-slate-800 rounded-3xl p-6 text-white shadow-lg">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4">实时行为数据</h3>
            <div className="space-y-4 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400">拖拽次数</span>
                <span className="text-blue-400">{stats.dragStarts}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">正确次数</span>
                <span className="text-green-400">{stats.correctDrops}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">错误次数</span>
                <span className="text-red-400">{stats.wrongDrops}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">轨迹长度</span>
                <span className="text-yellow-400">{Math.round(stats.totalDistance)}px</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Report Modal */}
      <AnimatePresence>
        {phase === 'report' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-slate-900/90 z-50 flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-2xl w-full bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="bg-green-500 p-8 text-white text-center">
                <CheckCircle2 className="w-16 h-16 mx-auto mb-4" />
                <h2 className="text-3xl font-bold">训练完成！</h2>
                <p className="opacity-90">研究数据已生成</p>
              </div>
              
              <div className="p-8">
                <div className="grid grid-cols-2 gap-6 mb-8">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-sm text-slate-400 block mb-1">总完成时长</span>
                    <span className="text-2xl font-bold text-slate-800">{((stats.endTime - stats.startTime) / 1000).toFixed(2)}s</span>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-sm text-slate-400 block mb-1">平均反应时间</span>
                    <span className="text-2xl font-bold text-slate-800">
                      {(stats.reactionTimes.reduce((a, b) => a + b.duration, 0) / stats.reactionTimes.length / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-sm text-slate-400 block mb-1">正确率</span>
                    <span className="text-2xl font-bold text-slate-800">
                      {((stats.correctDrops / (stats.correctDrops + stats.wrongDrops)) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-sm text-slate-400 block mb-1">规则适应时间</span>
                    <span className="text-2xl font-bold text-slate-800">{stats.adaptationTime.toFixed(2)}s</span>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 mb-8">
                  <span className="text-sm text-slate-400 block mb-2">探索路径顺序</span>
                  <div className="flex flex-wrap gap-2">
                    {stats.pathSequence.map((step, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="px-3 py-1 bg-white rounded-lg border border-slate-200 text-sm font-bold text-slate-700">
                          {step.pill}
                        </span>
                        {i < stats.pathSequence.length - 1 && <ChevronRight className="w-4 h-4 text-slate-300" />}
                      </div>
                    ))}
                  </div>
                </div>

                <button 
                  onClick={() => window.location.reload()}
                  className="w-full py-4 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-2xl transition-all flex items-center justify-center gap-2"
                >
                  <RefreshCcw className="w-5 h-5" /> 重新开始训练
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
