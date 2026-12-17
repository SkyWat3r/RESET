const endpoint = 'https://fr.wikipedia.org/w/api.php';
export async function research(store, query, signal) {
  const cached = store.db.prepare('SELECT * FROM research_cache WHERE query=?').get(query);
  if (cached && Date.now() - cached.fetched_at < 7 * 86400000) {
    const ids = JSON.parse(cached.ids);
    return ids
      .map((id) => store.db.prepare('SELECT * FROM sources WHERE id=?').get(id))
      .filter(Boolean);
  }
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: '2',
    gsrnamespace: '0',
    prop: 'extracts|info',
    inprop: 'url',
    explaintext: '1',
    exintro: '1',
    exchars: '1200',
    format: 'json',
    formatversion: '2',
  });
  const response = await fetch(url, {
    headers: { 'User-Agent': 'RESETLocalLab/0.1 (local personal research prototype)' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!response.ok) throw Error(`Recherche Wikipédia : HTTP ${response.status}`);
  const data = await response.json();
  if (data.error) throw Error(`Recherche Wikipédia : ${data.error.info}`);
  const sources = (data.query?.pages || [])
    .filter((page) => page.extract?.length > 80)
    .map((page) =>
      store.saveSource({
        url: `https://fr.wikipedia.org/?curid=${page.pageid}`,
        title: page.title,
        excerpt: page.extract.slice(0, 1200),
        query,
        license: 'Wikipédia — CC BY-SA ; auteurs et historique accessibles sur la page.',
      }),
    );
  store.db
    .prepare(
      'INSERT INTO research_cache VALUES(?,?,?) ON CONFLICT(query) DO UPDATE SET ids=excluded.ids,fetched_at=excluded.fetched_at',
    )
    .run(query, JSON.stringify(sources.map((source) => source.id)), Date.now());
  return sources;
}
