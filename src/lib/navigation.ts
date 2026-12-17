import { useState, useEffect } from 'react';
export const href = (path: string) => `#/${path}`;
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function useLocation() {
  const [path, setPath] = useState(window.location.hash.slice(2) || 'civilisation');
  useEffect(() => {
    const listener = () => {
      setPath(window.location.hash.slice(2) || 'civilisation');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, []);
  return path;
}
