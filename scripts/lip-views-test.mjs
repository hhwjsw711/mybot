// BrowserBear on a local build only. Restore any previously saved portraits.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { decodePerson } from "../src/person-params.ts";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], {encoding:"utf8"}).trim();
const url = "http://127.0.0.1:" + Number(process.argv[2] || 48558);
const shape = {mouthWidth:49, lips:2, upperLip:16, lowerLip:79, cupidBow:91, lipDepth:75, mouthCorners:65, lipCoverage:62, lipGloss:86};

async function verify(width, shape) {
  const frame = document.createElement("iframe");
  frame.width = width; frame.height = 844;
  document.body.replaceChildren(frame);
  const wait = ms => new Promise(r => setTimeout(r,ms));
  const saved = ["broski-person","broski-person-slots","broski-style"].map(k=>[k,localStorage.getItem(k)]);
  const check = (ok,msg) => { if (!ok) throw Error(width+" / "+msg); };
  try {
    await new Promise(r=>{frame.onload=r;frame.src="/?style=person";});
    const w=frame.contentWindow, q=s=>w.document.querySelector(s);
    for (let i=0;i<100 && !w.__personReal?.ready;i++) await wait(60);
    const b=w.broski, ui=w.broskiPerson;
    check(b.realActive(),"portrait ready");
    ui.open();ui.tab("mouth");
    await wait(450);
    const coverage=q("[data-key=lipCoverage] input");
    const gloss=q("[data-key=lipGloss] input");
    const color=i=>q('[data-key=lipColor] [data-v="'+i+'"]');
    color(0).click();
    check(coverage.disabled && !gloss.disabled, "bare lips keep gloss");
    const scroll=q(".panel-scroll");
    scroll.scrollTop+=color(11).getBoundingClientRect().top-scroll.getBoundingClientRect().top-75;
    const top=scroll.scrollTop;
    color(11).click();
    check(!coverage.disabled && scroll.scrollTop===top, "shade keeps editing position");
    check(q("[data-key=lipColor] output").textContent==="Petal", "shade name");
    for(const [k,v] of Object.entries(shape)){
      const control=q('[data-key="'+k+'"] input');
      control.value=v;
      for (const name of ["input","change"]) control.dispatchEvent(new w.Event(name));
    }
    color(0).click();
    color(11).click();
    check(coverage.value==="62" && gloss.value==="86" && !coverage.disabled, "finish retained");
    const link=ui.link();
    const angles=q(".pc-angles");
    scroll.scrollTop+=angles.getBoundingClientRect().top-scroll.getBoundingClientRect().top-30;
    for (const view of ["detail","left","right","front"]) {
      const button=q('[data-angle="'+view+'"]'), rect=button.getBoundingClientRect();
      check(button.contains(w.document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),view+" reachable");
      button.click();await wait(600);
      const cam=b.cameraNow();
      check(button.ariaPressed==="true" && b.focusId==="mouth" && b.mouthView===view,view);
      check(Math.abs(cam.yaw-({left:-1.12,right:1.12}[view]??0))<.05,view+" yaw");
      check(!b.gl.getError() && ui.link()===link,view+" unchanged look");
    }
    q('[data-angle="front"]').click();
    check(b.focusId==="full" && !q(".pc-angles .on"),"repeat release");
    q('[data-op=save][data-slot="0"]').click();
    ui.set({upperLip:99,lowerLip:1,lipColor:0,lipCoverage:15,lipGloss:0});
    q('[data-op=load][data-slot="0"]').click();
    check(ui.link()===link,"slot restored");
    q(".pc-preview").click(); await wait(350);
    check(q(".pc-preview").ariaPressed==="true" && ui.link()===link,"speech preview");
    return link;
  } finally {
    frame.remove();
    for(const [k,v] of saved) if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);
  }
}
for(const width of [390,1280]){
  const tab=bear("open",url+"/visi-license.txt","--id");
  try {
    const link=bear("eval",tab,"("+verify+")("+width+","+JSON.stringify(shape)+")");
    const decoded=decodePerson(new URLSearchParams(new URL(link).hash.slice(1)).get("p"));
    assert.equal(decoded.lipColor,11);
    for(const [k,v] of Object.entries(shape)) assert.equal(decoded[k],v);
    console.log(width,"four mouth views, release, speech, slot and share link passed");
  } finally { bear("close",tab); }
}
