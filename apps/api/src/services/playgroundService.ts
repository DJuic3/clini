import { env } from '../config/env';

export type PlaygroundSource = {
  title: string;
  url: string;
  snippet: string;
};

export type PlaygroundSearchResult = {
  query: string;
  answer: string;
  sources: PlaygroundSource[];
  provider: string;
};

type RawHit = PlaygroundSource & { score?: number };

const USER_AGENT = 'CliniVoiceAI-Playground/1.0 (+https://clinivoice.local)';

/** Titles/snippets that are clearly movies, TV, music, games, etc. */
const ENTERTAINMENT_PATTERNS: RegExp[] = [
  /\b\(?\d{4}\)?\s*film\b/i,
  /\b\(?\d{4}\)?\s*movie\b/i,
  /\b(?:comedy|horror|action|thriller|drama|romantic|animated)\s+(?:film|movie|series)\b/i,
  /\b(?:film|movie)\s+(?:directed|produced|starring|about)\b/i,
  /\bamerican (?:comedy|horror|drama|action).*(?:film|movie)\b/i,
  /\btelevision (?:series|show|programme|program)\b/i,
  /\btv series\b/i,
  /\btv show\b/i,
  /\bminiseries\b/i,
  /\bsitcom\b/i,
  /\bsoap opera\b/i,
  /\breality (tv|show|series)\b/i,
  /\banimated (series|film|movie|show)\b/i,
  /\banime\b/i,
  /\bmanga\b/i,
  /\bcomic book\b/i,
  /\bvideo game\b/i,
  /\bvideo games\b/i,
  /\bboard game\b/i,
  /\bstarring\b/i,
  /\bdirectorial debut\b/i,
  /\bdirected by\b/i,
  /\bbox office\b/i,
  /\bsoundtrack\b/i,
  /\bsong by\b/i,
  /\bstudio album\b/i,
  /\bdiscography\b/i,
  /\bpodcast\b/i,
  /\bfictional character\b/i,
  /\bentertainment\b/i,
  /\bcinema\b/i,
  /\bact(?:or|ress)\b/i,
  /\bnetflix\b/i,
  /\bhulu\b/i,
  /\bdisney\+?\b/i,
  /\bimdb\b/i,
  /\brotten tomatoes\b/i,
];

const ENTERTAINMENT_URL_HINTS = [
  'imdb.com',
  'rottentomatoes.com',
  'metacritic.com',
  'fandom.com',
  'tvtropes.org',
  'allmusic.com',
  'spotify.com',
  'youtube.com/watch',
  'netflix.com',
];

function isEntertainmentHit(hit: Pick<RawHit, 'title' | 'url' | 'snippet'>) {
  const haystack = `${hit.title} ${hit.snippet}`.toLowerCase();
  const url = hit.url.toLowerCase();

  if (ENTERTAINMENT_URL_HINTS.some((hint) => url.includes(hint))) {
    return true;
  }

  // Wikipedia disambiguation-style titles: "Cabin Fever (2002 film)"
  if (/\((?:film|movie|tv|television|series|song|album|video game|novel|comic)[^)]*\)/i.test(hit.title)) {
    return true;
  }

  return ENTERTAINMENT_PATTERNS.some((pattern) => pattern.test(haystack));
}

function cleanText(value: unknown, max = 600) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function synthesizeAnswer(query: string, hits: RawHit[]) {
  if (hits.length === 0) {
    return (
      `I could not find a clear answer for “${query}”. ` +
      'Try different wording, or check your connection and search again.'
    );
  }

  const parts = hits
    .slice(0, 3)
    .map((hit) => hit.snippet || hit.title)
    .map((text) => cleanText(text, 500))
    .filter(Boolean);

  // Prefer a single continuous answer; join extras as follow-on sentences.
  return parts.join(' ');
}

