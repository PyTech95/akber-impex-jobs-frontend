import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

// Site-wide data loaded once: contact details, content, departments, numbers.
const SiteContext = createContext(null);

const EMPTY = {
  settings: { visa_steps: [], faqs: [] },
  departments: [],
  stats: { jobs: 0, profiles: 0, placed: 0, departments: 0 },
};

export function SiteProvider({ children }) {
  const [data, setData] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    return api
      .get('/api/public/site')
      .then((result) => {
        setData(result);
        setFailed(false);
      })
      .catch(() => setFailed(true))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo(() => {
    const byId = Object.fromEntries(data.departments.map((d) => [d.id, d]));
    return { ...data, ready, failed, reload, department: (id) => byId[id] || null };
  }, [data, ready, failed, reload]);

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
