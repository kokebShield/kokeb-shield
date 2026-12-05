// OWNER: Elsa | TASK: B6
export function wipeLocalData(): void {
  window.localStorage.clear();
  window.sessionStorage.clear();
  try {
    indexedDB?.deleteDatabase?.('cycle_local_store');
  } catch {
    // Ignore delete errors if unavailable.
  }
  const list = indexedDB?.databases?.();
  if (list)
    void list
      .then((databases) => {
        databases.forEach((database) => {
          if (database.name) indexedDB.deleteDatabase(database.name);
        });
      })
      .catch(() => undefined);
}
