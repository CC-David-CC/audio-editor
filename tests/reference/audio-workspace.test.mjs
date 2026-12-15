import test from 'node:test';
import assert from 'node:assert/strict';
import {audioWorkspace} from '../../audio-workspace.mjs';

function fixture(guest) {
  let session = {public:{kind:guest ? 'anonymous' : 'registered'}};
  const ctl = new AbortController();
  const files = {valid:()=>true, owner:'one', storage:guest?'temporary':undefined};
  const bad = () => assert.fail('cross-session storage path');
  const host = {
    w:{}, signal:ctl.signal, session:()=>session,
    storage:{
      signedInSubject:guest ? bad : ()=>files.owner,
      workspaceOwner:guest ? ()=>files.owner : bad,
      workspaceMirrorContext:guest ? async()=>files : bad,
      mirrorFileContext:guest ? bad : async()=>files
    }
  };
  return {host,files,ctl,switchSession(){session={...session}}};
}
for (const guest of [true,false]) {
  const mode = guest ? 'temporary' : 'mirror';
  test(mode+' chooses the correct files and reports persistence',async()=>{
    const {host,files}=fixture(guest);
    const workspace=audioWorkspace(host);
    assert.equal(workspace.storage,mode);
    assert.equal(await workspace.context(),files);
    assert.equal(workspace.saved('/a.wav').includes('server'),!guest);
    assert.equal(workspace.saved('/a.wav').includes('Download'),guest);
    assert.ok(workspace.saved('/a.wav').includes('/a.wav'));
  });
  test(mode+' rejects stale contexts and disposed windows',async()=>{
    const {host,files,ctl}=fixture(guest);
    const workspace=audioWorkspace(host);
    files.storage=guest?'mirror':'temporary';
    await assert.rejects(workspace.context(),/unavailable/);
    files.storage=mode;
    ctl.abort();
    await assert.rejects(workspace.context(),/session changed/);
  });
  test(mode+' rejects a session change during file lookup',async()=>{
    const {host,switchSession}=fixture(guest);
    const pending=audioWorkspace(host).context();
    switchSession();
    await assert.rejects(pending,/unavailable/);
  });
  test(mode+' rejects a launch from another owner or storage kind',()=>{
    const {host}=fixture(guest);
    host.w.launchContext={owner:'two',storage:mode};
    assert.throws(()=>audioWorkspace(host),/current session/);
    host.w.launchContext={owner:'one',storage:guest?'mirror':'temporary'};
    assert.throws(()=>audioWorkspace(host),/current session/);
  });
}
