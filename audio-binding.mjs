// Temporary mirrors use a digest as version. A replacement with identical
// bytes still has a different accepted revision. Account mirrors use a local
// version UUID and enforce it at commit, independently of server sync.
export function audioIdentity(storage, file) {
  if (!file?.version || file.status === 'conflict' ||
      (storage === 'temporary' && !file.acceptedRevision)) {
    throw Error('Refresh Files and select the current audio file.');
  }
  return storage === 'temporary'
    ? {version:file.version, acceptedRevision:file.acceptedRevision}
    : {version:file.version};
}

export function matchesAudio(file, identity) {
  return !!identity && file?.status !== 'conflict' && file?.version === identity.version &&
    file?.acceptedRevision === identity.acceptedRevision;
}

export function requireSelection(storage, file, selection, launch) {
  const identity = audioIdentity(storage, file);
  const expected = launch ? {
    version:storage === 'temporary' ? launch.sha256 : launch.mirrorVersion,
    acceptedRevision:launch.acceptedRevision
  } : selection;
  if ((launch && (!file.sha256 || file.sha256 !== launch.sha256)) ||
      (expected && !matchesAudio(identity, expected))) {
    throw Error('The selected audio file changed. Select it again in Files.');
  }
  return identity;
}

export async function recheckAudio(context, path, identity) {
  if (!context.valid() || !matchesAudio(await context.files.stat(path), identity) || !context.valid()) {
    throw Error('The audio file changed. Reopen it or save a copy.');
  }
}

export async function writeAudio(context, path, data, previous, signal) {
  signal.throwIfAborted();
  if (!context.valid()) throw Error('Reopen Audio Editor.');
  const options = {signal};
  if (previous?.acceptedRevision) options.previousRevision = previous.acceptedRevision;
  const result = await context.files.write(path, data, previous?.version ?? null, options);
  signal.throwIfAborted();
  const identity = audioIdentity(context.storage, result);
  await recheckAudio(context, path, identity);
  return result;
}

export function audioDestination(context, value, current) {
  if (!value || value.endsWith('/') || (!value.startsWith('/') && value.includes('/'))) {
    throw Error('Choose a filename or an absolute file path.');
  }
  const folder = current.slice(0, current.lastIndexOf('/') + 1);
  return context.path(value.startsWith('/') ? value : folder + context.name(value));
}
