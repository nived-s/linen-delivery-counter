import React, { useState } from 'react';
import type { Tag } from '../types';
import { useSessionStore } from '../store/useSessionStore';
import { 
  Trash2, Plus, AlertTriangle, CalendarDays, Barcode, 
  ChevronDown, ChevronUp, PlusCircle, MinusCircle, Edit, Check, ZoomIn, X 
} from 'lucide-react';

interface ReviewCardProps {
  tag: Tag;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({ tag }) => {
  const { 
    updateLineItem, addLineItem, removeLineItem, 
    updateBarcodeId, removeTag, session 
  } = useSessionStore();

  const [collapsed, setCollapsed] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  
  // Local state for editing barcode
  const [isEditingBarcode, setIsEditingBarcode] = useState(false);
  const [tempBarcode, setTempBarcode] = useState(tag.barcodeId);

  // Local state for adding a new product row manually
  const [newProductName, setNewProductName] = useState('');
  const [newProductQty, setNewProductQty] = useState<number>(1);
  const [showAddRow, setShowAddRow] = useState(false);

  const isUnreadableBarcode = tag.barcodeId.startsWith('unreadable-');

  // Handle increment/decrement
  const handleQuantityAdjust = (index: number, currentQty: number, delta: number) => {
    const nextQty = Math.max(0, currentQty + delta);
    updateLineItem(tag.barcodeId, index, nextQty);
  };

  const handleBarcodeSave = () => {
    if (tempBarcode.trim() && tempBarcode !== tag.barcodeId) {
      updateBarcodeId(tag.barcodeId, tempBarcode.trim());
      setIsEditingBarcode(false);
    }
  };

  const handleAddProduct = () => {
    if (newProductName.trim() && newProductQty >= 0) {
      addLineItem(tag.barcodeId, newProductName.trim(), newProductQty);
      setNewProductName('');
      setNewProductQty(1);
      setShowAddRow(false);
    }
  };

  const handleDeleteTag = () => {
    if (confirm('Are you sure you want to delete this scan? This cannot be undone.')) {
      removeTag(tag.barcodeId);
    }
  };

  // Status Badge styles
  const getStatusBadge = () => {
    switch (tag.status) {
      case 'accepted':
        return (
          <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs px-2.5 py-1 rounded-full font-semibold">
            Accepted
          </span>
        );
      case 'duplicate':
        return (
          <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center space-x-1">
            <AlertTriangle className="h-3 w-3" />
            <span>Duplicate</span>
          </span>
        );
      case 'wrongDate':
        return (
          <span className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs px-2.5 py-1 rounded-full font-semibold flex items-center space-x-1">
            <CalendarDays className="h-3 w-3" />
            <span>Wrong Date</span>
          </span>
        );
      case 'unreadable':
        return (
          <span className="bg-purple-500/10 border border-purple-500/20 text-purple-400 text-xs px-2.5 py-1 rounded-full font-semibold">
            Unreadable
          </span>
        );
    }
  };

  return (
    <div className={`bg-slate-900/40 border rounded-xl overflow-hidden shadow-lg transition-all duration-300 ${
      tag.status === 'accepted' ? 'border-slate-800' :
      tag.status === 'duplicate' ? 'border-amber-500/20 bg-amber-500/[0.02]' :
      tag.status === 'wrongDate' ? 'border-rose-500/20 bg-rose-500/[0.02]' :
      'border-purple-500/20 bg-purple-500/[0.02]'
    }`}>
      {/* Card Header */}
      <div className="p-3.5 bg-slate-900/60 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center space-x-2.5 overflow-hidden flex-1 mr-2">
          {/* Tag Thumbnail click to preview */}
          <div 
            onClick={() => setShowImageModal(true)} 
            className="relative h-10 w-10 shrink-0 rounded-lg overflow-hidden border border-slate-700 bg-slate-850 cursor-zoom-in group active:scale-95 transition-transform"
          >
            <img 
              src={tag.imagePath} 
              alt="Cage Tag Thumbnail" 
              className="h-full w-full object-cover group-hover:opacity-80"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
              <ZoomIn className="h-3.5 w-3.5 text-white" />
            </div>
          </div>

          <div className="flex flex-col min-w-0 flex-1">
            {/* Barcode Edit Section */}
            <div className="flex items-center space-x-1 text-slate-300">
              <Barcode className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              {isEditingBarcode ? (
                <div className="flex items-center space-x-1 flex-1">
                  <input
                    type="text"
                    value={tempBarcode}
                    onChange={(e) => setTempBarcode(e.target.value)}
                    className="bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-white font-mono min-w-0 flex-1"
                    autoFocus
                  />
                  <button onClick={handleBarcodeSave} className="text-emerald-400 p-0.5 hover:bg-slate-800 rounded">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => { setTempBarcode(tag.barcodeId); setIsEditingBarcode(false); }} className="text-slate-400 p-0.5 hover:bg-slate-800 rounded">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center space-x-1.5 min-w-0">
                  <span className="font-mono text-xs truncate font-medium">
                    {isUnreadableBarcode ? 'Unreadable' : tag.barcodeId}
                  </span>
                  <button 
                    onClick={() => { setIsEditingBarcode(true); setTempBarcode(isUnreadableBarcode ? '' : tag.barcodeId); }} 
                    className="text-slate-500 hover:text-slate-300"
                  >
                    <Edit className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <span className="text-[10px] text-slate-400 mt-0.5">
              Read Date: {tag.extractedDate || 'N/A'}
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {getStatusBadge()}
          <button 
            onClick={() => setCollapsed(!collapsed)} 
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg"
          >
            {collapsed ? <ChevronDown className="h-4.5 w-4.5" /> : <ChevronUp className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {/* Warnings Banners */}
      {!collapsed && (
        <>
          {tag.status === 'duplicate' && (
            <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs px-3.5 py-2 flex items-start space-x-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                <strong>Duplicate Barcode:</strong> This cage barcode has already been scanned in this session. Its quantities are currently excluded from the totals report to prevent double-counting.
              </span>
            </div>
          )}

          {tag.status === 'wrongDate' && (
            <div className="bg-rose-500/10 border-b border-rose-500/20 text-rose-300 text-xs px-3.5 py-2 flex items-start space-x-2">
              <CalendarDays className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>
                <strong>Date Mismatch:</strong> Extracted tag date (<strong>{tag.extractedDate}</strong>) does not match the active session date (<strong>{session.date}</strong>). Excluded from totals.
              </span>
            </div>
          )}

          {tag.status === 'unreadable' && (
            <div className="bg-purple-500/10 border-b border-purple-500/20 text-purple-300 text-xs px-3.5 py-2 flex items-start space-x-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-purple-400" />
              <span>
                <strong>Unreadable Tag:</strong> The barcode or table could not be read cleanly. You can manually enter/correct the items below, or adjust the barcode to match the physical tag.
              </span>
            </div>
          )}
        </>
      )}

      {/* Table Content */}
      {!collapsed && (
        <div className="p-3.5 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400 tracking-wider">
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 text-center font-semibold w-24">Quantity</th>
                  <th className="pb-2 text-right w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {tag.lineItems.map((item, idx) => (
                  <tr key={idx} className="group">
                    <td className="py-2.5 pr-2 font-medium break-all">
                      {item.rawName}
                      {item.wasEdited && (
                        <span className="ml-1.5 text-[10px] text-violet-400 font-semibold bg-violet-500/10 px-1 py-0.2 rounded">
                          Edited
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center justify-center space-x-1.5">
                        {/* Decrement Button */}
                        <button
                          onClick={() => handleQuantityAdjust(idx, item.quantityFinal, -1)}
                          className="text-slate-500 hover:text-slate-300 active:scale-90 transition-transform"
                          title="Subtract 1"
                        >
                          <MinusCircle className="h-5 w-5" />
                        </button>
                        
                        {/* Direct input */}
                        <input
                          type="number"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={item.quantityFinal}
                          onChange={(e) => updateLineItem(tag.barcodeId, idx, Math.max(0, Number(e.target.value)))}
                          className="w-12 bg-slate-850 border border-slate-700 rounded py-1 text-center font-bold text-white text-xs"
                        />

                        {/* Increment Button */}
                        <button
                          onClick={() => handleQuantityAdjust(idx, item.quantityFinal, 1)}
                          className="text-slate-500 hover:text-slate-300 active:scale-90 transition-transform"
                          title="Add 1"
                        >
                          <PlusCircle className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => removeLineItem(tag.barcodeId, idx)}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors"
                        title="Remove product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}

                {/* Empty State inside card */}
                {tag.lineItems.length === 0 && !showAddRow && (
                  <tr>
                    <td colSpan={3} className="py-4 text-center text-slate-500 italic text-[11px]">
                      No products detected on this tag.
                    </td>
                  </tr>
                )}

                {/* Add Row Manually */}
                {showAddRow && (
                  <tr className="bg-slate-900/20">
                    <td className="py-3 pr-2">
                      <input
                        type="text"
                        placeholder="Product name (e.g. Hand Towel)"
                        value={newProductName}
                        onChange={(e) => setNewProductName(e.target.value)}
                        className="w-full bg-slate-850 border border-slate-700 rounded px-2 py-1 text-xs text-white placeholder-slate-550"
                        autoFocus
                      />
                    </td>
                    <td className="py-3">
                      <div className="flex items-center justify-center">
                        <input
                          type="number"
                          min="0"
                          value={newProductQty}
                          onChange={(e) => setNewProductQty(Math.max(0, Number(e.target.value)))}
                          className="w-16 bg-slate-850 border border-slate-700 rounded py-1 text-center font-bold text-white text-xs"
                        />
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        <button
                          onClick={handleAddProduct}
                          disabled={!newProductName.trim()}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white p-1 rounded font-bold disabled:opacity-40 disabled:hover:bg-emerald-600"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => { setShowAddRow(false); setNewProductName(''); }}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-1 rounded"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Action Row inside Card */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800/40">
            {!showAddRow && (
              <button
                onClick={() => setShowAddRow(true)}
                className="flex items-center space-x-1.5 text-xs text-violet-400 hover:text-violet-300 font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Product</span>
              </button>
            )}
            
            {showAddRow && <div />} {/* Spacer */}

            <button
              onClick={handleDeleteTag}
              className="flex items-center space-x-1.5 text-xs text-rose-500 hover:text-rose-400 font-semibold"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Tag</span>
            </button>
          </div>
        </div>
      )}

      {/* Lightbox / Zoom Image Modal */}
      {showImageModal && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-slate-950/95 animate-fade-in">
          {/* Modal Header */}
          <div className="w-full max-w-lg flex items-center justify-between pb-3 text-slate-300">
            <div className="flex flex-col">
              <span className="text-xs text-slate-400 font-mono">Barcode: {isUnreadableBarcode ? 'Unreadable' : tag.barcodeId}</span>
              <span className="text-[10px] text-slate-500">Date: {tag.extractedDate || 'N/A'}</span>
            </div>
            <button 
              onClick={() => setShowImageModal(false)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          
          {/* Zoomable Image Container */}
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex items-center justify-center max-h-[75vh]">
            <img 
              src={tag.imagePath} 
              alt="Physical Tag Scan" 
              className="max-h-[75vh] w-auto max-w-full object-contain"
            />
          </div>
          
          <p className="mt-3 text-center text-xs text-slate-500 max-w-xs">
            Review pen markings or strike-throughs on the physical tag image, then modify the counts accordingly.
          </p>
        </div>
      )}
    </div>
  );
};
