import React, { useState } from 'react';
import { useSessionStore } from '../store/useSessionStore';
import { 
  Clipboard, ClipboardCheck, RotateCcw, CheckCircle, 
  ChevronDown, ChevronUp, AlertTriangle, Calendar, Play
} from 'lucide-react';
import type { Tag } from '../types';

export const TotalsScreen: React.FC = () => {
  const { 
    session, tags, setSessionDate, resetSession, 
    completeSession, reactivateSession 
  } = useSessionStore();

  const [copied, setCopied] = useState(false);
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [showExcluded, setShowExcluded] = useState(false);
  const [showLightboxImage, setShowLightboxImage] = useState<string | null>(null);

  // 1. Filter accepted tags
  const acceptedTags = tags.filter(t => t.status === 'accepted');
  const excludedTags = tags.filter(t => t.status !== 'accepted');

  // 2. Aggregate line items by product name (trimmed and case-insensitive matching)
  interface AggregatedItem {
    displayName: string;
    totalQty: number;
    contributors: {
      barcodeId: string;
      imagePath: string;
      quantity: number;
    }[];
  }

  const aggregates: Record<string, AggregatedItem> = {};

  acceptedTags.forEach((tag) => {
    tag.lineItems.forEach((item) => {
      const key = item.rawName.trim().toLowerCase();
      if (!key) return;

      if (!aggregates[key]) {
        aggregates[key] = {
          displayName: item.rawName.trim(), // Keep original printed casing
          totalQty: 0,
          contributors: [],
        };
      }

      aggregates[key].totalQty += item.quantityFinal;
      aggregates[key].contributors.push({
        barcodeId: tag.barcodeId,
        imagePath: tag.imagePath,
        quantity: item.quantityFinal,
      });
    });
  });

  const productList = Object.values(aggregates).sort((a, b) => 
    a.displayName.localeCompare(b.displayName)
  );

  const totalItems = productList.reduce((acc, item) => acc + item.totalQty, 0);

  const toggleProductExpand = (name: string) => {
    setExpandedProducts(prev => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  // 3. Format plain text for clipboard copy
  const handleExportText = () => {
    if (productList.length === 0) {
      alert('No accepted products to copy.');
      return;
    }

    let text = `Linen Delivery Count — ${session.date}\n`;
    text += `========================================\n`;
    text += `Product\tQty\n`;
    
    productList.forEach((item) => {
      text += `${item.displayName}\t${item.totalQty}\n`;
    });
    
    text += `========================================\n`;
    text += `Total Cages Counted: ${acceptedTags.length}\n`;
    text += `Total Items Counted: ${totalItems}\n`;

    navigator.clipboard.writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch((err) => {
        console.error('Failed to copy text: ', err);
        alert('Could not copy automatically. Please try again.');
      });
  };

  const handleReset = () => {
    if (confirm('Clear the active session, all captured tags, and photos? This cannot be undone.')) {
      resetSession();
    }
  };

  // Helper to read status text
  const getStatusText = (status: Tag['status']) => {
    switch (status) {
      case 'duplicate': return 'Duplicate';
      case 'wrongDate': return 'Wrong Date';
      case 'unreadable': return 'Unreadable';
      default: return 'Skipped';
    }
  };

  return (
    <div className="flex flex-col flex-1 px-4 py-6 space-y-6">
      {/* Session Settings & Status */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-xs text-slate-400 font-medium">Session Status</span>
            <span className={`text-sm font-bold mt-0.5 ${
              session.status === 'complete' ? 'text-amber-400' : 'text-emerald-400'
            }`}>
              {session.status === 'complete' ? 'Completed' : 'Active (Scanning)'}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {session.status === 'active' ? (
              <button
                onClick={completeSession}
                className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm shadow-emerald-700/35 transition-colors"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Complete Count</span>
              </button>
            ) : (
              <button
                onClick={reactivateSession}
                className="flex items-center space-x-1.5 bg-violet-600 hover:bg-violet-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm shadow-violet-750 transition-colors"
              >
                <Play className="h-4 w-4" />
                <span>Re-open Count</span>
              </button>
            )}
          </div>
        </div>

        {/* Date Selector */}
        <div className="flex flex-col space-y-1.5 pt-3 border-t border-slate-800/60">
          <label htmlFor="session-date" className="text-xs text-slate-400 font-semibold flex items-center space-x-1.5">
            <Calendar className="h-3.5 w-3.5" />
            <span>Target Delivery Date</span>
          </label>
          <input
            id="session-date"
            type="date"
            value={session.date}
            onChange={(e) => setSessionDate(e.target.value)}
            disabled={session.status === 'complete'}
            className="w-full bg-slate-850 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-medium focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none disabled:opacity-50"
          />
        </div>
      </div>

      {/* Aggregate Totals Section */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/60">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Delivery Totals</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Summed from {acceptedTags.length} accepted cages
            </p>
          </div>
          <span className="bg-violet-500/10 border border-violet-500/20 text-violet-400 px-2.5 py-1 rounded text-xs font-bold font-mono">
            {totalItems} Items
          </span>
        </div>

        <div className="divide-y divide-slate-800/50">
          {productList.map((prod) => {
            const isExpanded = !!expandedProducts[prod.displayName];
            return (
              <div key={prod.displayName} className="transition-colors hover:bg-slate-900/10">
                {/* Header row */}
                <div 
                  onClick={() => toggleProductExpand(prod.displayName)}
                  className="flex items-center justify-between p-4 cursor-pointer select-none"
                >
                  <div className="flex items-center space-x-2 min-w-0 pr-4">
                    <span className="text-xs font-semibold text-slate-350 shrink-0">
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                    <span className="text-sm font-semibold text-slate-200 truncate">
                      {prod.displayName}
                    </span>
                  </div>
                  
                  <span className="font-mono font-bold text-white text-sm bg-slate-800 px-2 py-0.5 rounded">
                    {prod.totalQty}
                  </span>
                </div>

                {/* Expanded Row contributing details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 space-y-2 bg-slate-950/20 border-t border-slate-900/40 animate-slide-down">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">
                      Contributing Cages:
                    </div>
                    {prod.contributors.map((contrib, cIdx) => (
                      <div 
                        key={cIdx} 
                        className="flex items-center justify-between text-xs py-1.5 px-2 bg-slate-900/40 border border-slate-850 rounded-lg"
                      >
                        <div className="flex items-center space-x-2 overflow-hidden">
                          {/* Thumbnail trigger lightbox */}
                          <div 
                            onClick={() => setShowLightboxImage(contrib.imagePath)}
                            className="relative h-6 w-6 shrink-0 rounded overflow-hidden border border-slate-700 bg-slate-850 cursor-pointer"
                          >
                            <img src={contrib.imagePath} alt="" className="h-full w-full object-cover" />
                          </div>
                          <span className="font-mono text-[10px] text-slate-400 truncate">
                            Cage: {contrib.barcodeId.startsWith('unreadable-') ? 'Unreadable' : contrib.barcodeId}
                          </span>
                        </div>
                        <span className="font-bold text-slate-300 font-mono pr-1">
                          +{contrib.quantity}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {productList.length === 0 && (
            <div className="p-8 text-center text-slate-500 italic text-xs">
              No accepted cages in totals. Scan tags and review them to generate the count.
            </div>
          )}
        </div>
      </div>

      {/* Copy Report Trigger */}
      {productList.length > 0 && (
        <button
          onClick={handleExportText}
          className={`w-full flex items-center justify-center space-x-2 py-3.5 px-4 rounded-xl font-bold text-sm shadow-md transition-all duration-305 ${
            copied 
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-850'
              : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-violet-900/30'
          }`}
        >
          {copied ? (
            <>
              <ClipboardCheck className="h-5 w-5 animate-pulse" />
              <span>Copied Report to Clipboard!</span>
            </>
          ) : (
            <>
              <Clipboard className="h-5 w-5" />
              <span>One-Tap Copy Totals</span>
            </>
          )}
        </button>
      )}

      {/* Excluded/Skipped Scans Section */}
      {excludedTags.length > 0 && (
        <div className="bg-slate-900/20 border border-slate-900 rounded-xl overflow-hidden">
          <div 
            onClick={() => setShowExcluded(!showExcluded)}
            className="flex items-center justify-between p-3.5 cursor-pointer bg-slate-900/40 select-none text-xs"
          >
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span className="font-semibold text-slate-400">
                Excluded from Totals ({excludedTags.length})
              </span>
            </div>
            <span className="text-slate-500">
              {showExcluded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </div>

          {showExcluded && (
            <div className="p-3.5 space-y-2 border-t border-slate-900/60 divide-y divide-slate-850">
              {excludedTags.map((tag) => (
                <div key={tag.barcodeId} className="flex items-center justify-between text-xs py-2 bg-slate-950/10 first:pt-0 last:pb-0">
                  <div className="flex items-center space-x-2 overflow-hidden mr-2">
                    <div 
                      onClick={() => setShowLightboxImage(tag.imagePath)}
                      className="h-7 w-7 shrink-0 rounded overflow-hidden border border-slate-700 bg-slate-850 cursor-pointer"
                    >
                      <img src={tag.imagePath} alt="" className="h-full w-full object-cover" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono text-[10px] text-slate-350 truncate">
                        BC: {tag.barcodeId.startsWith('unreadable-') ? 'None' : tag.barcodeId}
                      </span>
                      <span className="text-[9px] text-slate-500">
                        Date read: {tag.extractedDate || 'N/A'}
                      </span>
                    </div>
                  </div>

                  <span className={`text-[10px] shrink-0 font-medium px-2 py-0.5 rounded border ${
                    tag.status === 'duplicate' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
                    tag.status === 'wrongDate' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' :
                    'bg-purple-500/10 border-purple-500/20 text-purple-400'
                  }`}>
                    {getStatusText(tag.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Danger Zone */}
      <div className="pt-4 border-t border-slate-900 flex justify-center">
        <button
          onClick={handleReset}
          className="flex items-center space-x-1.5 text-xs text-rose-500/70 hover:text-rose-400 p-2 font-medium"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Session & Clear All</span>
        </button>
      </div>

      {/* Lightbox / Zoom Image Modal (Global on this screen) */}
      {showLightboxImage && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-slate-950/95 animate-fade-in">
          <div className="w-full max-w-lg flex items-center justify-end pb-3">
            <button 
              onClick={() => setShowLightboxImage(null)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex items-center justify-center max-h-[75vh]">
            <img 
              src={showLightboxImage} 
              alt="Physical Tag" 
              className="max-h-[75vh] w-auto max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

// Simple Close icon mapping
const X: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width="24" 
    height="24" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    {...props}
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
