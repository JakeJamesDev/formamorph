/**
 * Decides whether a finished model download loads. It reads the facts when the download ends, because the
 * player can pick another AI or load another model while the file still arrives.
 */
function createDownloadLoad() {
  let wanted = true; // something uses the engine; an older renderer never says otherwise
  const jobs = new Set();

  return {
    setEngineWanted(value) { wanted = value !== false; },
    /** Changes whether the running download of `fileName` loads when it ends. */
    setLoads(fileName, loads) {
      for (const job of jobs) if (job.fileName === fileName) job.loads = loads;
    },
    /** Runs `download`, then `load` with its path if that is still right. Resolves with the path. */
    async run({ fileName, autoLoad }, download, load) {
      const job = { fileName, loads: autoLoad };
      jobs.add(job);
      try {
        const finalPath = await download();
        if (job.loads && wanted) await load(finalPath);
        return finalPath;
      } finally {
        jobs.delete(job);
      }
    },
  };
}

module.exports = { createDownloadLoad };
