// Drive the rendered blendshapes with the same voice sampler used during playback.
// No audio, network API calls, camera access or changes to saved portraits.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, portraits } from "../src/person-params.ts";

const bear=(...args)=>execFileSync("browserbear",[...args,"--profile","agent"],{encoding:"utf8",timeout:90000}).trim();
const port=process.argv[2]||"47430";
const base=port==="prod"?"https://secret-bass-765.convex.site":"http://127.0.0.1:"+Number(port);
async function verify(looks){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  for(let i=0;i<150&&!window.__personReal?.ready;i++)await wait(60);
  if(!window.__personReal?.ready)throw Error("Renderer unavailable");
  const scene=window.broski;
  scene.debugFreeze=scene.debugStill=scene.blinkHold=true;
  let maxJaw=0,maxSeal=0,minVowel=1,views=0;
  async function frame(dt=.15){
    scene.debugAdvance(dt);
    return new Promise(resolve=>{
      scene.onClipFrame=()=>{
        scene.onClipFrame=null;
        resolve(window.__realExpr[0]);
      };
    });
  }
  scene.setFeeling("startled");
  scene.setAssist("speaking");
  let amplitude=1;
  const sample=()=>amplitude;
  scene.setVoiceSource(sample);
  for (const [name,look] of Object.entries(looks)){
    const previous=scene.personStats().builds;
    scene.setPerson(look);
    for(let k=0;k<50&&scene.personStats().builds===previous;k++)await wait(30);
    if(scene.personStats().builds===previous)throw Error("Look failed to load "+name);
    for (const [crop,yaw] of [["full",0],["face",.53],["eyes",-.55],["mouth",.2]]){
      scene.focus(crop);
      scene.setCamera(yaw,.02,crop==="full"?4:3);
      sample.lips={jaw:1,round:0,stretch:.25,press:0};
      amplitude=1;
      const vowel=await frame();
      minVowel=Math.min(minVowel,vowel);
      maxJaw=Math.max(maxJaw,vowel);
      sample.lips={jaw:.8,round:0,stretch:0,press:1};
      const seal=await frame(.05);
      sample.lips=undefined;
      amplitude=0;
      const gap=await frame(.05);
      maxSeal=Math.max(maxSeal,seal,gap);
      views++;
    }
  }
  scene.setVoiceSource(null);
  scene.setFeeling("calm");
  let previewPeak=0,previewMin=1;
  for(let i=0;i<42;i++){
    const jaw=await frame(.1);
    previewPeak=Math.max(previewPeak,jaw);
    previewMin=Math.min(previewMin,jaw);
  }
  return {views,minVowel,maxJaw,maxSeal,previewPeak,previewMin,gl:scene.canvas.getContext("webgl2").getError()};
}
const id=bear("open",base+"/?style=person","--id");
try{
  const looks=Object.fromEntries(Object.entries(portraits).map(([name,look])=>[name,{...defaultPerson(),...look}]));
  const result=JSON.parse(bear("eval",id,"("+verify+")("+JSON.stringify(looks)+")"));
  console.log(result);
  assert.equal(result.views,4*Object.keys(looks).length);
  assert.ok(result.minVowel>.45 && result.maxJaw<.6 && result.maxSeal<.03);
  assert.ok(result.previewPeak>.16 && result.previewPeak<.6 && result.previewMin<.03);
  assert.equal(result.gl,0);
  console.log("All starting looks and crops passed the jaw, lip closure and quiet gap checks");
}finally{bear("close",id);}
