import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {requireSelection,recheckAudio} from '../../audio-binding.mjs';

// Run the actual mounted handler without an iframe or an audio device.
const source=readFileSync(new URL('../../index.mjs',import.meta.url),'utf8');
const handler=source.slice(source.indexOf('async function addTrackFromFiles('),source.indexOf('async function folder('));

for(const storage of ['mirror','temporary']){
  for(const change of ['none','read','decode','session']){
    test(storage+' MultiTrack selection and replacement during '+change,async()=>{
      const guest=storage==='temporary',path='/Music/test.wav',sha256='1'.repeat(64);
      const revision=()=>({path,version:guest?sha256:crypto.randomUUID(),
        ...(guest&&{acceptedRevision:crypto.randomUUID()+'.1'})});
      const picked=revision(),other=revision();
      let active=true,current=picked,adds=0,decoded=false;
      const valid=()=>active, messages=[];
      const context={valid,path:p=>p,files:{
        read:async p=>{
          assert.equal(p,path);
          if(change==='read')current=other;
          return {...current,sha256,data:new Uint8Array([1])};
        },
        stat:async()=>current
      }};
      const environment={requireSelection,recheckAudio,storage,valid,mirrorFileContext:async()=>context,
        host:{signal:new AbortController().signal,storage:{pickFile:async o=>o.withRevision?picked:path}},
        effectActive:()=>false,microphoneActive:()=>false,busy:false,opening:false,trackImport:false,
        lifecycle:{changed(){}},state:{edits:1},workspace:{label:'Files'},tell:s=>messages.push(s),
        app:{engine:{wavesurfer:{backend:{ac:{sampleRate:44100}}}},
          multitrack:{IsOn:()=>true,AddFilesAuto:()=>{adds++;return true;}}},
        frame:{contentWindow:{File}},wavSampleRate:()=>44100,
        OfflineAudioContext:class {async decodeAudioData(){
          decoded=true;
          if(change==='decode')current=other;
          if(change==='session')active=false;
          return {numberOfChannels:1};
        }}};
      await runInNewContext('('+handler+')()',environment);
      assert.equal(adds,change==='none'?1:0,messages.join('\n'));
      assert.equal(decoded,change!=='read');
      if(['read','decode'].includes(change))assert.match(messages.at(-1),/changed/);
    });
  }
}
