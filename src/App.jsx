import { useEffect, useRef, useState } from 'react';
import { loadCards } from './game/config';
import { GameEngine } from './game/engine';

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [gameState, setGameState] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const cards = await loadCards();
      const canvas = canvasRef.current;

      const updateCanvasSize = () => {
        if (canvas) {
          canvas.width = window.innerWidth;
          canvas.height = window.innerHeight;
          if (engineRef.current) {
            engineRef.current.width = window.innerWidth;
            engineRef.current.height = window.innerHeight;
          }
        }
      };

      updateCanvasSize();
      window.addEventListener('resize', updateCanvasSize);

      const engine = new GameEngine(canvas, (state) => {
        setGameState(state);
      });
      engineRef.current = engine;
      engine.init(cards);
      setLoading(false);

      return () => {
        window.removeEventListener('resize', updateCanvasSize);
        engine.cleanUp();
      };
    }
    init();
  }, []);

  const handleCardClick = (card, index) => {
    if (gameState?.phase !== 'A') return;
    if (gameState.ep >= parseInt(card.Cost, 10)) {
      engineRef.current.applyGlobalBuff(card);
      engineRef.current.cards.splice(index, 1);
      engineRef.current.notifyUI();
    }
  };

  const startEvolution = () => {
    engineRef.current.startPhaseB();
  };

  return (
    <div className="relative w-full h-screen overflow-hidden flex flex-col items-center bg-slate-900 pointer-events-auto">
      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center w-full h-screen text-3xl font-bold bg-slate-900 text-blue-400">
          Loading Evolution Data...
        </div>
      )}
      {/* Top Status Bar */}
      <div className="absolute top-0 w-full p-4 flex justify-between bg-black/60 backdrop-blur pointer-events-none z-10 text-white shadow-md">
        <div className="text-2xl font-black tracking-widest text-indigo-300">STAGE {gameState?.stage}</div>
        <div className="text-2xl font-bold flex gap-8">
          <span className="text-green-400">EP: {gameState?.ep}</span>
          <span className="text-blue-300">Players: {gameState?.playerCount} / {gameState?.initialCount}</span>
        </div>
      </div>

      {/* Central Announcement */}
      {gameState?.phase === 'A' && (
        <div className="absolute top-1/4 text-5xl font-black text-blue-400 drop-shadow-[0_0_15px_rgba(96,165,250,0.8)] animate-pulse z-10 pointer-events-none">
          MUTATION PHASE
        </div>
      )}
      {gameState?.phase === 'GameOver' && (
        <div className="absolute top-1/3 text-7xl font-extrabold text-red-500 drop-shadow-[0_0_30px_rgba(239,68,68,0.8)] z-20 pointer-events-none">
          EXTINCTION
        </div>
      )}

      {/* Canvas */}
      <div className="flex-1 w-full relative z-0">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>

      {/* Bottom Control Bar */}
      <div className="absolute bottom-0 w-full flex flex-col items-center p-4 bg-gradient-to-t from-gray-950 to-gray-900/80 border-t border-gray-800 z-10">
        {gameState?.phase === 'A' && (
          <button
            onClick={startEvolution}
            className="mb-4 px-10 py-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xl uppercase tracking-wider font-black rounded-lg shadow-[0_0_15px_rgba(79,70,229,0.5)] transition-all transform hover:scale-105 active:scale-95"
          >
            Start Evolution
          </button>
        )}

        <div className="flex gap-4 overflow-x-auto w-full max-w-6xl px-4 py-2 custom-scrollbar">
          {gameState?.cards?.map((card, idx) => {
            const cost = parseInt(card.Cost, 10);
            const canAfford = gameState.ep >= cost;
            const isClickable = gameState.phase === 'A' && canAfford;
            return (
              <div
                key={idx}
                className={`min-w-[280px] border border-gray-700 rounded-xl p-5 transition-all transform 
                  ${isClickable ? 'cursor-pointer hover:-translate-y-2 hover:border-blue-400 hover:shadow-[0_0_20px_rgba(59,130,246,0.4)]' : 'opacity-50 grayscale cursor-not-allowed'}
                  bg-gray-800/80 backdrop-blur relative overflow-hidden flex flex-col`}
                onClick={() => handleCardClick(card, idx)}
              >
                {/* Color overlay */}
                <div
                  className="absolute top-0 right-0 w-24 h-24 rounded-bl-[100px] opacity-20 -z-10"
                  style={{ backgroundColor: card.Color }}
                />

                <div className="flex justify-between items-start mb-3">
                  <h3 className="font-extrabold text-xl text-white">{card.CardName}</h3>
                  <div className={`px-3 py-1 rounded text-sm font-bold shadow-inner ${canAfford ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'}`}>
                    {cost} EP
                  </div>
                </div>

                <p className="text-sm text-gray-300 mb-4 flex-1">{card.EffectDesc}</p>

                <div className="flex justify-between items-end gap-2 mt-auto">
                  <span className="text-xs bg-gray-900/80 px-2 py-1 rounded text-indigo-300 border border-gray-700">
                    AI: {card.AIType}
                  </span>
                  <span className="text-xs bg-gray-900/80 px-2 py-1 rounded text-orange-300 font-mono border border-gray-700 truncate max-w-[120px]" title={card.StatsModifier}>
                    {card.StatsModifier || '-'}
                  </span>
                </div>
              </div>
            );
          })}
          {gameState?.cards?.length === 0 && (
            <div className="w-full text-center text-gray-400 italic py-4">
              No cards in hand. Wait for next stage or earn >=80% survival rate!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