async function searchTavily(query: string): Promise<RawHit[] | null> {
  const apiKey = env.playground.tavilyApiKey;
  if (!apiKey) return null;

  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      include_answer: true,
      max_results: 6,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed (${response.status})`);
  }

  const data = (await response.json()) as {
    answer?: string;
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  const hits = (data.results || [])
    .map((row) => ({
      title: cleanText(row.title, 140) || 'Web result',
      url: String(row.url || ''),
      snippet: cleanText(row.content, 420),
    }))
    .filter((row) => row.url && row.snippet);

  if (data.answer) {
    hits.unshift({
      title: 'Summary',
      url: hits[0]?.url || 'https://tavily.com',
      snippet: cleanText(data.answer, 800),
    });
  }

  return hits;
}

async function searchBrave(query: string): Promise<RawHit[] | null> {
  const apiKey = env.playground.braveApiKey;
  if (!apiKey) return null;

  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', '6');

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'X-Subscription-Token': apiKey,
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`Brave search failed (${response.status})`);
  }

  const data = (await response.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
  };

  return (data.web?.results || [])
    .map((row) => ({
      title: cleanText(row.title, 140) || 'Web result',
      url: String(row.url || ''),
      snippet: cleanText(row.description, 420),
    }))
    .filter((row) => row.url && row.snippet);
}

async function searchDuckDuckGo(query: string): Promise<RawHit[]> {
  const url = new URL('https://api.duckduckgo.com/');
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('no_html', '1');
  url.searchParams.set('skip_disambig', '1');

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return [];

  const data = (await response.json()) as {
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    Answer?: string;
    RelatedTopics?: Array<
      | { Text?: string; FirstURL?: string }
      | { Topics?: Array<{ Text?: string; FirstURL?: string }> }
    >;
  };

  const hits: RawHit[] = [];
  const abstract = cleanText(data.AbstractText, 700);
  if (abstract) {
    hits.push({
      title: cleanText(data.Heading, 140) || query,
      url: String(data.AbstractURL || 'https://duckduckgo.com'),
      snippet: abstract,
      score: 3,
    });
  }

  const answer = cleanText(data.Answer, 500);
  if (answer) {
    hits.push({
      title: 'Quick answer',
      url: 'https://duckduckgo.com',
      snippet: answer,
      score: 2,
    });
  }

  const topics = (data.RelatedTopics || []).flatMap((item) => {
    if ('Topics' in item && Array.isArray(item.Topics)) return item.Topics;
    return [item as { Text?: string; FirstURL?: string }];
  });

  for (const topic of topics.slice(0, 5)) {
    const snippet = cleanText(topic.Text, 320);
    const link = String(topic.FirstURL || '');
    if (!snippet || !link) continue;
    hits.push({
      title: snippet.split(' - ')[0]?.slice(0, 120) || 'Related',
      url: link,
      snippet,
      score: 1,
    });
  }

  return hits;
}

async function searchWikipedia(query: string): Promise<RawHit[]> {
  const searchUrl = new URL('https://en.wikipedia.org/w/api.php');
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('list', 'search');
  searchUrl.searchParams.set('srsearch', query);
  searchUrl.searchParams.set('srlimit', '5');
  searchUrl.searchParams.set('format', 'json');
  searchUrl.searchParams.set('origin', '*');

  const searchResponse = await fetch(searchUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!searchResponse.ok) return [];

  const searchData = (await searchResponse.json()) as {
    query?: { search?: Array<{ title?: string; snippet?: string }> };
  };
  const pages = (searchData.query?.search || []).filter((page) => {
    const title = cleanText(page.title, 140);
    const snippet = cleanText(page.snippet, 360);
    return title && !isEntertainmentHit({ title, url: '', snippet });
  });
  if (pages.length === 0) return [];

  const hits: RawHit[] = [];
  for (const page of pages.slice(0, 6)) {
    const title = cleanText(page.title, 140);
    if (!title) continue;

    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      title.replace(/ /g, '_'),
    )}`;
    try {
      const summaryResponse = await fetch(summaryUrl, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!summaryResponse.ok) {
        const candidate = {
          title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
          snippet: cleanText(page.snippet, 360),
          score: 2,
        };
        if (!isEntertainmentHit(candidate)) hits.push(candidate);
        continue;
      }
      const summary = (await summaryResponse.json()) as {
        title?: string;
        extract?: string;
        description?: string;
        type?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      const candidate = {
        title: cleanText(summary.title || title, 140),
        url:
          summary.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        snippet: cleanText(
          [summary.description, summary.extract || page.snippet]
            .filter(Boolean)
            .join('. '),
          500,
        ),
        score: 3,
      };
      if (!isEntertainmentHit(candidate)) hits.push(candidate);
    } catch {
      const candidate = {
        title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        snippet: cleanText(page.snippet, 360),
        score: 1,
      };
      if (!isEntertainmentHit(candidate)) hits.push(candidate);
    }
  }

  return hits.filter((hit) => hit.snippet);
}

function dedupeHits(hits: RawHit[]) {
  const seen = new Set<string>();
  const ordered = [...hits]
    .filter((hit) => !isEntertainmentHit(hit))
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  const unique: RawHit[] = [];
  for (const hit of ordered) {
    const key = hit.url.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(hit);
    if (unique.length >= 6) break;
  }
  return unique;
}

export async function searchPlayground(query: string): Promise<PlaygroundSearchResult> {
  const q = query.trim();
  if (!q) {
    throw new Error('Search query is required');
  }

  // Prefer configured search providers when available.
  try {
    const tavily = await searchTavily(q);
    if (tavily && tavily.length > 0) {
      const sources = dedupeHits(tavily).map(({ title, url, snippet }) => ({
        title,
        url,
        snippet,
      }));
      return {
        query: q,
        answer: synthesizeAnswer(q, sources),
        sources,
        provider: 'tavily',
      };
    }
  } catch (err) {
    console.warn('Playground Tavily search failed:', err);
  }

  try {
    const brave = await searchBrave(q);
    if (brave && brave.length > 0) {
      const sources = dedupeHits(brave).map(({ title, url, snippet }) => ({
        title,
        url,
        snippet,
      }));
      return {
        query: q,
        answer: synthesizeAnswer(q, sources),
        sources,
        provider: 'brave',
      };
    }
  } catch (err) {
    console.warn('Playground Brave search failed:', err);
  }

  const [wiki, ddg] = await Promise.all([
    searchWikipedia(q).catch((err) => {
      console.warn('Playground Wikipedia search failed:', err);
      return [] as RawHit[];
    }),
    searchDuckDuckGo(q).catch((err) => {
      console.warn('Playground DuckDuckGo search failed:', err);
      return [] as RawHit[];
    }),
  ]);

  const sources = dedupeHits([...wiki, ...ddg]).map(({ title, url, snippet }) => ({
    title,
    url,
    snippet,
  }));

  return {
    query: q,
    answer: synthesizeAnswer(q, sources),
    sources,
    provider: 'wikipedia+duckduckgo',
  };
}
