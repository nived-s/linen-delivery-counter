export interface ProductCatalogEntry {
  name: string;
  aliases?: string[];
}

export interface ProductMatchResult {
  matchedName?: string;
  matchScore: number;
}

// Edit this list to add or remove canonical product names.
export const PRODUCT_CATALOG: ProductCatalogEntry[] = [
  {
    name: 'Fishers Platinum Bath Sheet',
    aliases: ['bath sheet', 'fishers bath sheet', 'platinum bath sheet'],
  },
  {
    name: 'Fishers Platinum Hand Towel',
    aliases: ['hand towel', 'fishers hand towel', 'platinum hand towel'],
  },
  {
    name: 'W brand Super King Duvet Cover',
    aliases: ['super king duvet cover', 'w brand duvet cover', 'duvet cover'],
  },
  {
    name: 'W brand Bath Rug',
    aliases: ['bath rug', 'w brand rug',],
  },
  {
    name: 'ZHEN Gold King Sheet',
    aliases: ['zhen gold king sheet', 'king sheet', 'gold king sheet'],
  },
  {
    name: 'W brand Pillowslip',
    aliases: ['pillow slip', 'pillowslip', 'w brand pillow slip'],
  },
  {
    name: 'ZHEN Gold Double Sheet',
    aliases: ['zhen gold double sheet', 'double sheet', 'gold double sheet'],
  },
  {
    name: 'Face Cloth',
    aliases: ['facecloth', 'face cloth', 'cloth'],
  },
  {
    name: 'Fishers Platinum Pillowcase',
    aliases: ['pillowcase', 'fishers pillowcase', 'platinum pillowcase'],
  },
];

const normalizeProductText = (value: string): string => {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const tokenize = (value: string): string[] => {
  const normalized = normalizeProductText(value);
  if (!normalized) return [];
  return normalized.split(' ');
};

const tokenSimilarity = (left: string, right: string): number => {
  const leftTokens = new Set(tokenize(left));
  const rightTokens = new Set(tokenize(right));

  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      intersection += 1;
    }
  }

  const unionSize = new Set([...leftTokens, ...rightTokens]).size;
  const overlapScore = intersection / Math.max(leftTokens.size, rightTokens.size);
  const jaccardScore = intersection / unionSize;
  return Math.max(overlapScore, jaccardScore);
};

const phraseSimilarity = (left: string, right: string): number => {
  const normalizedLeft = normalizeProductText(left);
  const normalizedRight = normalizeProductText(right);

  if (!normalizedLeft || !normalizedRight) {
    return 0;
  }

  if (normalizedLeft === normalizedRight) {
    return 1;
  }

  if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) {
    return 0.95;
  }

  const tokenScore = tokenSimilarity(normalizedLeft, normalizedRight);
  const prefixScore =
    normalizedLeft.startsWith(normalizedRight) || normalizedRight.startsWith(normalizedLeft)
      ? 0.05
      : 0;

  return Math.min(1, tokenScore + prefixScore);
};

export function matchCatalogProductName(rawName: string): ProductMatchResult {
  const normalizedRawName = normalizeProductText(rawName);
  if (!normalizedRawName) {
    return { matchScore: 0 };
  }

  let bestMatch: ProductMatchResult = { matchScore: 0 };

  for (const product of PRODUCT_CATALOG) {
    const candidateNames = [product.name, ...(product.aliases ?? [])];

    for (const candidateName of candidateNames) {
      const score = phraseSimilarity(normalizedRawName, candidateName);
      if (score > bestMatch.matchScore) {
        bestMatch = {
          matchedName: product.name,
          matchScore: score,
        };
      }
    }
  }

  if (bestMatch.matchScore < 0.68) {
    return { matchScore: bestMatch.matchScore };
  }

  return bestMatch;
}

export function matchCatalogProductNames<T extends { rawName: string }>(items: T[]): (T & { matchedName?: string; matchScore?: number })[] {
  return items.map((item) => {
    const match = matchCatalogProductName(item.rawName);
    if (!match.matchedName) {
      return item;
    }

    return {
      ...item,
      matchedName: match.matchedName,
      matchScore: match.matchScore,
    };
  });
}