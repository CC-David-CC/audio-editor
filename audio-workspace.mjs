// Bind file actions to the session that mounted this editor, including across awaits.
export function audioWorkspace(host) {
  const session = host.session();
  const temporary = session?.public.kind === 'anonymous';
  const storage = temporary ? 'temporary' : 'mirror';
  const subject = () => temporary ? host.storage.workspaceOwner() : host.storage.signedInSubject();
  const owner = subject();
  const launch = host.w.launchContext;
  if (!owner || (launch && (launch.owner !== owner || launch.storage !== storage))) {
    throw Error('Open Audio Editor again from your current session.');
  }
  const valid = () => !host.signal.aborted && host.session() === session && owner === subject();
  async function context() {
    if (!valid()) throw Error('The session changed. Reopen Audio Editor.');
    const files = temporary ? await host.storage.workspaceMirrorContext() : await host.storage.mirrorFileContext();
    if (!valid() || !files.valid() || files.owner !== owner || (files.storage ?? 'mirror') !== storage) {
      throw Error('Audio files are unavailable in this session.');
    }
    return files;
  }
  const label = temporary ? 'temporary files' : 'My files';
  function saved(path) {
    return temporary ? 'Saved to temporary files. Download before ending this session. ' + path
      : 'Saved on this device. Syncing with the server. ' + path;
  }
  return {owner, storage, valid, context, label, saved};
}
