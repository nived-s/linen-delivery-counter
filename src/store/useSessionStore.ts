import { create } from 'zustand';
import type { Session, Tag, LineItem } from '../types';
import { saveToDB, getFromDB, clearDB } from '../services/db';

interface SessionState {
  session: Session;
  tags: Tag[];
  isLoaded: boolean;

  // Actions
  loadSession: () => Promise<void>;
  setSessionDate: (date: string) => void;
  addTag: (tag: Tag) => void;
  updateLineItem: (barcodeId: string, itemIndex: number, quantityFinal: number) => void;
  addLineItem: (barcodeId: string, rawName: string, quantity: number) => void;
  removeLineItem: (barcodeId: string, itemIndex: number) => void;
  updateBarcodeId: (oldBarcodeId: string, newBarcodeId: string) => void;
  removeTag: (barcodeId: string) => void;
  resetSession: () => void;
  completeSession: () => void;
  reactivateSession: () => void;
}

// Get today's date in YYYY-MM-DD local format
const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const evaluateTagStatuses = (tags: Tag[], sessionDate: string): Tag[] => {
  const seenBarcodes = new Set<string>();
  return tags.map((tag) => {
    // If the barcode is unreadable
    if (!tag.barcodeId || tag.barcodeId.startsWith('unreadable-')) {
      return { ...tag, status: 'unreadable' };
    }

    // Check duplicate
    if (seenBarcodes.has(tag.barcodeId)) {
      return { ...tag, status: 'duplicate' };
    }
    seenBarcodes.add(tag.barcodeId);

    // Check date mismatch
    // Normalize both date strings (trim, convert to YYYY-MM-DD format if possible or compare directly)
    const normalizedExtracted = tag.extractedDate?.trim() || '';
    const normalizedSession = sessionDate.trim();

    if (normalizedExtracted && normalizedSession && normalizedExtracted !== normalizedSession) {
      return { ...tag, status: 'wrongDate' };
    }

    // If it reaches here and doesn't have an unreadable flag set, it's accepted
    // Note: if OCR failed to parse table but we have barcode, it might have status unreadable.
    if (tag.status === 'unreadable') {
      return tag;
    }

    return { ...tag, status: 'accepted' };
  });
};

export const useSessionStore = create<SessionState>((set, get) => ({
  session: {
    date: getTodayString(),
    status: 'active',
  },
  tags: [],
  isLoaded: false,

  loadSession: async () => {
    const savedSession = await getFromDB('session');
    const savedTags = await getFromDB('tags');
    
    set({
      session: savedSession || { date: getTodayString(), status: 'active' },
      tags: savedTags || [],
      isLoaded: true,
    });
  },

  setSessionDate: (date: string) => {
    const currentTags = get().tags;
    const updatedTags = evaluateTagStatuses(currentTags, date);
    
    set((state) => {
      const updatedSession = { ...state.session, date };
      saveToDB('session', updatedSession);
      saveToDB('tags', updatedTags);
      return {
        session: updatedSession,
        tags: updatedTags,
      };
    });
  },

  addTag: (newTag: Tag) => {
    set((state) => {
      // Append the new tag to the end of the list
      const newTags = [...state.tags, newTag];
      const updatedTags = evaluateTagStatuses(newTags, state.session.date);
      
      saveToDB('tags', updatedTags);
      return { tags: updatedTags };
    });
  },

  updateLineItem: (barcodeId: string, itemIndex: number, quantityFinal: number) => {
    set((state) => {
      const updatedTags = state.tags.map((tag) => {
        if (tag.barcodeId === barcodeId) {
          const updatedLineItems = tag.lineItems.map((item, idx) => {
            if (idx === itemIndex) {
              return {
                ...item,
                quantityFinal,
                wasEdited: quantityFinal !== item.quantityDetected,
              };
            }
            return item;
          });
          return {
            ...tag,
            lineItems: updatedLineItems,
          };
        }
        return tag;
      });

      saveToDB('tags', updatedTags);
      return { tags: updatedTags };
    });
  },

  addLineItem: (barcodeId: string, rawName: string, quantity: number) => {
    set((state) => {
      const updatedTags = state.tags.map((tag) => {
        if (tag.barcodeId === barcodeId) {
          const newLineItem: LineItem = {
            rawName,
            quantityDetected: quantity,
            quantityFinal: quantity,
            wasEdited: true,
          };

          return {
            ...tag,
            lineItems: [...tag.lineItems, newLineItem],
          };
        }
        return tag;
      });

      const evaluated = evaluateTagStatuses(updatedTags, state.session.date);
      saveToDB('tags', evaluated);
      return { tags: evaluated };
    });
  },

  removeLineItem: (barcodeId: string, itemIndex: number) => {
    set((state) => {
      const updatedTags = state.tags.map((tag) => {
        if (tag.barcodeId === barcodeId) {
          const updatedLineItems = tag.lineItems.filter((_, idx) => idx !== itemIndex);
          return {
            ...tag,
            lineItems: updatedLineItems,
          };
        }
        return tag;
      });

      const evaluated = evaluateTagStatuses(updatedTags, state.session.date);
      saveToDB('tags', evaluated);
      return { tags: evaluated };
    });
  },

  updateBarcodeId: (oldBarcodeId: string, newBarcodeId: string) => {
    set((state) => {
      const updatedTags = state.tags.map((tag) => {
        if (tag.barcodeId === oldBarcodeId) {
          return {
            ...tag,
            barcodeId: newBarcodeId,
          };
        }
        return tag;
      });

      const evaluated = evaluateTagStatuses(updatedTags, state.session.date);
      saveToDB('tags', evaluated);
      return { tags: evaluated };
    });
  },

  removeTag: (barcodeId: string) => {
    set((state) => {
      const remainingTags = state.tags.filter((tag) => tag.barcodeId !== barcodeId);
      const updatedTags = evaluateTagStatuses(remainingTags, state.session.date);

      saveToDB('tags', updatedTags);
      return { tags: updatedTags };
    });
  },

  resetSession: () => {
    const emptySession: Session = {
      date: getTodayString(),
      status: 'active',
    };
    
    clearDB();
    
    set({
      session: emptySession,
      tags: [],
    });
  },

  completeSession: () => {
    set((state) => {
      const updatedSession: Session = {
        ...state.session,
        status: 'complete',
      };
      saveToDB('session', updatedSession);
      return { session: updatedSession };
    });
  },

  reactivateSession: () => {
    set((state) => {
      const updatedSession: Session = {
        ...state.session,
        status: 'active',
      };
      saveToDB('session', updatedSession);
      return { session: updatedSession };
    });
  },
}));
