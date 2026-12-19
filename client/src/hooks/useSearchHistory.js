import { useCallback, useEffect, useState } from "react";

const MAX_ITEMS = 8;

function read(key) {
  try {
    const items = JSON.parse(localStorage.getItem(key));
    return Array.isArray(items)
      ? items.filter((item) => typeof item === "string").slice(0, MAX_ITEMS)
      : [];
  } catch {
    return [];
  }
}

function write(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Storage can be full or blocked; the history then lasts until reload.
  }
}

// The user's recent searches, newest first, kept in this browser only.
// Each account (and guests) has its own list, so people sharing a browser
// do not see each other's searches.
export function useSearchHistory(userId) {
  const key = `threadline.searchHistory.${userId ?? "guest"}`;
  const [items, setItems] = useState(() => read(key));

  useEffect(() => {
    setItems(read(key));
  }, [key]);

  const update = useCallback(
    (change) => {
      setItems((current) => {
        const next = change(current);
        write(key, next);
        return next;
      });
    },
    [key]
  );

  const add = useCallback(
    (text) => {
      const term = text.trim();
      if (!term) return;
      update((current) =>
        [
          term,
          ...current.filter(
            (item) => item.toLowerCase() !== term.toLowerCase()
          ),
        ].slice(0, MAX_ITEMS)
      );
    },
    [update]
  );

  const remove = useCallback(
    (term) => update((current) => current.filter((item) => item !== term)),
    [update]
  );

  const clear = useCallback(() => update(() => []), [update]);

  return { items, add, remove, clear };
}
