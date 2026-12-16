import assert from 'node:assert/strict';
import test from 'node:test';
import {audioDestination, audioIdentity, requireSelection, recheckAudio, writeAudio} from '../../audio-binding.mjs';

const path = '/Music/session.wav', digest = 'a'.repeat(64);
const signal = new AbortController().signal;
test('a leaf uses the current folder, and an absolute path remains explicit', () => {
  const context = {path:v=>v,name:v=>v};
  assert.equal(audioDestination(context,'take.wav',path),'/Music/take.wav');
  assert.equal(audioDestination(context,'take.wav','/out.wav'),'/take.wav');
  assert.equal(audioDestination(context,'/Audio/take.wav',path),'/Audio/take.wav');
  for (const input of ['', '../name.wav','new/name.wav','/']) {
    assert.throws(()=>audioDestination(context,input,path));
  }
});
for (const storage of ['temporary','mirror']) {
  const guest = storage === 'temporary';
  const revision = () => ({sha256:digest,version:guest?digest:crypto.randomUUID(),
    ...(guest && {acceptedRevision:crypto.randomUUID()+'.1'})});
  const old = revision(), replacement = revision(), identity = audioIdentity(storage,old);
  const launch = {sha256:digest,...(guest?{acceptedRevision:old.acceptedRevision}:{mirrorVersion:old.version})};
  test(storage+' rejects same-byte replacement before and during decode', async () => {
    assert.deepEqual(requireSelection(storage,old,null,launch),identity);
    assert.throws(()=>requireSelection(storage,old,null,{sha256:digest}));
    assert.throws(()=>requireSelection(storage,old,null,{...launch,sha256:'b'.repeat(64)}));
    assert.throws(()=>requireSelection(storage,replacement,null,launch));
    assert.throws(()=>requireSelection(storage,replacement,identity,null));
    assert.throws(()=>requireSelection(storage,{...old,status:'conflict'},identity,null));
    const files = {stat:async()=>replacement};
    await assert.rejects(recheckAudio({files,valid:()=>true},path,identity),/changed/);
  });
  test(storage+' pins the conditional write and declines a superseded receipt', async () => {
    const files = {
      async write(p,data,expected,options) {
        assert.equal(expected,old.version);
        assert.equal(options.previousRevision,old.acceptedRevision);
        assert.equal(options.signal,signal);
        return old;
      },
      async stat() {return replacement;}
    };
    const context = {files,storage,valid:()=>true};
    await assert.rejects(writeAudio(context,path,new Blob(),identity,signal),/changed/);
    files.stat = async()=>old;
    assert.equal(await writeAudio(context,path,new Blob(),identity,signal),old);
    files.write = async()=>assert.fail('write after session ended');
    await assert.rejects(writeAudio(context,path,null,identity,AbortSignal.abort()),{name:'AbortError'});
    await assert.rejects(writeAudio({...context,valid:()=>false},path,null,identity,signal),/Reopen/);
  });
}
