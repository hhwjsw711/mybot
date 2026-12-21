// node scripts/v62-test.mjs http://127.0.0.1:47430/
// BrowserBear renders the built app. All capture and gateway traffic stays in this fixture.
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { wav } from "../src/conversation.ts";
const run = promisify(execFile);
const base = new URL(process.argv[2] || "http://127.0.0.1:47430/");
if(!["localhost","127.0.0.1"].includes(base.hostname)) throw Error("Local preview only");
const out=resolve(process.env.SHOTS || "../broski-3d-site-shots/people-voice");
await mkdir(out,{recursive:true});
const bear = async (...args) => (await run("browserbear",[...args,"--profile","agent"],{timeout:30000})).stdout.trim();
function setup() {
  const args=new URLSearchParams(location.search);
  if(args.has("phone")) Object.defineProperty(navigator,"userAgent",{value:"iPhone Safari"});
  window.el=id=>document.getElementById(id);
  window.hit=id=>el(id).click();
  window.box=id=>el(id).getBoundingClientRect();
  window.errors=[]; window.streams=[]; window.chats=[]; window.clips=[]; window.sr=0; window.replies=0;
  window.info=()=>el("livebar").dataset.vstate;
  addEventListener("error",e=>errors.push(e.message));
  addEventListener("unhandledrejection",e=>errors.push(String(e.reason)));
  window.SpeechRecognition=window.webkitSpeechRecognition=class {
    start(){sr++;this.onstart?.();}
    stop(){} abort(){}
  };
  Object.defineProperty(window,"speechSynthesis",{value:{
    speak(u){u.onstart?.();setTimeout(()=>u.onend?.(),450);},cancel(){},getVoices(){return [];}
  }});
  Object.defineProperty(navigator,"mediaDevices",{value:args.has("missing")?{}:{
    async getUserMedia(opts) {
      window.opts=opts.audio;
      if(window.rejectMic) throw new DOMException("failed",rejectMic);
      window.track={readyState:"live",enabled:true,stop(){this.readyState="ended";}};
      const source=[track];
      streams.push(track);
      return {getAudioTracks:()=>source,getTracks:()=>source};
    }
  }});
  const original=window.fetch;
  window.fetch=async (url,opt)=>{
    if(url==="/api/stt") {
      const clip=new DataView(opt.body);
      clips.push([clip.getUint32(24,true),clip.byteLength,opt.headers["Content-Type"]]);
      const text=window.transcript;
      if(window.holdSTT) await new Promise(r=>window.releaseSTT=r);
      await new Promise(r=>setTimeout(r,window.delay||80));
      return Response.json({text},{status:window.code||200});
    }
    if(url==="/api/chat"){
      chats.push(JSON.parse(opt.body).messages.at(-1).text);
      await new Promise(r=>setTimeout(r,window.think||260));
      const sources=chats.length===1 ? [
        {url:"javascript:alert(1)",title:"Invalid"},
        {url:"https://science.nasa.gov/mars/moons/",title:"Mars moons"},
        {url:"https://science.nasa.gov/mars/moons/",title:"Duplicate"},
        {url:"https://en.wikipedia.org/wiki/Mars",title:"Mars"},
        {url:"https://www.planetary.org/worlds/mars",title:"Mars facts"},
      ] : [];
      return Response.json({reply:"I can hear you.",feeling:"warm",sources});
    }
    if(url==="/api/tts") { replies++; window.spoken=JSON.parse(opt.body).text; }
    return original(url,opt);
  };
  addEventListener("DOMContentLoaded",()=>{
    // Freeze the silent fixture only for a screenshot, even on slow hosts.
    new MutationObserver(()=>{
      if(window.freezeSpeech && info()==="speaking") broskiLive.voice.pause();
    }).observe(el("livebar"),{attributes:true,attributeFilter:["data-vstate"]});
  });
  window.visible=on=>{
    Object.defineProperty(document,"hidden",{value:!on,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  };
  window.begin=(n=8,score=.96)=>{
    vad.onSpeechStart();
    frames(n,score);
  };
  window.frames=(n,score=.96)=>{
    for(let i=0;i<n;i++) vad.onFrameProcessed({isSpeech:score},new Float32Array(512).fill(.05));
    if(n>=7) vad.onSpeechRealStart();
  };
  window.finish=(text,seconds=1)=>{
    window.transcript=text;
    vad.onSpeechEnd(new Float32Array(seconds*16000));
  };
  window.say=text=>{begin();finish(text);};
  window.space=(target=document.body,options={},type="keydown")=>target.dispatchEvent(
    new KeyboardEvent(type,{key:" ",code:"Space",bubbles:true,cancelable:true,...options}));
}
async function createDetector(options) {
  if(window.noModel) throw Error("model");
  window.vad=options;
  let timer;
  return {
    async start(){
      await options.getStream();
      this.listening=true;
      clearInterval(timer);
      timer=setInterval(()=>options.onFrameProcessed({isSpeech:0},new Float32Array(512)),1100);
    },
    async pause(){this.listening=false;clearInterval(timer);},
    async destroy(){await this.pause();}
  };
}
const server=createServer(async (req,res)=>{
  try {
    const url=new URL(req.url,base);
    if(url.origin!==base.origin) return res.writeHead(400).end();
    const send=(type,body)=>res.writeHead(200,{"content-type":type}).end(body);
    if(url.pathname==="/suite")return send("text/html",'<body style="margin:0"><iframe id="app" style="display:block;border:0;transform-origin:top left"></iframe>');
    if(url.pathname.startsWith("/assets/detector-"))return send("text/javascript","export "+createDetector.toString());
    if(url.pathname==="/api/tts")return send("audio/wav",Buffer.from(wav(new Float32Array(24000))));
    if(url.pathname.startsWith("/api/"))return res.writeHead(404).end();
    const response=await fetch(url);
    if(url.pathname==="/")return send("text/html; charset=utf-8",(await response.text()).replace("<head>","<head><script>("+setup+")()</script>"));
    send(response.headers.get("content-type"),Buffer.from(await response.arrayBuffer()));
  }catch(e){res.writeHead(500).end(String(e));}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let passed=0,failed=0;
async function suite(phone){
  const tag=phone?"iphone":"desktop",id=await bear("open","http://127.0.0.1:"+server.address().port+"/suite","--id");
  const outer=expr=>bear("eval",id,expr);
  const js=expr=>outer("app.contentWindow.eval("+JSON.stringify(expr)+")");
  const act=async (expr,ms=0)=>{await js(expr+";void 0");if(ms)await sleep(ms);};
  const check=async (label,test)=>{
    const ok=await js("!!("+test+")")==="true";
    if(ok)passed++;else failed++;
    console.log(tag,ok?"PASS":"FAIL",label);
  };
  const until=async expr=>{
    for(let i=0;i<45;i++){if(await js("!!("+expr+")")==="true")return;await sleep(95);}
    throw Error(tag+" timeout "+expr+" "+await js("[window.errors,window.broskiLive?.voiceLog().slice(-8),window.info?.()]"));
  };
  const state=name=>until("info()==='"+name+"'");
  const size=JSON.parse(await outer("(()=>{const w="+(phone?390:1440)+",h="+(phone?844:900)+";const s=Math.min(1,innerWidth/w,innerHeight/h);app.width=w;app.height=h;app.style.transform='scale('+s+')';return [Math.round(w*s*devicePixelRatio),Math.round(h*s*devicePixelRatio)]})()"));
  async function load(extra="",keepSettings=false){
    const query="?style=person"+(phone?"&phone":"")+extra;
    if(!keepSettings) await outer("localStorage.clear()");
    await outer("app.src='/"+query+"'");
    await until("location.search==='"+query+"'&&window.broskiLive&&window.__personReal?.ready");
    await sleep(350);
  }
  async function shot(name) {
    const file=resolve(out,tag+"-"+name+".png");
    await bear("shot",id,file);
    await run("magick",[file,"-crop",size.join("x")+"+0+0","+repage",file]);
  }
  const tap=()=>bear("click",id,"--css","#livemic");
  try {
    await load();
    await check("compact Talk","el('livemic').innerText.trim()==='Talk' && box('livemic').width<=87 && box('livemic').width>=44");
    await check("Space leaves the mic off and the page free to scroll",
      "!el('talkspace').checked && !el('livemic').hasAttribute('aria-keyshortcuts') && space() && space(document.body,{},'keyup') && !streams.length && !broskiLive.earOn()");
    await shot("off");
    await tap();
    await until("window.vad&&!el('livemute').hidden");
    await state("listening");
    await check("one mic with audio constraints","streams.length===1&&!sr&&opts.autoGainControl&&opts.echoCancellation&&opts.noiseSuppression&&opts.channelCount===1&&vad.redemptionMs===800");
    await check("active button and mute accessible","el('livemic').innerText.trim()==='End'&&box('livemute').width>=44&&el('livemic').getAttribute('aria-pressed')==='true'");
    await shot("listening");
    await check("manual state previews locked during chat","[...document.querySelectorAll('#pane-state [data-state]')].every(b=>b.disabled)&&el('voicetest').disabled");
    await check("one visible End control","box('endchat').width===0&&box('livemic').width>=44");
    // The listening nod yields to gestures, including an automatic blink.
    // Start the first utterance at rest so the check always exercises the nod.
    await act("broski.blinkHold=true");
    await until("!broski.activeGestures().length");
    for(let i=1;i<=3;i++){
      await act("begin();window.holdSTT=window.freezeSpeech="+(i===1));
      await state("hearing-you");
      if(i===1){
        await act("broski.blinkHold=false");
        await shot("hearing");
        await check("People acknowledged real speech before STT","!clips.length && (matchMedia('(prefers-reduced-motion: reduce)').matches||Number.isFinite(broski.heardAt))");
      }
      await act("finish('Tell me about number "+i+"')");
      if(i===1){
        await state("thinking");
        await shot("thinking");
        await act("releaseSTT()");
        await state("speaking");
        await check("safe citations",`livesources.childElementCount===3 && [...livesources.children].every(a=>
          a.protocol==='https:' && a.rel.includes('noopener') && a.referrerPolicy==='no-referrer'
          && a.getBoundingClientRect().height>=44 && a.getBoundingClientRect().right<=innerWidth)`);
        await check("only the reply is spoken","spoken==='I can hear you.'");
        await shot("speaking");
        await act("window.freezeSpeech=false;broskiLive.voice.resume()");
      }
      await until("replies>="+i);
      await state("listening");
      await check("links follow the current answer "+i,"livesources.hidden==="+(i!==1));
      await check("spoken turn "+i,"streams.length===1&&sr===0&&chats.length==="+i+"&&replies==="+i+"&&clips.at(-1).join()==='16000,32044,audio/wav'");
    }
    await check("three automatic responses","broskiLive.voiceLog().filter(x=>x.includes('speaking > listening')).length===3");
    await act("say('I can hear you.')",310);
    await check("echo skipped","chats.length===3 && info()==='listening'");
    await act("begin(1);vad.onVADMisfire();begin(1);finish('noise',.1)");
    await check("noise and misfires skipped","clips.length===4 && info()==='listening'");
    await act("window.freezeSpeech=true;say('Please tell me about rivers')");
    await state("speaking");
    // Inject contiguous voiced frames in one task. CLI latency must not insert silence between them.
    await act("broskiLive.voice.resume();begin(4);window.brief=info()==='speaking'&&broskiLive.voice.playing;frames(7);window.stopped=info()==='hearing-you'&&!broskiLive.voice.playing");
    await check("brief sound leaves playback alone","brief");
    await check("barge-in stops playback","stopped");
    await act("finish('Tell me about lakes')");
    await state("speaking");
    await act("hit('livestop')");
    await state("listening");
    await check("interruption kept new words","chats.at(-1).includes('lakes')&&streams.length===1");
    await act("hit('livemute')");
    await state("muted");
    await shot("muted");
    await act("say('ignore muted audio')");
    await check("mute gates audio","!track.enabled && clips.length===6");
    await act("hit('livemute');visible(false)");
    await state("paused");
    await shot("paused");
    await act("visible(true)");
    await state("listening");
    await check("resumes same live mic","track.enabled&&streams.length===1");
    await act("say('be angry')");
    await state("speaking");
    await check("spoken command","el('livebar').dataset.cmd?.toLowerCase().includes('angry')&&chats.length===5");
    await act("hit('livestop')");
    await state("listening");
    await act("say('Switch to Baymax and wave')");
    await state("speaking");
    await check("spoken Baymax selection","broski.styleId==='baymax' && broski.activeGestures().includes('wave') && chats.length===5");
    await act("hit('livestop')");
    await state("listening");
    await act("say('Baymax, give me a fist bump')");
    await state("speaking");
    await check("spoken fist bump stays local","broski.activeGestures().includes('fistBump') && !broski.mouthOn && chats.length===5");
    await act("hit('livestop');hit('livekb');el('sayin').value='Tell me about trees';el('saybox').requestSubmit()");
    await state("speaking");
    await check("typed turn","chats.at(-1).includes('trees')");
    await act("hit('livemic')");
    await check("End releases track","track.readyState==='ended'&&info()==='idle'&&!sr");
    await act("hit('gear');hit('tab-settings');el('talkspace').closest('details').open=true",450);
    await act("el('talkspace').scrollIntoView({block:'center',behavior:'instant'})",150);
    await bear("click",id,"--css","#talkspace");
    await check("opting into Space only changes the preference",
      "el('talkspace').checked && el('livemic').getAttribute('aria-keyshortcuts')==='Space' && !broskiLive.earOn() && streams.length===1");
    await check("typing, controls, composition and modifier keys keep Space",
      "['sayin','bgseed','talkspace','lookbtn'].every(id=>space(el(id))) && ['shiftKey','ctrlKey','altKey','metaKey','isComposing'].every(k=>space(document.body,{[k]:true})) && !broskiLive.earOn() && !el('panel').inert");
    await act("space()");
    await state("listening");
    await check("holding and releasing Space leaves one conversation running",
      "!space(document.body,{repeat:true}) && space(document.body,{},'keyup') && el('panel').inert && streams.length===2 && track.readyState==='live' && broskiLive.earOn()");
    await act("space()");
    await check("a second Space closes Talk","track.readyState==='ended' && !broskiLive.earOn()");
    await act("space()");
    await state("listening");
    await act("window.delay=720;say('ignore after stopping');hit('livestop')",850);
    await check("stop discards a late transcript","info()==='listening'&&chats.length===6");
    await act("window.delay=1;window.code=502;say('failure')");
    await state("connection-lost");
    await shot("lost");
    await check("STT error allows typing","!el('saybox').hidden && track.readyState==='ended'");
    await act("window.rejectMic='NotAllowedError';hit('livemic')");
    await state("mic-blocked");
    await shot("blocked");
    await check("mic denied allows typing","!el('saybox').hidden");
    await act("window.rejectMic='NotFoundError';hit('livemic')");
    await state("no-microphone");
    await shot("missing");
    await act("window.rejectMic=null;window.code=200;hit('livemic')");
    await state("listening");
    await act("track.onended()");
    await state("tap-to-resume");
    await shot("resume");
    await act("window.noModel=true;hit('livemic')",260);
    await check("detector failure closes mic and keeps fallback","track.readyState==='ended'&&!el('livemic').hasAttribute('data-handsfree')&&!el('saybox').hidden");
    await check("no voice exceptions","errors.length===0");
    await load("&shortcut",true);
    await check("Space opt-in survives reload without starting Talk","el('talkspace').checked && !streams.length && !broskiLive.earOn()");
    await act("hit('talkspace')");
    await check("switching off immediately restores normal Space","space() && !el('livemic').hasAttribute('aria-keyshortcuts') && !broskiLive.earOn()");
    await load("&shortcutOff",true);
    await check("Space stays off after reload","!el('talkspace').checked && space() && !streams.length && !broskiLive.earOn()");
    await load("&missing");
    await tap();
    await check("browser fallback without getUserMedia","sr===1&&!streams.length");
    await load("&panel");
    await act("hit('wheelbtn')",450);
    await check("emotes stay clear of face",phone?"el('allfaces').hidden&&box('tray').height<190":"box('tray').width<380 && box('tray').left>innerWidth/2 && !el('allfaces').hidden");
    await shot("emotes");
    await check("another tray replaces Emote and a repeat closes it",`(()=>{
      hit("lookbtn");hit("actbtn");
      const replaced=el("tray").hidden && el("looktray").hidden && !el("acttray").hidden;
      hit("actbtn");
      return replaced && !document.body.dataset.pop && el("actbtn").getAttribute("aria-expanded")==="false";
    })()`);
    await act("hit('wheelbtn')");
    await act("hit('trayclose');hit('gear');hit('tab-look')",440);
    if(phone){
      await act("hit('morebtn')");
      await check("More dismisses an open panel without opening another menu","el('panel').inert && el('moremenu').hidden");
      await act("hit('morebtn');hit('gear');hit('tab-look')",400);
    }
    await shot("look");
    await check("Edit People direct","box('personedit').height>=44&&el('lookedit').innerText.trim()==='Edit People'");
    await check("all state previews yield to a manual mood",`[...document.querySelectorAll('#pane-state [data-state]')].every(b=>{
      b.click();if((broski.assist??'idle')!==b.dataset.state)return false;
      const mood=broski.selectedMood==="unsure"?"curious":"unsure";
      document.querySelector('#feelbtns [data-feeling='+mood+']').click();
      return !broski.assist&&broski.selectedMood===mood&&el('staterow').firstElementChild.getAttribute('aria-pressed')==='true';
    })`);
    await act("hit('tab-state');document.querySelector('#pane-state [data-state=speaking]').click();hit('tab-look');document.querySelector('#feelbtns [data-feeling=angry]').click()",560);
    await check("mood overrides preview","!broski.assist&&broski.feeling==='angry'");
    await shot("angry");
    await check("every state can return to Idle",`[...document.querySelectorAll('#pane-state [data-state]')].every(b=>{
      b.click();b.click();return !broski.assist && el('staterow').firstElementChild.getAttribute('aria-pressed')==='true';
    })`);
    await act("hit('studio-light');hit('studio-sweep');hit('breakdown')");
    await check("breakdown stops the moving light","el('studio-sweep').getAttribute('aria-pressed')==='false' && !el('layers').hidden");
    await act("hit('studio-sweep')");
    await check("moving the light closes breakdown","el('studio-sweep').getAttribute('aria-pressed')==='true' && el('layers').hidden");
    await act("hit('tab-act')",80);
    await check("leaving Look stops Sweep","el('studio-sweep').getAttribute('aria-pressed')==='false'");
    await act("hit('tab-look');hit('studio-light')");
    await act("hit('breakdown')");
    for(const name of ["Mesh","Normals","Colour","Shadows","Light","Final"]){
      await act("[...el('passes').children].find(b=>b.textContent==='"+name+"').click();el('passes').scrollIntoView({block:'nearest'})",250);
      await check(name+" selected","el('passes').querySelector('[aria-pressed=true]').textContent==='"+name+"'");
      await shot(name);
    }
    await act("el('passes').children[1].click();el('passes').children[1].click()");
    await check("a repeated mesh selection restores Final","!broski.material.layer && el('passes').children[0].getAttribute('aria-pressed')==='true'");
    await act("el('passes').children[1].click();hit('tab-settings')");
    await check("settings leave inspection","el('layers').hidden && el('mouthtoggle').disabled && !el('mouthnote').hidden && broski.mouthOn");
    await act("broski.setMouth(false);hit('tab-look')");
    await check("People cannot hide mouth","broski.mouthOn");
    await act("hit('personedit');broskiPerson.set({hat:0,beard:0,hair:0,glasses:0});broskiPerson.tab('mouth')");
    await check("speech preview toggles",`(()=>{
      const b=document.querySelector('.pc-preview');
      b.click();const on=broski.previewingSpeech && b.getAttribute("aria-pressed")==="true";
      b.click();return on && !broski.previewingSpeech && b.getAttribute("aria-pressed")==="false";
    })()`);
    await act("document.querySelector('.pc-preview').click();broski.debugAdvance(5)",200);
    await check("speech preview expires","!broski.previewingSpeech && document.querySelector('.pc-preview').getAttribute('aria-pressed')==='false'");
    await act("document.querySelector('.pc-preview').click();broskiPerson.tab('hat')",420);
    await check("leaving Mouth stops speech preview","!broski.previewingSpeech");
    const disabled=key=>"document.querySelector('#person [data-key="+key+"] :is(input,button)').disabled";
    await check("no hat means no direction or colour",disabled("hatTurn")+"&&"+disabled("hatColor")+"&&broski.focusId==='full'");
    await shot("hat");
    await act("document.querySelector('#person [data-key=hat] [data-v=\"1\"]').click()");
    await check("cap options active","!"+disabled("hatTurn")+"&&!"+disabled("hatColor"));
    await act("broskiPerson.tab('glasses')");
    await check("no glasses means no tint",disabled("frame")+"&&"+disabled("tint"));
    await act("broskiPerson.tab('hair')");
    await check("no beard or hair dependent settings",disabled("beardLength")+"&&"+disabled("highlight"));
    await act("broskiPerson.close()");
    for(const i of [1,2]){
      await act("hit('bgswitch')");
      await check("background layer "+i,"document.querySelector('#pickers [data-key=bg]').disabled===broski.bgOn");
    }
    for(const style of JSON.parse(await js("[...el('styles').children].map(b=>b.dataset.style)"))){
      await act("document.querySelector('#styles [data-style="+style+"]').click()",150);
      await check(style+" repeated moods clear from both selectors",`(()=>{
        broski.setFeeling(null);
        return [...el("feelbtns").querySelectorAll("[data-feeling]")].every(b=>{
          const twin=el("wheelstrip").querySelector("[data-feeling="+b.dataset.feeling+"]");
          b.click();
          if(broski.selectedMood!==b.dataset.feeling || twin.getAttribute("aria-pressed")!=="true")return false;
          twin.click();
          return broski.selectedMood===null && b.getAttribute("aria-pressed")==="false" && broski.faceState().id==="neutral";
        });
      })()`);
      await check(style+" repeated gestures release from any copy",`(()=>{
        // Lumi's Spin is one full turn and has nothing to release. v63-test.mjs covers it.
        const all=[...document.querySelectorAll("button[data-gesture]:not([data-gesture=spin])")].filter(b=>!b.closest(".baymax-actions")||broski.styleId==="baymax");
        return all.length>=34 && all.every(b=>{
          const id=b.dataset.gesture, copies=all.filter(c=>c.dataset.gesture===id);
          b.click();
          if(!broski.activeGestures(false).includes(id)||copies.some(c=>c.getAttribute("aria-pressed")!=="true"))return false;
          copies.at(-1).click();
          return !broski.activeGestures(false).length && copies.every(c=>c.getAttribute("aria-pressed")==="false");
        });
      })()`);
      if(style==="feelings"){
        await check("Melt and task replace and release each other",`(()=>{
          hit("melt");if(!broski.isMeltHeld())return false;
          hit("task");if(broski.isMeltHeld()||!broski.taskActive)return false;
          hit("task");if(broski.taskActive)return false;
          hit("melt");hit("melt");return !broski.isMeltHeld();
        })()`);
      }
      const portrait = style === "person" || style === "alloy";
      await check(style+" specific settings",`broski.styleId==='${style}' && el('mouthtoggle').disabled===${portrait || style==="baymax" || style==="sila"} &&
        !el('materials').hidden && !el('breakdown').hidden && el('portrait-light').hidden===${!portrait} &&
        document.querySelector('#portrait-light > label').hidden===${style!=="person"} &&
        el('feelings-colour').hidden===${style!=="feelings"} && el('visor-options').hidden===${style!=="visor"} &&
        el('sila-options').hidden===${style!=="sila"} && el('lumi-options').hidden===${style!=="lumi"} && el('gloss-finish').hidden===${style!=="broski"} &&
        [...document.querySelectorAll('.baymax-actions')].every(row=>row.hidden===${style!=="baymax"}) &&
        el('surface-controls').hidden===${portrait || style==="visi" || style==="visor" || style==="baymax" || style==="lumi" || style==="sila"}`);
    }
    await check("Sleep yields immediately, gesture expiry restores the mood",`(()=>{
      const press=id=>document.querySelector('[data-gesture='+id+']').click();
      broski.setFeeling("warm");press("sleep");press("smile");
      if(broski.isAsleep()||broski.activeGestures(false).join()!=="smile")return false;
      press("nod");if(broski.activeGestures(false).join()!=="nod")return false;
      broski.debugAdvance(5);return !broski.activeGestures(false).length && broski.selectedMood==="warm";
    })()`);
    await act("void 0",150);
    await check("timed gestures release every matching button","!document.querySelector('[data-gesture][aria-pressed=true]')");
    await check("no panel exceptions","!errors.length");
  } finally {await bear("close",id).catch(()=>{});}
}
try {
  for (const phone of [false,true]) {
    if(process.argv[3]&&process.argv[3] !== (phone?"iphone":"desktop"))continue;
    try {await suite(phone);}catch(e){console.error(e);failed++;}
  }
} finally {server.close();}
console.log({passed,failed,out});
if(failed)process.exitCode=1;
