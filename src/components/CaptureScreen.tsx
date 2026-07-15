import React, { useRef, useState } from 'react';
import { useSessionStore } from '../store/useSessionStore';
import { processTagImage } from '../services/imageProcessor';
import { Camera, RefreshCw, CheckCircle2, AlertTriangle, AlertCircle, Eye } from 'lucide-react';
import type { Tag } from '../types';

interface CaptureScreenProps {
  onNavigateToReview: () => void;
}

export const CaptureScreen: React.FC<CaptureScreenProps> = ({ onNavigateToReview }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [lastScanResult, setLastScanResult] = useState<Tag | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const { addTag, session, tags } = useSessionStore();

  const handleButtonClick = () => {
    if (session.status === 'complete') {
      alert('This session is completed. Please reactivate or reset the session from the Totals tab to scan more.');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    setProcessing(true);
    setScanError(null);
    setLastScanResult(null);

    try {
      // 1. Process image: convert to base64, decode barcode, run OCR, parse products
      const parsedTagData = await processTagImage(file, (msg) => {
        setProgressMsg(msg);
      });

      // 2. The store evaluates duplicate status and date correctness when we add it
      // Let's build a temporary Tag so we can show immediate feedback with the correct status
      // We mimic evaluateTagStatuses logic here to get the immediate status
      const barcodeId = parsedTagData.barcodeId;
      const extractedDate = parsedTagData.extractedDate;
      
      let status: Tag['status'] = 'accepted';
      const isUnreadable = !barcodeId || barcodeId.startsWith('unreadable-') || parsedTagData.lineItems.length === 0;
      
      if (isUnreadable) {
        status = 'unreadable';
      } else {
        const isDuplicate = tags.some(t => t.barcodeId === barcodeId);
        if (isDuplicate) {
          status = 'duplicate';
        } else if (extractedDate && session.date && extractedDate !== session.date) {
          status = 'wrongDate';
        }
      }

      const newTag: Tag = {
        ...parsedTagData,
        status,
      };

      // Add to store
      addTag(newTag);
      setLastScanResult(newTag);
      
      // Clear file input so same file can be selected again if needed
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      console.error(err);
      setScanError(err.message || 'An error occurred during scanning.');
    } finally {
      setProcessing(false);
      setProgressMsg('');
    }
  };

  // Helper to render feedback styles based on scan status
  const getStatusDetails = (status: Tag['status']) => {
    switch (status) {
      case 'accepted':
        return {
          bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
          icon: <CheckCircle2 className="h-8 w-8 text-emerald-400" />,
          title: 'Success!',
          desc: 'Tag accepted and added to totals.',
        };
      case 'duplicate':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
          icon: <AlertTriangle className="h-8 w-8 text-amber-400" />,
          title: 'Duplicate Cage',
          desc: 'This barcode was already scanned. Excluded from totals.',
        };
      case 'wrongDate':
        return {
          bg: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
          icon: <AlertCircle className="h-8 w-8 text-rose-400" />,
          title: 'Wrong Delivery Date',
          desc: `Tag date doesn't match session date. Excluded from totals.`,
        };
      case 'unreadable':
        return {
          bg: 'bg-purple-500/10 border-purple-500/30 text-purple-400',
          icon: <AlertCircle className="h-8 w-8 text-purple-400" />,
          title: 'Unreadable Tag',
          desc: 'Could not decode barcode or read products. Review required.',
        };
    }
  };

  return (
    <div className="flex flex-col flex-1 px-4 py-6 space-y-6">
      {/* Target Date Banner */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
        <span className="text-xs text-slate-400 uppercase tracking-wider block mb-0.5">Counting Deliveries For</span>
        <span className="text-lg font-bold text-violet-400">{session.date}</span>
      </div>

      {/* Main Scan Trigger Container */}
      <div className="flex flex-col items-center justify-center py-8">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          capture="environment"
          className="hidden"
          disabled={processing || session.status === 'complete'}
        />

        <button
          onClick={handleButtonClick}
          disabled={processing || session.status === 'complete'}
          className={`relative group flex flex-col items-center justify-center h-48 w-48 rounded-full border-4 border-violet-500/30 bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all duration-300 hover:scale-105 active:scale-95 ${
            processing ? 'animate-pulse opacity-75' : ''
          } ${session.status === 'complete' ? 'from-slate-700 to-slate-800 border-slate-700 cursor-not-allowed opacity-50 shadow-none' : ''}`}
        >
          {processing ? (
            <RefreshCw className="h-16 w-16 animate-spin text-violet-200" />
          ) : (
            <Camera className="h-16 w-16 group-hover:scale-110 transition-transform duration-300" />
          )}
          <span className="mt-3 font-semibold tracking-wide text-sm">
            {processing ? 'Processing...' : 'Scan Cage Tag'}
          </span>
          {/* Subtle surrounding rings */}
          <span className="absolute -inset-2 rounded-full border border-violet-500/10 animate-ping pointer-events-none duration-1000" />
        </button>

        <p className="mt-4 text-xs text-slate-400 text-center max-w-[240px]">
          {session.status === 'complete'
            ? 'Session marked as complete'
            : 'Point camera at the physical paper tag (including barcode & table) and snap.'}
        </p>
      </div>

      {/* Loading overlay/status */}
      {processing && (
        <div className="flex flex-col items-center bg-slate-900/40 border border-slate-800 rounded-2xl p-6 text-center animate-fade-in">
          <div className="flex items-center space-x-3 mb-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-violet-500"></span>
            </span>
            <span className="text-sm font-semibold text-slate-300">{progressMsg}</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
            <div className="bg-violet-500 h-1.5 rounded-full animate-progress-loading" />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            On-device WebAssembly OCR runs locally. Takes 2-5 seconds.
          </p>
        </div>
      )}

      {/* Scan Error */}
      {scanError && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 rounded-xl p-4 flex items-start space-x-3 animate-slide-up">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm">Scan Failed</h4>
            <p className="text-xs mt-1 text-rose-300">{scanError}</p>
            <button
              onClick={handleButtonClick}
              className="mt-2 text-xs font-semibold underline text-rose-400 hover:text-rose-300 block"
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* Last Scan Immediate Feedback Card */}
      {lastScanResult && (
        <div className={`border rounded-xl p-4 animate-slide-up ${getStatusDetails(lastScanResult.status).bg}`}>
          <div className="flex items-start justify-between">
            <div className="flex space-x-3">
              <div className="shrink-0 mt-0.5">
                {getStatusDetails(lastScanResult.status).icon}
              </div>
              <div>
                <h4 className="font-bold text-sm">
                  {getStatusDetails(lastScanResult.status).title}
                </h4>
                <p className="text-xs text-slate-300 mt-1">
                  {getStatusDetails(lastScanResult.status).desc}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  <span className="bg-slate-950/40 px-2 py-0.5 rounded text-slate-300 font-mono">
                    BC: {lastScanResult.barcodeId.startsWith('unreadable-') ? 'None' : lastScanResult.barcodeId}
                  </span>
                  {lastScanResult.extractedDate && (
                    <span className="bg-slate-950/40 px-2 py-0.5 rounded text-slate-300">
                      Date: {lastScanResult.extractedDate}
                    </span>
                  )}
                  {lastScanResult.lineItems.length > 0 && (
                    <span className="bg-slate-950/40 px-2 py-0.5 rounded text-slate-300">
                      {lastScanResult.lineItems.length} Products
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={onNavigateToReview}
              className="flex items-center space-x-1 bg-slate-950/40 hover:bg-slate-950/60 text-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Review</span>
            </button>
          </div>
        </div>
      )}

      {/* Brief History Summary */}
      {tags.length > 0 && (
        <div className="flex flex-col flex-1 min-h-[160px] bg-slate-900/20 border border-slate-900 rounded-xl p-4">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Scanned History ({tags.length})
            </h3>
            <button
              onClick={onNavigateToReview}
              className="text-xs text-violet-400 hover:text-violet-300 font-semibold"
            >
              View All
            </button>
          </div>
          <div className="space-y-2 overflow-y-auto max-h-[180px] pr-1">
            {tags.slice().reverse().map((tag, idx) => {
              return (
                <div
                  key={tag.barcodeId + idx}
                  className="flex items-center justify-between p-2.5 bg-slate-900/60 border border-slate-800 rounded-lg text-xs"
                >
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-slate-300 text-[11px] truncate max-w-[120px]">
                      {tag.barcodeId.startsWith('unreadable-') ? 'Unreadable' : tag.barcodeId}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${
                      tag.status === 'accepted' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                      tag.status === 'duplicate' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
                      tag.status === 'wrongDate' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' :
                      'bg-purple-500/10 border-purple-500/20 text-purple-400'
                    }`}>
                      {tag.status}
                    </span>
                  </div>
                  <span className="text-slate-400 text-[10px]">
                    {tag.lineItems.reduce((acc, item) => acc + item.quantityFinal, 0)} items
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
