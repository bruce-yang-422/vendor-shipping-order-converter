(() => {
  function catalogStorage(databaseName) {
    async function useCatalog(mode, operation) {
      const database = await new Promise((resolve, reject) => {
        const request = globalThis.indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('catalog');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const transaction = database.transaction('catalog', mode);
          const request = operation(transaction.objectStore('catalog'));
          transaction.oncomplete = () => resolve(request.result);
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        database.close();
      }
    }

    return {
      load: () => useCatalog('readonly', store => store.get('active')),
      save: catalog => useCatalog('readwrite', store => store.put(catalog, 'active')),
      clear: () => useCatalog('readwrite', store => store.delete('active')),
    };
  }

  globalThis.PlatformOrders.catalogStorage = catalogStorage;
})();
