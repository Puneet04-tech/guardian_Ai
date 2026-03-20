(async () => {
  try {
    console.log('Attempting to import server/autofix.ts');
    await import('../server/autofix.ts');
    console.log('Import succeeded');
  } catch (e) {
    console.error('Import failed:', e && e.stack ? e.stack : e);
  }
})();