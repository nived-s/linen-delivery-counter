import { useEffect, useState } from 'react';
import { useSessionStore } from './store/useSessionStore';
import { CaptureScreen } from './components/CaptureScreen';
import { ReviewCard } from './components/ReviewCard';
import { TotalsScreen } from './components/TotalsScreen';
import { Camera, ClipboardList, BarChart3, RefreshCw, Layers } from 'lucide-react';

function App() {
  const { isLoaded, loadSession, tags, session } = useSessionStore();
  const [activeTab, setActiveTab] = useState<'scan' | 'review' | 'totals'>('scan');

  // Load session from IndexedDB on mount
  useEffect(() => {
    loadSession();
  }, [loadSession]);

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#0b0c10] text-slate-100 flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="h-10 w-10 text-violet-500 animate-spin" />
        <p className="text-sm font-semibold tracking-wide text-slate-400">Loading Linen Session...</p>
      </div>
    );
  }

  // Count badges
  const acceptedTagsCount = tags.filter(t => t.status === 'accepted').length;
  const reviewCount = tags.length;

  return (
    <div className="min-h-screen bg-[#0b0c10] text-slate-100 font-sans flex justify-center">
      {/* Mobile Frame Container */}
      <div className="w-full max-w-md bg-[#11131a] flex flex-col min-h-screen shadow-2xl relative border-x border-slate-900">
        
        {/* Header Bar */}
        <header className="sticky top-0 z-40 bg-[#11131a]/85 backdrop-blur-md border-b border-slate-900/80 px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="bg-violet-600/10 p-1.5 rounded-lg border border-violet-500/25">
              <Layers className="h-5 w-5 text-violet-400" />
            </div>
            <span className="font-extrabold tracking-tight text-md bg-gradient-to-r from-white to-slate-350 bg-clip-text text-transparent">
              Linen Counter
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {session.status === 'complete' ? (
              <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                Locked
              </span>
            ) : (
              <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                Active
              </span>
            )}
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto pb-24">
          {activeTab === 'scan' && (
            <CaptureScreen onNavigateToReview={() => setActiveTab('review')} />
          )}

          {activeTab === 'review' && (
            <div className="px-4 py-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-md font-bold text-slate-200">Scanned Tags</h2>
                  <p className="text-xs text-slate-400">Review & correct quantity values before final export</p>
                </div>
                <span className="bg-slate-800 text-slate-300 text-xs px-2 py-0.5 rounded font-bold">
                  {tags.length} Total
                </span>
              </div>

              <div className="space-y-4">
                {tags.map((tag) => (
                  <ReviewCard key={tag.barcodeId} tag={tag} />
                ))}

                {tags.length === 0 && (
                  <div className="py-16 text-center text-slate-500 border border-dashed border-slate-850 rounded-2xl p-6">
                    <ClipboardList className="h-10 w-10 text-slate-700 mx-auto mb-3" />
                    <p className="text-xs">No cage tags scanned yet.</p>
                    <button
                      onClick={() => setActiveTab('scan')}
                      className="mt-3 text-xs bg-violet-600/20 text-violet-400 border border-violet-500/20 px-3 py-1.5 rounded-lg font-semibold hover:bg-violet-600/30 transition-colors"
                    >
                      Go to Scanner
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'totals' && (
            <TotalsScreen />
          )}
        </main>

        {/* Bottom Tab Bar Navigation (Fixed) */}
        <nav className="absolute bottom-0 inset-x-0 z-40 bg-[#11131a]/95 border-t border-slate-900/80 px-2 py-2 flex items-center justify-around">
          {/* Scan Tab */}
          <button
            onClick={() => setActiveTab('scan')}
            className={`flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl transition-all duration-200 ${
              activeTab === 'scan' 
                ? 'text-violet-400 bg-violet-500/5' 
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Camera className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-semibold tracking-wide">Scan</span>
          </button>

          {/* Review Tab */}
          <button
            onClick={() => setActiveTab('review')}
            className={`flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl relative transition-all duration-200 ${
              activeTab === 'review' 
                ? 'text-violet-400 bg-violet-500/5' 
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <ClipboardList className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-semibold tracking-wide">Review</span>
            {reviewCount > 0 && (
              <span className="absolute top-1 right-5 bg-violet-600 text-white font-bold text-[9px] h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center border border-[#11131a]">
                {reviewCount}
              </span>
            )}
          </button>

          {/* Totals Tab */}
          <button
            onClick={() => setActiveTab('totals')}
            className={`flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl relative transition-all duration-200 ${
              activeTab === 'totals' 
                ? 'text-violet-400 bg-violet-500/5' 
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-semibold tracking-wide">Totals</span>
            {acceptedTagsCount > 0 && (
              <span className="absolute top-1 right-5 bg-emerald-600 text-white font-bold text-[9px] h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center border border-[#11131a]">
                {acceptedTagsCount}
              </span>
            )}
          </button>
        </nav>

      </div>
    </div>
  );
}

export default App;
